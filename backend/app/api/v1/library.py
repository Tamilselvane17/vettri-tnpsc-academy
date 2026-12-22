from pathlib import Path
from typing import Optional
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse, Response
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_admin, get_current_user
from app.core.config import get_settings
from app.db.session import SessionLocal, get_db
from app.models.enums import DocumentSourceType, ProcessingStatus, UserRole
from app.models.library import DocumentChunk, QuestionPaper, Textbook, TextbookChapter
from app.models.user import User
from app.schemas.library import (
    BookReaderPageOut,
    BookReaderResponse,
    ChapterCreate,
    ChapterOut,
    ChapterUpdate,
    ChunkSearchHit,
    IngestChunksBatchRequest,
    IngestDocumentRequest,
    QuestionPaperOut,
    SearchResponse,
    TextbookOut,
)
from app.services.embedding_service import (
    retrieve_ranked_chunks,
    store_chunk_embeddings,
)
from app.services.pdf_processor import (
    _ocr_page_image,
    _resolve_chapter_for_page,
    compute_sha256,
    process_question_paper_document,
    process_textbook_document,
    reflow_tamil_text,
)

router = APIRouter(prefix="/library", tags=["Digital Library"])
settings = get_settings()


async def _validate_and_save_pdf(upload: UploadFile, subdir: str) -> tuple[str, Path, int, str]:
    filename = Path(upload.filename or "document.pdf").name
    ext = Path(filename).suffix.lower()
    if ext not in settings.ALLOWED_UPLOAD_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="PDF கோப்புகள் (.pdf) மட்டுமே அனுமதிக்கப்படுகின்றன.",
        )

    content = await upload.read()
    max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if not content:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="காலியான கோப்பை பதிவேற்ற முடியாது.")
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"கோப்பு அளவு {settings.MAX_UPLOAD_SIZE_MB}MB-ஐ விடக் குறைவாக இருக்க வேண்டும்.",
        )
    if not content.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="செல்லுபடியாகும் PDF கோப்பு அல்ல.",
        )

    target_dir = settings.resolved_storage_root / subdir
    target_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"{uuid.uuid4().hex}.pdf"
    dest_path = target_dir / safe_name
    dest_path.write_bytes(content)

    sha256_hex = compute_sha256(dest_path)
    return filename, dest_path, len(content), sha256_hex


def _run_textbook_processing(textbook_id: int) -> None:
    with SessionLocal() as db:
        try:
            process_textbook_document(db, textbook_id)
        except Exception:
            pass


def _run_question_paper_processing(paper_id: int) -> None:
    with SessionLocal() as db:
        try:
            process_question_paper_document(db, paper_id)
        except Exception:
            pass


def _serialize_textbook(db: Session, book: Textbook, chunk_count: Optional[int] = None) -> TextbookOut:
    if chunk_count is None:
        chunk_count = (
            db.scalar(select(func.count(DocumentChunk.id)).where(DocumentChunk.textbook_id == book.id)) or 0
        )
    data = TextbookOut.model_validate(book)
    data.chunk_count = int(chunk_count)
    data.has_pdf_file = Path(book.file_path).is_file()
    return data


def _serialize_paper(db: Session, paper: QuestionPaper, chunk_count: Optional[int] = None) -> QuestionPaperOut:
    if chunk_count is None:
        chunk_count = (
            db.scalar(select(func.count(DocumentChunk.id)).where(DocumentChunk.question_paper_id == paper.id)) or 0
        )
    data = QuestionPaperOut.model_validate(paper)
    data.chunk_count = int(chunk_count)
    data.has_pdf_file = Path(paper.file_path).is_file()
    return data


@router.get("/textbooks", response_model=list[TextbookOut])
def list_textbooks(
    standard_class: Optional[int] = Query(default=None, ge=6, le=10),
    status_filter: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Textbook).options(joinedload(Textbook.chapters)).order_by(Textbook.standard_class, Textbook.id.desc())
    if standard_class is not None:
        stmt = stmt.where(Textbook.standard_class == standard_class)
    if status_filter:
        stmt = stmt.where(Textbook.processing_status == status_filter)
    if current_user.role != UserRole.ADMIN.value:
        stmt = stmt.where(Textbook.is_active.is_(True), Textbook.is_authorized.is_(True))

    books = list(db.scalars(stmt).unique())
    counts_map = dict(
        db.execute(
            select(DocumentChunk.textbook_id, func.count(DocumentChunk.id))
            .where(DocumentChunk.textbook_id.is_not(None))
            .group_by(DocumentChunk.textbook_id)
        ).all()
    )
    return [_serialize_textbook(db, book, counts_map.get(book.id, 0)) for book in books]


