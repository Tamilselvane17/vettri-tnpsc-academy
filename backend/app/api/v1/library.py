from pathlib import Path
from typing import Optional
import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_admin, get_current_user
from app.core.config import get_settings
from app.db.session import SessionLocal, get_db
from app.models.enums import DocumentSourceType, ProcessingStatus, UserRole
from app.models.library import DocumentChunk, Embedding, QuestionPaper, Textbook, TextbookChapter
from app.models.user import User
from app.schemas.library import (
    ChapterCreate,
    ChapterOut,
    ChunkSearchHit,
    QuestionPaperOut,
    SearchResponse,
    TextbookOut,
)
from app.services.embedding_service import cosine_similarity, generate_query_embedding
from app.services.pdf_processor import (
    compute_sha256,
    process_question_paper_document,
    process_textbook_document,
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


def _serialize_textbook(db: Session, book: Textbook) -> TextbookOut:
    chunk_count = db.scalar(
        select(func.count(DocumentChunk.id)).where(DocumentChunk.textbook_id == book.id)
    ) or 0
    data = TextbookOut.model_validate(book)
    data.chunk_count = int(chunk_count)
    return data


def _serialize_paper(db: Session, paper: QuestionPaper) -> QuestionPaperOut:
    chunk_count = db.scalar(
        select(func.count(DocumentChunk.id)).where(DocumentChunk.question_paper_id == paper.id)
    ) or 0
    data = QuestionPaperOut.model_validate(paper)
    data.chunk_count = int(chunk_count)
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
    return [_serialize_textbook(db, book) for book in books]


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
    return [_serialize_paper(db, paper) for paper in papers]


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
    stmt = (
        select(DocumentChunk, Embedding, Textbook, TextbookChapter, QuestionPaper)
        .outerjoin(Embedding, Embedding.chunk_id == DocumentChunk.id)
        .outerjoin(Textbook, Textbook.id == DocumentChunk.textbook_id)
        .outerjoin(TextbookChapter, TextbookChapter.id == DocumentChunk.chapter_id)
        .outerjoin(QuestionPaper, QuestionPaper.id == DocumentChunk.question_paper_id)
    )
    if standard_class is not None:
        stmt = stmt.where(Textbook.standard_class == standard_class)
    if chapter_id is not None:
        stmt = stmt.where(DocumentChunk.chapter_id == chapter_id)
    if exam_year is not None:
        stmt = stmt.where(QuestionPaper.exam_year == exam_year)

    rows = db.execute(stmt).all()
    if not rows:
        return SearchResponse(query=q, total_hits=0, hits=[])

    first_model = next((emb.model_name for _, emb, _, _, _ in rows if emb is not None), None)
    _, query_vec = generate_query_embedding(q, target_model=first_model)
    query_lower = q.strip().lower()

    scored_hits: list[ChunkSearchHit] = []
    for chunk, emb, book, chapter, paper in rows:
        if current_user.role != UserRole.ADMIN.value:
            if book and not (book.is_active and book.is_authorized):
                continue
            if paper and not (paper.is_active and paper.is_authorized):
                continue

        vec_score = cosine_similarity(query_vec, emb.vector_json) if emb else 0.0
        keyword_bonus = 0.35 if query_lower in chunk.content_text.lower() else 0.0
        total_score = round(vec_score + keyword_bonus, 4)

        if total_score <= 0.05 and keyword_bonus == 0.0:
            continue

        is_book = chunk.source_type == DocumentSourceType.TEXTBOOK.value and book is not None
        scored_hits.append(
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

    scored_hits.sort(key=lambda item: item.score, reverse=True)
    top_hits = scored_hits[:limit]
    return SearchResponse(query=q, total_hits=len(scored_hits), hits=top_hits)
