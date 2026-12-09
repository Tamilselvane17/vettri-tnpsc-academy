from datetime import datetime
from typing import Optional

from pydantic import BaseModel, Field


class ChapterCreate(BaseModel):
    chapter_number: int = Field(..., ge=1, le=50)
    title_ta: str = Field(..., min_length=1, max_length=255)
    title_en: Optional[str] = Field(default=None, max_length=255)
    unit_name: Optional[str] = Field(default=None, max_length=150)
    start_page: int = Field(..., ge=1)
    end_page: int = Field(..., ge=1)
    summary_ta: Optional[str] = None


class ChapterOut(BaseModel):
    id: int
    textbook_id: int
    chapter_number: int
    title_ta: str
    title_en: Optional[str] = None
    unit_name: Optional[str] = None
    start_page: int
    end_page: int
    summary_ta: Optional[str] = None

    model_config = {"from_attributes": True}


class ChapterUpdate(BaseModel):
    chapter_number: Optional[int] = Field(default=None, ge=1, le=50)
    title_ta: Optional[str] = Field(default=None, min_length=1, max_length=255)
    title_en: Optional[str] = Field(default=None, max_length=255)
    unit_name: Optional[str] = Field(default=None, max_length=150)
    start_page: Optional[int] = Field(default=None, ge=1)
    end_page: Optional[int] = Field(default=None, ge=1)
    summary_ta: Optional[str] = None


class TextbookOut(BaseModel):
    id: int
    title_ta: str
    title_en: Optional[str] = None
    standard_class: int
    subject: str
    term: Optional[str] = None
    academic_year: Optional[str] = None
    file_name: str
    file_size_bytes: int
    total_pages: int
    processing_status: str
    processing_error: Optional[str] = None
    is_authorized: bool
    is_active: bool
    created_at: datetime
    updated_at: datetime
    chapters: list[ChapterOut] = []
    chunk_count: int = 0
    has_pdf_file: bool = False

    model_config = {"from_attributes": True}


class QuestionPaperOut(BaseModel):
    id: int
    title_ta: str
    title_en: Optional[str] = None
    exam_name: str
    exam_year: int
    paper_code: Optional[str] = None
    file_name: str
    file_size_bytes: int
    total_pages: int
    processing_status: str
    processing_error: Optional[str] = None
    is_authorized: bool
    is_active: bool
    created_at: datetime
    updated_at: datetime
    chunk_count: int = 0
    has_pdf_file: bool = False

    model_config = {"from_attributes": True}


class ChunkSearchHit(BaseModel):
    chunk_id: int
    source_type: str
    document_id: int
    document_title_ta: str
    standard_class: Optional[int] = None
    exam_year: Optional[int] = None
    chapter_id: Optional[int] = None
    chapter_title_ta: Optional[str] = None
    page_number: int
    extraction_method: str
    snippet: str
    score: float


class SearchResponse(BaseModel):
    query: str
    total_hits: int
    hits: list[ChunkSearchHit]


class BookReaderPageOut(BaseModel):
    page_number: int
    chapter_id: Optional[int] = None
    chapter_title_ta: Optional[str] = None
    content_text: str
    extraction_method: str


class BookReaderResponse(BaseModel):
    source_type: str
    document_id: int
    title_ta: str
    title_en: Optional[str] = None
    standard_class: Optional[int] = None
    exam_name: Optional[str] = None
    exam_year: Optional[int] = None
    total_pages: int
    chapters: list[ChapterOut] = []
    pages: list[BookReaderPageOut] = []


class IngestChapterItem(BaseModel):
    chapter_number: int
    title_ta: str
    start_page: int
    end_page: int


class IngestDocumentRequest(BaseModel):
    source_type: str = Field(..., pattern="^(textbook|question_paper)$")
    title_ta: str
    title_en: Optional[str] = None
    standard_class: Optional[int] = Field(default=None, ge=6, le=10)
    term: Optional[str] = None
    academic_year: Optional[str] = None
    exam_name: Optional[str] = None
    exam_year: Optional[int] = None
    file_name: str
    file_size_bytes: int
    file_hash_sha256: str
    total_pages: int
    chapters: list[IngestChapterItem] = []


class IngestChunkItem(BaseModel):
    page_number: int
    chunk_index: int
    content_text: str
    extraction_method: str = "pymupdf"


class IngestChunksBatchRequest(BaseModel):
    source_type: str = Field(..., pattern="^(textbook|question_paper)$")
    document_id: int
    finalize_ready: bool = False
    chunks: list[IngestChunkItem] = []