@router.post("/textbooks", response_model=TextbookOut, status_code=status.HTTP_201_CREATED)
async def upload_textbook(
    background_tasks: BackgroundTasks,
    title_ta: str = Form(...),
    title_en: Optional[str] = Form(default=None),
    standard_class: int = Form(..., ge=6, le=10),
    term: Optional[str] = Form(default=None),
    academic_year: Optional[str] = Form(default=None),
    is_authorized: bool = Form(default=True),
    process_immediately: bool = Form(default=True),
    file: UploadFile = File(...),
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    orig_name, saved_path, size_bytes, sha256_hex = await _validate_and_save_pdf(file, "textbooks")

    book = Textbook(
        title_ta=title_ta.strip(),
        title_en=title_en.strip() if title_en else None,
        standard_class=standard_class,
        subject="Tamil",
        term=term.strip() if term else None,
        academic_year=academic_year.strip() if academic_year else None,
        file_name=orig_name,
        file_path=str(saved_path),
        file_size_bytes=size_bytes,
        file_hash_sha256=sha256_hex,
        processing_status=ProcessingStatus.UPLOADED.value,
        is_authorized=is_authorized,
        is_active=True,
        uploaded_by=admin_user.id,
    )
    db.add(book)
    db.commit()
    db.refresh(book)

    if process_immediately:
        background_tasks.add_task(_run_textbook_processing, book.id)

    return _serialize_textbook(db, book)


@router.post("/textbooks/{textbook_id}/process", response_model=TextbookOut)
def process_textbook_now(
    textbook_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    book = db.get(Textbook, textbook_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பாடநூல் கிடைக்கவில்லை.")
    updated = process_textbook_document(db, textbook_id)
    return _serialize_textbook(db, updated)


@router.put("/textbooks/{textbook_id}/replace", response_model=TextbookOut)
async def replace_textbook_file(
    textbook_id: int,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title_ta: Optional[str] = Form(default=None),
    process_immediately: bool = Form(default=True),
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    book = db.get(Textbook, textbook_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பாடநூல் கிடைக்கவில்லை.")

    old_path = Path(book.file_path)
    orig_name, saved_path, size_bytes, sha256_hex = await _validate_and_save_pdf(file, "textbooks")

    if title_ta:
        book.title_ta = title_ta.strip()
    book.file_name = orig_name
    book.file_path = str(saved_path)
    book.file_size_bytes = size_bytes
    book.file_hash_sha256 = sha256_hex
    book.processing_status = ProcessingStatus.UPLOADED.value
    book.processing_error = None
    db.commit()
    db.refresh(book)

    if old_path.exists():
        old_path.unlink(missing_ok=True)

    if process_immediately:
        background_tasks.add_task(_run_textbook_processing, book.id)

    return _serialize_textbook(db, book)


@router.delete("/textbooks/{textbook_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_textbook(
    textbook_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    book = db.get(Textbook, textbook_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பாடநூல் கிடைக்கவில்லை.")
    file_path = Path(book.file_path)
    db.delete(book)
    db.commit()
    file_path.unlink(missing_ok=True)


@router.post("/textbooks/{textbook_id}/extract-and-remove-pdf", response_model=TextbookOut)
def extract_and_remove_textbook_pdf(
    textbook_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Extract textbook content into chunks/chapters if needed, then delete only the PDF file."""
    book = db.get(Textbook, textbook_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பாடநூல் கிடைக்கவில்லை.")

    file_path = Path(book.file_path) if book.file_path else None
    chunk_count = (
        db.scalar(select(func.count(DocumentChunk.id)).where(DocumentChunk.textbook_id == book.id)) or 0
    )

    if file_path and file_path.is_file():
        if book.processing_status != ProcessingStatus.READY.value or chunk_count == 0:
            book = process_textbook_document(db, textbook_id)
            chunk_count = (
                db.scalar(select(func.count(DocumentChunk.id)).where(DocumentChunk.textbook_id == book.id)) or 0
            )
        file_path.unlink(missing_ok=True)
    elif chunk_count == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="PDF கோப்பும் இல்லை, பிரித்தெடுக்கப்பட்ட உள்ளடக்கமும் இல்லை.",
        )

    book.file_path = f"removed_pdf/{book.file_name}"
    if chunk_count > 0:
        book.processing_status = ProcessingStatus.READY.value
    db.commit()
    db.refresh(book)
    return _serialize_textbook(db, book, chunk_count)


@router.post("/textbooks/extract-and-remove-all-pdfs")
def extract_and_remove_all_textbook_pdfs(
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Extract content from all textbooks with PDFs on disk, then delete only the PDF files."""
    books = list(db.scalars(select(Textbook)))
    removed_count = 0
    total_chunks = 0

    for book in books:
        file_path = Path(book.file_path) if book.file_path else None
        chunk_count = (
            db.scalar(select(func.count(DocumentChunk.id)).where(DocumentChunk.textbook_id == book.id)) or 0
        )
        if file_path and file_path.is_file():
            if book.processing_status != ProcessingStatus.READY.value or chunk_count == 0:
                book = process_textbook_document(db, book.id)
                chunk_count = (
                    db.scalar(select(func.count(DocumentChunk.id)).where(DocumentChunk.textbook_id == book.id)) or 0
                )
            file_path.unlink(missing_ok=True)
            book.file_path = f"removed_pdf/{book.file_name}"
            if chunk_count > 0:
                book.processing_status = ProcessingStatus.READY.value
            removed_count += 1
        total_chunks += int(chunk_count)

    db.commit()
    return {"removed_pdfs": removed_count, "total_chunks_kept": total_chunks}


@router.post("/textbooks/{textbook_id}/chapters", response_model=ChapterOut, status_code=status.HTTP_201_CREATED)
def add_textbook_chapter(
    textbook_id: int,
    payload: ChapterCreate,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    book = db.get(Textbook, textbook_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பாடநூல் கிடைக்கவில்லை.")
    chapter = TextbookChapter(
        textbook_id=textbook_id,
        chapter_number=payload.chapter_number,
        title_ta=payload.title_ta.strip(),
        title_en=payload.title_en.strip() if payload.title_en else None,
        unit_name=payload.unit_name.strip() if payload.unit_name else None,
        start_page=payload.start_page,
        end_page=max(payload.start_page, payload.end_page),
        summary_ta=payload.summary_ta,
    )
    db.add(chapter)
    db.commit()
    db.refresh(chapter)
    return ChapterOut.model_validate(chapter)


@router.get("/textbooks/{textbook_id}/preview")
def preview_textbook_pdf(
    textbook_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    book = db.get(Textbook, textbook_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பாடநூல் கிடைக்கவில்லை.")
    if current_user.role != UserRole.ADMIN.value and not (book.is_active and book.is_authorized):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="இந்த ஆவணத்தை பார்க்க அனுமதி இல்லை.")
    file_path = Path(book.file_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF கோப்பு சேமிப்பகத்தில் இல்லை.")
    return FileResponse(path=file_path, media_type="application/pdf", filename=book.file_name)


@router.get("/question-papers", response_model=list[QuestionPaperOut])
def list_question_papers(
    exam_year: Optional[int] = Query(default=None),
    exam_name: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(QuestionPaper).order_by(QuestionPaper.exam_year.desc(), QuestionPaper.id.desc())
    if exam_year is not None:
        stmt = stmt.where(QuestionPaper.exam_year == exam_year)
    if exam_name:
        stmt = stmt.where(QuestionPaper.exam_name.ilike(f"%{exam_name.strip()}%"))
    if current_user.role != UserRole.ADMIN.value:
        stmt = stmt.where(QuestionPaper.is_active.is_(True), QuestionPaper.is_authorized.is_(True))

    papers = list(db.scalars(stmt))
    counts_map = dict(
        db.execute(
            select(DocumentChunk.question_paper_id, func.count(DocumentChunk.id))
            .where(DocumentChunk.question_paper_id.is_not(None))
            .group_by(DocumentChunk.question_paper_id)
        ).all()
    )
    return [_serialize_paper(db, paper, counts_map.get(paper.id, 0)) for paper in papers]


@router.post("/question-papers", response_model=QuestionPaperOut, status_code=status.HTTP_201_CREATED)
async def upload_question_paper(
    background_tasks: BackgroundTasks,
    title_ta: str = Form(...),
    title_en: Optional[str] = Form(default=None),
    exam_name: str = Form(...),
    exam_year: int = Form(..., ge=2000, le=2035),
    paper_code: Optional[str] = Form(default=None),
    is_authorized: bool = Form(default=True),
    process_immediately: bool = Form(default=True),
    file: UploadFile = File(...),
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    orig_name, saved_path, size_bytes, sha256_hex = await _validate_and_save_pdf(file, "question_papers")

    paper = QuestionPaper(
        title_ta=title_ta.strip(),
        title_en=title_en.strip() if title_en else None,
        exam_name=exam_name.strip(),
        exam_year=exam_year,
        paper_code=paper_code.strip() if paper_code else None,
        file_name=orig_name,
        file_path=str(saved_path),
        file_size_bytes=size_bytes,
        file_hash_sha256=sha256_hex,
        processing_status=ProcessingStatus.UPLOADED.value,
        is_authorized=is_authorized,
        is_active=True,
        uploaded_by=admin_user.id,
    )
    db.add(paper)
    db.commit()
    db.refresh(paper)

    if process_immediately:
        background_tasks.add_task(_run_question_paper_processing, paper.id)

    return _serialize_paper(db, paper)


@router.post("/question-papers/{paper_id}/process", response_model=QuestionPaperOut)
def process_question_paper_now(
    paper_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    paper = db.get(QuestionPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினாத்தாள் கிடைக்கவில்லை.")
    updated = process_question_paper_document(db, paper_id)
    return _serialize_paper(db, updated)


@router.delete("/question-papers/{paper_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question_paper(
    paper_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    paper = db.get(QuestionPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினாத்தாள் கிடைக்கவில்லை.")
    file_path = Path(paper.file_path)
    db.delete(paper)
    db.commit()
    file_path.unlink(missing_ok=True)


@router.get("/question-papers/{paper_id}/preview")
def preview_question_paper_pdf(
    paper_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    paper = db.get(QuestionPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினாத்தாள் கிடைக்கவில்லை.")
    if current_user.role != UserRole.ADMIN.value and not (paper.is_active and paper.is_authorized):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="இந்த ஆவணத்தை பார்க்க அனுமதி இல்லை.")
    file_path = Path(paper.file_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF கோப்பு சேமிப்பகத்தில் இல்லை.")
    return FileResponse(path=file_path, media_type="application/pdf", filename=paper.file_name)


@router.get("/search", response_model=SearchResponse)
def search_library_chunks(
    q: str = Query(..., min_length=2, max_length=200),
    standard_class: Optional[int] = Query(default=None, ge=6, le=10),
    chapter_id: Optional[int] = Query(default=None),
    exam_year: Optional[int] = Query(default=None),
    limit: int = Query(default=10, ge=1, le=30),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ranked = retrieve_ranked_chunks(
        db=db,
        query=q,
        chapter_id=chapter_id,
        standard_class=standard_class,
        exam_year=exam_year,
        only_authorized=current_user.role != UserRole.ADMIN.value,
        limit=limit,
        min_score=0.05,
        use_remote_embeddings=False,
    )
    if not ranked:
        return SearchResponse(query=q, total_hits=0, hits=[])

    hits: list[ChunkSearchHit] = []
    for total_score, chunk, book, chapter, paper in ranked:
        is_book = chunk.source_type == DocumentSourceType.TEXTBOOK.value and book is not None
        hits.append(
            ChunkSearchHit(
                chunk_id=chunk.id,
                source_type=chunk.source_type,
                document_id=book.id if is_book else (paper.id if paper else 0),
                document_title_ta=book.title_ta if is_book else (paper.title_ta if paper else ""),
                standard_class=book.standard_class if is_book else None,
                exam_year=paper.exam_year if paper else None,
                chapter_id=chapter.id if chapter else None,
                chapter_title_ta=chapter.title_ta if chapter else None,
                page_number=chunk.page_number,
                extraction_method=chunk.extraction_method,
                snippet=chunk.content_text[:320],
                score=total_score,
            )
        )

    return SearchResponse(query=q, total_hits=len(hits), hits=hits)


@router.patch("/chapters/{chapter_id}", response_model=ChapterOut)
def update_chapter(
    chapter_id: int,
    payload: ChapterUpdate,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    chapter = db.get(TextbookChapter, chapter_id)
    if not chapter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="இயல் கிடைக்கவில்லை.")
    if payload.chapter_number is not None:
        chapter.chapter_number = payload.chapter_number
    if payload.title_ta is not None:
        chapter.title_ta = payload.title_ta.strip()
    if payload.title_en is not None:
        chapter.title_en = payload.title_en.strip()
    if payload.unit_name is not None:
        chapter.unit_name = payload.unit_name.strip()
    if payload.start_page is not None:
        chapter.start_page = payload.start_page
    if payload.end_page is not None:
        chapter.end_page = max(chapter.start_page, payload.end_page)
    if payload.summary_ta is not None:
        chapter.summary_ta = payload.summary_ta
    db.commit()
    db.refresh(chapter)
    return ChapterOut.model_validate(chapter)


@router.delete("/chapters/{chapter_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_chapter(
    chapter_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    chapter = db.get(TextbookChapter, chapter_id)
    if not chapter:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="இயல் கிடைக்கவில்லை.")
    db.delete(chapter)
    db.commit()


def _aggregate_chunks_by_page(
    chunks: list[DocumentChunk],
    chapters_by_id: dict[int, TextbookChapter],
    total_pages: int = 0,
    chapters_list: Optional[list[TextbookChapter]] = None,
) -> list[BookReaderPageOut]:
    grouped: dict[int, list[DocumentChunk]] = {}
    for ch in chunks:
        grouped.setdefault(ch.page_number, []).append(ch)
    pages: list[BookReaderPageOut] = []
    if total_pages > 0:
        for page_num in range(1, total_pages + 1):
            items = sorted(grouped.get(page_num, []), key=lambda item: item.chunk_index)
            first = items[0] if items else None
            chap = chapters_by_id.get(first.chapter_id) if (first and first.chapter_id) else None
            if not chap and chapters_list:
                resolved_cid = _resolve_chapter_for_page(chapters_list, page_num)
                chap = chapters_by_id.get(resolved_cid) if resolved_cid else None
            combined = "\n\n".join(
                reflow_tamil_text(item.content_text) for item in items if item.content_text
            ).strip()
            pages.append(
                BookReaderPageOut(
                    page_number=page_num,
                    chapter_id=chap.id if chap else (first.chapter_id if first else None),
                    chapter_title_ta=chap.title_ta if chap else None,
                    content_text=combined,
                    extraction_method=first.extraction_method if first else "pdf_image",
                )
            )
    else:
        for page_num in sorted(grouped.keys()):
            items = sorted(grouped[page_num], key=lambda item: item.chunk_index)
            first = items[0]
            chap = chapters_by_id.get(first.chapter_id) if first.chapter_id else None
            if not chap and chapters_list:
                resolved_cid = _resolve_chapter_for_page(chapters_list, page_num)
                chap = chapters_by_id.get(resolved_cid) if resolved_cid else None
            combined = "\n\n".join(
                reflow_tamil_text(item.content_text) for item in items if item.content_text
            ).strip()
            pages.append(
                BookReaderPageOut(
                    page_number=page_num,
                    chapter_id=chap.id if chap else first.chapter_id,
                    chapter_title_ta=chap.title_ta if chap else None,
                    content_text=combined,
                    extraction_method=first.extraction_method,
                )
            )
    return pages


def _render_pdf_page_png(file_path_str: str, page_number: int) -> bytes:
    import pymupdf

    file_path = Path(file_path_str)
    if not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF கோப்பு சேமிப்பகத்தில் இல்லை.")
    with pymupdf.open(file_path) as doc:
        if page_number < 1 or page_number > len(doc):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பக்கம் கிடைக்கவில்லை.")
        pix = doc[page_number - 1].get_pixmap(dpi=165)
        return pix.tobytes("png")


@router.get("/textbooks/{textbook_id}/page-image/{page_number}")
def get_textbook_page_image(
    textbook_id: int,
    page_number: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    book = db.get(Textbook, textbook_id)
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பாடநூல் கிடைக்கவில்லை.")
    if current_user.role != UserRole.ADMIN.value and not (book.is_active and book.is_authorized):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="அனுமதி இல்லை.")
    png_bytes = _render_pdf_page_png(book.file_path, page_number)
    return Response(content=png_bytes, media_type="image/png", headers={"Cache-Control": "private, max-age=3600"})


@router.get("/question-papers/{paper_id}/page-image/{page_number}")
def get_question_paper_page_image(
    paper_id: int,
    page_number: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    paper = db.get(QuestionPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினாத்தாள் கிடைக்கவில்லை.")
    if current_user.role != UserRole.ADMIN.value and not (paper.is_active and paper.is_authorized):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="அனுமதி இல்லை.")
    png_bytes = _render_pdf_page_png(paper.file_path, page_number)
    return Response(content=png_bytes, media_type="image/png", headers={"Cache-Control": "private, max-age=3600"})


@router.post("/textbooks/{textbook_id}/ocr-page/{page_number}", response_model=BookReaderPageOut)
def ocr_textbook_single_page(
    textbook_id: int,
    page_number: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    book = db.scalar(select(Textbook).options(joinedload(Textbook.chapters)).where(Textbook.id == textbook_id))
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பாடநூல் கிடைக்கவில்லை.")
    if current_user.role != UserRole.ADMIN.value and not (book.is_active and book.is_authorized):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="அனுமதி இல்லை.")
    file_path = Path(book.file_path)
    if not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF கோப்பு கிடைக்கவில்லை.")

    import pymupdf

    with pymupdf.open(file_path) as doc:
        if page_number < 1 or page_number > len(doc):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பக்கம் கிடைக்கவில்லை.")
        ocr_text = reflow_tamil_text(_ocr_page_image(doc[page_number - 1], dpi=260))

    chap_id = _resolve_chapter_for_page(book.chapters, page_number)
    chap = next((c for c in book.chapters if c.id == chap_id), None)
    if ocr_text:
        db.execute(
            delete(DocumentChunk).where(
                DocumentChunk.textbook_id == textbook_id,
                DocumentChunk.page_number == page_number,
            )
        )
        chunk = DocumentChunk(
            source_type=DocumentSourceType.TEXTBOOK.value,
            textbook_id=textbook_id,
            chapter_id=chap_id,
            page_number=page_number,
            chunk_index=page_number * 100 + 1,
            content_text=ocr_text,
            token_count=max(1, len(ocr_text.split())),
            extraction_method="ocr",
            metadata_json={"standard_class": book.standard_class, "title_ta": book.title_ta},
        )
        db.add(chunk)
        db.flush()
        store_chunk_embeddings(db, [chunk])
        db.commit()

    return BookReaderPageOut(
        page_number=page_number,
        chapter_id=chap_id,
        chapter_title_ta=chap.title_ta if chap else None,
        content_text=ocr_text,
        extraction_method="ocr",
    )


@router.get("/textbooks/{textbook_id}/read", response_model=BookReaderResponse)
def read_textbook_content(
    textbook_id: int,
    chapter_id: Optional[int] = Query(default=None),
    page_from: Optional[int] = Query(default=None, ge=1),
    page_to: Optional[int] = Query(default=None, ge=1),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    book = db.scalar(select(Textbook).options(joinedload(Textbook.chapters)).where(Textbook.id == textbook_id))
    if not book:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பாடநூல் கிடைக்கவில்லை.")
    if current_user.role != UserRole.ADMIN.value and not (book.is_active and book.is_authorized):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="அனுமதி இல்லை.")

    stmt = (
        select(DocumentChunk)
        .where(DocumentChunk.textbook_id == textbook_id)
        .order_by(DocumentChunk.page_number.asc(), DocumentChunk.chunk_index.asc())
    )
    if chapter_id is not None:
        stmt = stmt.where(DocumentChunk.chapter_id == chapter_id)
    if page_from is not None:
        stmt = stmt.where(DocumentChunk.page_number >= page_from)
    if page_to is not None:
        stmt = stmt.where(DocumentChunk.page_number <= page_to)

    chunks = list(db.scalars(stmt))
    chapters_by_id = {ch.id: ch for ch in book.chapters}
    pages = _aggregate_chunks_by_page(
        chunks,
        chapters_by_id,
        total_pages=book.total_pages if Path(book.file_path).is_file() else 0,
        chapters_list=list(book.chapters),
    )

    return BookReaderResponse(
        source_type=DocumentSourceType.TEXTBOOK.value,
        document_id=book.id,
        title_ta=book.title_ta,
        title_en=book.title_en,
        standard_class=book.standard_class,
        total_pages=book.total_pages,
        chapters=[ChapterOut.model_validate(ch) for ch in book.chapters],
        pages=pages,
    )


@router.post("/question-papers/{paper_id}/ocr-page/{page_number}", response_model=BookReaderPageOut)
def ocr_question_paper_single_page(
    paper_id: int,
    page_number: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    paper = db.get(QuestionPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினாத்தாள் கிடைக்கவில்லை.")
    if current_user.role != UserRole.ADMIN.value and not (paper.is_active and paper.is_authorized):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="அனுமதி இல்லை.")
    file_path = Path(paper.file_path)
    if not file_path.is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PDF கோப்பு கிடைக்கவில்லை.")

    import pymupdf

    with pymupdf.open(file_path) as doc:
        if page_number < 1 or page_number > len(doc):
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பக்கம் கிடைக்கவில்லை.")
        ocr_text = reflow_tamil_text(_ocr_page_image(doc[page_number - 1], dpi=260))

    if ocr_text:
        db.execute(
            delete(DocumentChunk).where(
                DocumentChunk.question_paper_id == paper_id,
                DocumentChunk.page_number == page_number,
            )
        )
        chunk = DocumentChunk(
            source_type=DocumentSourceType.QUESTION_PAPER.value,
            question_paper_id=paper_id,
            page_number=page_number,
            chunk_index=page_number * 100 + 1,
            content_text=ocr_text,
            token_count=max(1, len(ocr_text.split())),
            extraction_method="ocr",
            metadata_json={"exam_name": paper.exam_name, "exam_year": paper.exam_year, "title_ta": paper.title_ta},
        )
        db.add(chunk)
        db.flush()
        store_chunk_embeddings(db, [chunk])
        db.commit()

    return BookReaderPageOut(
        page_number=page_number,
        chapter_id=None,
        chapter_title_ta=None,
        content_text=ocr_text,
        extraction_method="ocr",
    )


@router.get("/question-papers/{paper_id}/read", response_model=BookReaderResponse)
def read_question_paper_content(
    paper_id: int,
    page_from: Optional[int] = Query(default=None, ge=1),
    page_to: Optional[int] = Query(default=None, ge=1),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    paper = db.get(QuestionPaper, paper_id)
    if not paper:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினாத்தாள் கிடைக்கவில்லை.")
    if current_user.role != UserRole.ADMIN.value and not (paper.is_active and paper.is_authorized):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="அனுமதி இல்லை.")

    stmt = (
        select(DocumentChunk)
        .where(DocumentChunk.question_paper_id == paper_id)
        .order_by(DocumentChunk.page_number.asc(), DocumentChunk.chunk_index.asc())
    )
    if page_from is not None:
        stmt = stmt.where(DocumentChunk.page_number >= page_from)
    if page_to is not None:
        stmt = stmt.where(DocumentChunk.page_number <= page_to)

    chunks = list(db.scalars(stmt))
    pages = _aggregate_chunks_by_page(
        chunks,
        {},
        total_pages=paper.total_pages if Path(paper.file_path).is_file() else 0,
    )

    return BookReaderResponse(
        source_type=DocumentSourceType.QUESTION_PAPER.value,
        document_id=paper.id,
        title_ta=paper.title_ta,
        title_en=paper.title_en,
        exam_name=paper.exam_name,
        exam_year=paper.exam_year,
        total_pages=paper.total_pages,
        chapters=[],
        pages=pages,
    )


@router.post("/ingest-extracted", status_code=status.HTTP_201_CREATED)
def ingest_extracted_document(
    payload: IngestDocumentRequest,
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Idempotently register a pre-extracted textbook or question paper for batched chunk ingestion."""
    if payload.source_type == DocumentSourceType.TEXTBOOK.value:
        existing = db.scalar(select(Textbook).where(Textbook.file_hash_sha256 == payload.file_hash_sha256))
        if existing:
            doc_id = existing.id
            existing.title_ta = payload.title_ta.strip()
            existing.total_pages = payload.total_pages
            existing.processing_status = ProcessingStatus.CHUNKING.value
            db.execute(delete(DocumentChunk).where(DocumentChunk.textbook_id == existing.id))
            db.flush()
            book = existing
        else:
            book = Textbook(
                title_ta=payload.title_ta.strip(),
                title_en=payload.title_en,
                standard_class=payload.standard_class or 6,
                subject="Tamil",
                term=payload.term,
                academic_year=payload.academic_year,
                file_name=payload.file_name,
                file_path=f"cloud_indexed/{payload.file_name}",
                file_size_bytes=payload.file_size_bytes,
                file_hash_sha256=payload.file_hash_sha256,
                total_pages=payload.total_pages,
                processing_status=ProcessingStatus.CHUNKING.value,
                is_authorized=True,
                is_active=True,
                uploaded_by=admin_user.id,
            )
            db.add(book)
            db.flush()
            doc_id = book.id

        if payload.chapters and not db.scalar(select(func.count(TextbookChapter.id)).where(TextbookChapter.textbook_id == doc_id)):
            for ch in payload.chapters:
                db.add(
                    TextbookChapter(
                        textbook_id=doc_id,
                        chapter_number=ch.chapter_number,
                        title_ta=ch.title_ta[:250],
                        start_page=ch.start_page,
                        end_page=max(ch.start_page, ch.end_page),
                    )
                )
        db.commit()
        return {"source_type": "textbook", "document_id": doc_id}

    existing_paper = db.scalar(select(QuestionPaper).where(QuestionPaper.file_hash_sha256 == payload.file_hash_sha256))
    if existing_paper:
        existing_paper.title_ta = payload.title_ta.strip()
        existing_paper.total_pages = payload.total_pages
        existing_paper.processing_status = ProcessingStatus.CHUNKING.value
        db.execute(delete(DocumentChunk).where(DocumentChunk.question_paper_id == existing_paper.id))
        db.commit()
        return {"source_type": "question_paper", "document_id": existing_paper.id}

    paper = QuestionPaper(
        title_ta=payload.title_ta.strip(),
        title_en=payload.title_en,
        exam_name=(payload.exam_name or "TNPSC Group IV").strip(),
        exam_year=payload.exam_year or 2024,
        file_name=payload.file_name,
        file_path=f"cloud_indexed/{payload.file_name}",
        file_size_bytes=payload.file_size_bytes,
        file_hash_sha256=payload.file_hash_sha256,
        total_pages=payload.total_pages,
        processing_status=ProcessingStatus.CHUNKING.value,
        is_authorized=True,
        is_active=True,
        uploaded_by=admin_user.id,
    )
    db.add(paper)
    db.commit()
    db.refresh(paper)
    return {"source_type": "question_paper", "document_id": paper.id}


@router.post("/ingest-chunks-batch")
def ingest_chunks_batch(
    payload: IngestChunksBatchRequest,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    is_book = payload.source_type == DocumentSourceType.TEXTBOOK.value
    chapters: list[TextbookChapter] = []
    doc = db.get(Textbook if is_book else QuestionPaper, payload.document_id)
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="ஆவணம் கிடைக்கவில்லை.")

    if is_book:
        chapters = list(
            db.scalars(
                select(TextbookChapter)
                .where(TextbookChapter.textbook_id == payload.document_id)
                .order_by(TextbookChapter.chapter_number)
            )
        )

    created_chunks: list[DocumentChunk] = []
    for item in payload.chunks:
        clean_text = item.content_text.replace("\x00", "").encode("utf-8", "ignore").decode("utf-8")
        if not clean_text.strip():
            continue
        chapter_id = _resolve_chapter_for_page(chapters, item.page_number) if is_book else None
        chunk = DocumentChunk(
            source_type=payload.source_type,
            textbook_id=payload.document_id if is_book else None,
            chapter_id=chapter_id,
            question_paper_id=None if is_book else payload.document_id,
            page_number=item.page_number,
            chunk_index=item.chunk_index,
            content_text=clean_text,
            token_count=max(1, len(clean_text.split())),
            extraction_method=item.extraction_method,
        )
        db.add(chunk)
        created_chunks.append(chunk)

    db.flush()
    store_chunk_embeddings(db, created_chunks)

    if payload.finalize_ready:
        doc.processing_status = ProcessingStatus.READY.value
    db.commit()
    return {"ingested": len(created_chunks), "finalized": payload.finalize_ready}
