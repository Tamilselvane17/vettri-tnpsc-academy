from dataclasses import dataclass
from functools import lru_cache
import hashlib
from pathlib import Path
import re
import shutil
from typing import Optional

import pymupdf
from PIL import Image
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.models.enums import DocumentSourceType, ExtractionMethod, ProcessingStatus
from app.models.library import DocumentChunk, QuestionPaper, Textbook, TextbookChapter
from app.services.embedding_service import store_chunk_embeddings

TAMIL_WORD_NUMBERS = {
    "ஒன்று": 1,
    "இரண்டு": 2,
    "மூன்று": 3,
    "நான்கு": 4,
    "ஐந்து": 5,
    "ஆறு": 6,
    "ஏழு": 7,
    "எட்டு": 8,
    "ஒன்பது": 9,
    "பத்து": 10,
}

CHAPTER_PATTERNS = [
    re.compile(r"(?:இயல்|அலகு|பாடம்)\s*[-–:\.]?\s*(\d+)\s*[-–:\.]?\s*([^\n]{2,120})"),
    re.compile(r"(?:Unit|Chapter|Lesson)\s*[-–:\.]?\s*(\d+)\s*[-–:\.]?\s*([^\n]{2,120})", re.IGNORECASE),
]
TAMIL_WORD_CHAPTER_PATTERN = re.compile(
    r"(?:இயல்|அலகு)\s*[-–:\s]+(ஒன்று|இரண்டு|மூன்று|நான்கு|ஐந்து|ஆறு|ஏழு|எட்டு|ஒன்பது|பத்து)\s*([^\n]{0,120})"
)


@dataclass
class ExtractedPage:
    page_number: int
    text: str
    extraction_method: str


def compute_sha256(file_path: Path) -> str:
    digest = hashlib.sha256()
    with file_path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            digest.update(chunk)
    return digest.hexdigest()


@lru_cache(maxsize=1)
def _tesseract_available() -> bool:
    return shutil.which("tesseract") is not None


def _ocr_page_image(page: pymupdf.Page) -> str:
    if not _tesseract_available():
        return ""
    try:
        import pytesseract

        pix = page.get_pixmap(dpi=200)
        mode = "RGBA" if pix.alpha else "RGB"
        image = Image.frombytes(mode, [pix.width, pix.height], pix.samples)
        return pytesseract.image_to_string(image, lang="tam+eng").strip()
    except Exception:
        return ""


def _sanitize_text(text: str) -> str:
    return text.replace("\x00", "").encode("utf-8", "ignore").decode("utf-8")


def extract_pdf_pages(file_path: Path, min_chars_for_text: int = 30) -> tuple[int, list[ExtractedPage]]:
    pages: list[ExtractedPage] = []
    with pymupdf.open(file_path) as doc:
        total_pages = len(doc)
        for index, page in enumerate(doc, start=1):
            text = _sanitize_text((page.get_text("text") or "").strip())
            method = ExtractionMethod.PYMUPDF.value
            if len(text) < min_chars_for_text:
                ocr_text = _sanitize_text(_ocr_page_image(page))
                if len(ocr_text) > len(text):
                    text = ocr_text
                    method = ExtractionMethod.OCR.value
            pages.append(ExtractedPage(page_number=index, text=text, extraction_method=method))
    return total_pages, pages


def detect_chapter_boundaries(pages: list[ExtractedPage]) -> list[dict]:
    """Identify Tamil textbook chapter boundaries (இயல் / அலகு / Chapter) with page ranges."""
    detected: list[dict] = []
    seen_numbers: set[int] = set()

    for page in pages:
        snippet = page.text[:1000]
        matched_this_page = False
        for pattern in CHAPTER_PATTERNS:
            match = pattern.search(snippet)
            if match:
                chapter_num = int(match.group(1))
                raw_title = re.sub(r"\s+", " ", match.group(2)).strip(" .:-–")
                if chapter_num not in seen_numbers and len(raw_title) >= 2:
                    seen_numbers.add(chapter_num)
                    detected.append(
                        {
                            "chapter_number": chapter_num,
                            "title_ta": raw_title[:250],
                            "start_page": page.page_number,
                        }
                    )
                    matched_this_page = True
                    break

        if not matched_this_page:
            word_match = TAMIL_WORD_CHAPTER_PATTERN.search(snippet)
            if word_match:
                chapter_num = TAMIL_WORD_NUMBERS[word_match.group(1)]
                raw_title = re.sub(r"\s+", " ", word_match.group(2)).strip(" .:-–")
                if not raw_title:
                    raw_title = f"இயல் {word_match.group(1)}"
                if chapter_num not in seen_numbers:
                    seen_numbers.add(chapter_num)
                    detected.append(
                        {
                            "chapter_number": chapter_num,
                            "title_ta": raw_title[:250],
                            "start_page": page.page_number,
                        }
                    )

    detected.sort(key=lambda item: (item["start_page"], item["chapter_number"]))
    total_pages = pages[-1].page_number if pages else 1

    for idx, item in enumerate(detected):
        if idx + 1 < len(detected):
            item["end_page"] = max(item["start_page"], detected[idx + 1]["start_page"] - 1)
        else:
            item["end_page"] = total_pages
    return detected


def split_text_into_chunks(text: str, max_chars: int = 900, overlap_chars: int = 120) -> list[str]:
    cleaned = re.sub(r"\n{3,}", "\n\n", text.strip())
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = min(len(cleaned), start + max_chars)
        if end < len(cleaned):
            boundary = cleaned.rfind("\n", start + max_chars // 2, end)
            if boundary == -1:
                boundary = cleaned.rfind(" ", start + max_chars // 2, end)
            if boundary != -1 and boundary > start:
                end = boundary
        piece = cleaned[start:end].strip()
        if piece:
            chunks.append(piece)
        if end >= len(cleaned):
            break
        start = max(start + 1, end - overlap_chars)
    return chunks


def _resolve_chapter_for_page(chapters: list[TextbookChapter], page_number: int) -> Optional[int]:
    for chapter in chapters:
        if chapter.start_page <= page_number <= chapter.end_page:
            return chapter.id
    return None


def process_textbook_document(db: Session, textbook_id: int) -> Textbook:
    textbook = db.get(Textbook, textbook_id)
    if not textbook:
        raise ValueError(f"Textbook {textbook_id} not found")

    try:
        textbook.processing_status = ProcessingStatus.EXTRACTING.value
        textbook.processing_error = None
        db.commit()

        file_path = Path(textbook.file_path)
        total_pages, pages = extract_pdf_pages(file_path)
        textbook.total_pages = total_pages

        textbook.processing_status = ProcessingStatus.CHUNKING.value
        db.commit()

        existing_chapters = list(
            db.scalars(
                select(TextbookChapter)
                .where(TextbookChapter.textbook_id == textbook.id)
                .order_by(TextbookChapter.chapter_number)
            )
        )
        if not existing_chapters:
            detected = detect_chapter_boundaries(pages)
            for item in detected:
                chapter = TextbookChapter(
                    textbook_id=textbook.id,
                    chapter_number=item["chapter_number"],
                    title_ta=item["title_ta"],
                    start_page=item["start_page"],
                    end_page=item["end_page"],
                )
                db.add(chapter)
            db.flush()
            existing_chapters = list(
                db.scalars(
                    select(TextbookChapter)
                    .where(TextbookChapter.textbook_id == textbook.id)
                    .order_by(TextbookChapter.chapter_number)
                )
            )

        db.execute(delete(DocumentChunk).where(DocumentChunk.textbook_id == textbook.id))
        db.flush()

        created_chunks: list[DocumentChunk] = []
        chunk_counter = 0
        for page in pages:
            chapter_id = _resolve_chapter_for_page(existing_chapters, page.page_number)
            for piece in split_text_into_chunks(page.text):
                chunk_counter += 1
                chunk = DocumentChunk(
                    source_type=DocumentSourceType.TEXTBOOK.value,
                    textbook_id=textbook.id,
                    chapter_id=chapter_id,
                    page_number=page.page_number,
                    chunk_index=chunk_counter,
                    content_text=piece,
                    token_count=max(1, len(piece.split())),
                    extraction_method=page.extraction_method,
                    metadata_json={
                        "standard_class": textbook.standard_class,
                        "title_ta": textbook.title_ta,
                    },
                )
                db.add(chunk)
                created_chunks.append(chunk)
        db.flush()

        textbook.processing_status = ProcessingStatus.EMBEDDING.value
        db.commit()

        store_chunk_embeddings(db, created_chunks)
        textbook.processing_status = ProcessingStatus.READY.value
        db.commit()
        db.refresh(textbook)
        return textbook
    except Exception as exc:
        db.rollback()
        failed_book = db.get(Textbook, textbook_id)
        if failed_book:
            failed_book.processing_status = ProcessingStatus.FAILED.value
            failed_book.processing_error = str(exc)[:1000]
            db.commit()
        raise


def process_question_paper_document(db: Session, paper_id: int) -> QuestionPaper:
    paper = db.get(QuestionPaper, paper_id)
    if not paper:
        raise ValueError(f"QuestionPaper {paper_id} not found")

    try:
        paper.processing_status = ProcessingStatus.EXTRACTING.value
        paper.processing_error = None
        db.commit()

        file_path = Path(paper.file_path)
        total_pages, pages = extract_pdf_pages(file_path)
        paper.total_pages = total_pages

        paper.processing_status = ProcessingStatus.CHUNKING.value
        db.commit()

        db.execute(delete(DocumentChunk).where(DocumentChunk.question_paper_id == paper.id))
        db.flush()

        created_chunks: list[DocumentChunk] = []
        chunk_counter = 0
        for page in pages:
            for piece in split_text_into_chunks(page.text):
                chunk_counter += 1
                chunk = DocumentChunk(
                    source_type=DocumentSourceType.QUESTION_PAPER.value,
                    question_paper_id=paper.id,
                    page_number=page.page_number,
                    chunk_index=chunk_counter,
                    content_text=piece,
                    token_count=max(1, len(piece.split())),
                    extraction_method=page.extraction_method,
                    metadata_json={
                        "exam_name": paper.exam_name,
                        "exam_year": paper.exam_year,
                        "title_ta": paper.title_ta,
                    },
                )
                db.add(chunk)
                created_chunks.append(chunk)
        db.flush()

        paper.processing_status = ProcessingStatus.EMBEDDING.value
        db.commit()

        store_chunk_embeddings(db, created_chunks)
        paper.processing_status = ProcessingStatus.READY.value
        db.commit()
        db.refresh(paper)
        return paper
    except Exception as exc:
        db.rollback()
        failed_paper = db.get(QuestionPaper, paper_id)
        if failed_paper:
            failed_paper.processing_status = ProcessingStatus.FAILED.value
            failed_paper.processing_error = str(exc)[:1000]
            db.commit()
        raise
