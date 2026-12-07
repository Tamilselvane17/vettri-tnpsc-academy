from typing import Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.models.enums import DocumentSourceType, ExtractionMethod, ProcessingStatus


class Textbook(Base, TimestampMixin):
    __tablename__ = "textbooks"
    __table_args__ = (
        CheckConstraint("standard_class >= 6 AND standard_class <= 10", name="ck_textbooks_standard_class"),
        Index("ix_textbooks_class_status", "standard_class", "processing_status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title_ta: Mapped[str] = mapped_column(String(255), nullable=False)
    title_en: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    standard_class: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    subject: Mapped[str] = mapped_column(String(100), default="Tamil", nullable=False)
    term: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    academic_year: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    file_hash_sha256: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    total_pages: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    processing_status: Mapped[str] = mapped_column(
        String(32),
        default=ProcessingStatus.UPLOADED.value,
        nullable=False,
        index=True,
    )
    processing_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_authorized: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    uploaded_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)

    chapters: Mapped[list["TextbookChapter"]] = relationship(
        back_populates="textbook",
        cascade="all, delete-orphan",
        order_by="TextbookChapter.chapter_number",
    )
    chunks: Mapped[list["DocumentChunk"]] = relationship(
        back_populates="textbook",
        cascade="all, delete-orphan",
    )


class TextbookChapter(Base, TimestampMixin):
    __tablename__ = "textbook_chapters"
    __table_args__ = (
        UniqueConstraint("textbook_id", "chapter_number", name="uq_textbook_chapter_num"),
        Index("ix_textbook_chapters_book_num", "textbook_id", "chapter_number"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    textbook_id: Mapped[int] = mapped_column(ForeignKey("textbooks.id", ondelete="CASCADE"), nullable=False, index=True)
    chapter_number: Mapped[int] = mapped_column(Integer, nullable=False)
    title_ta: Mapped[str] = mapped_column(String(255), nullable=False)
    title_en: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    unit_name: Mapped[Optional[str]] = mapped_column(String(150), nullable=True)
    start_page: Mapped[int] = mapped_column(Integer, nullable=False)
    end_page: Mapped[int] = mapped_column(Integer, nullable=False)
    summary_ta: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    textbook: Mapped["Textbook"] = relationship(back_populates="chapters")
    chunks: Mapped[list["DocumentChunk"]] = relationship(back_populates="chapter")


class QuestionPaper(Base, TimestampMixin):
    __tablename__ = "question_papers"
    __table_args__ = (
        Index("ix_question_papers_year_exam", "exam_year", "exam_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title_ta: Mapped[str] = mapped_column(String(255), nullable=False)
    title_en: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    exam_name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    exam_year: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    paper_code: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    file_name: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    file_size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    file_hash_sha256: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    total_pages: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    processing_status: Mapped[str] = mapped_column(
        String(32),
        default=ProcessingStatus.UPLOADED.value,
        nullable=False,
        index=True,
    )
    processing_error: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_authorized: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    uploaded_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)

    chunks: Mapped[list["DocumentChunk"]] = relationship(
        back_populates="question_paper",
        cascade="all, delete-orphan",
    )


class DocumentChunk(Base, TimestampMixin):
    __tablename__ = "document_chunks"
    __table_args__ = (
        Index("ix_document_chunks_source", "source_type", "textbook_id", "question_paper_id"),
        Index("ix_document_chunks_chapter_page", "chapter_id", "page_number"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    source_type: Mapped[str] = mapped_column(
        String(32),
        default=DocumentSourceType.TEXTBOOK.value,
        nullable=False,
        index=True,
    )
    textbook_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("textbooks.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    chapter_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("textbook_chapters.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    question_paper_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("question_papers.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    page_number: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    chunk_index: Mapped[int] = mapped_column(Integer, nullable=False)
    content_text: Mapped[str] = mapped_column(Text, nullable=False)
    token_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    extraction_method: Mapped[str] = mapped_column(
        String(32),
        default=ExtractionMethod.PYMUPDF.value,
        nullable=False,
    )
    metadata_json: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)

    textbook: Mapped[Optional["Textbook"]] = relationship(back_populates="chunks")
    chapter: Mapped[Optional["TextbookChapter"]] = relationship(back_populates="chunks")
    question_paper: Mapped[Optional["QuestionPaper"]] = relationship(back_populates="chunks")
    embedding: Mapped[Optional["Embedding"]] = relationship(
        back_populates="chunk",
        uselist=False,
        cascade="all, delete-orphan",
    )


class Embedding(Base, TimestampMixin):
    __tablename__ = "embeddings"
    __table_args__ = (
        Index("ix_embeddings_model_name", "model_name"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    chunk_id: Mapped[int] = mapped_column(
        ForeignKey("document_chunks.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
        index=True,
    )
    model_name: Mapped[str] = mapped_column(String(120), nullable=False)
    dimensions: Mapped[int] = mapped_column(Integer, nullable=False)
    vector_json: Mapped[list[float]] = mapped_column(JSON, nullable=False)

    chunk: Mapped["DocumentChunk"] = relationship(back_populates="embedding")


class AIGenerationLog(Base, TimestampMixin):
    __tablename__ = "ai_generation_logs"
    __table_args__ = (
        Index("ix_ai_generation_logs_status", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    requested_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    textbook_id: Mapped[Optional[int]] = mapped_column(ForeignKey("textbooks.id", ondelete="SET NULL"), nullable=True)
    chapter_id: Mapped[Optional[int]] = mapped_column(ForeignKey("textbook_chapters.id", ondelete="SET NULL"), nullable=True)
    question_paper_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("question_papers.id", ondelete="SET NULL"),
        nullable=True,
    )
    category: Mapped[str] = mapped_column(String(50), nullable=False)
    difficulty: Mapped[str] = mapped_column(String(32), nullable=False)
    question_format: Mapped[str] = mapped_column(String(32), nullable=False)
    requested_count: Mapped[int] = mapped_column(Integer, nullable=False)
    generated_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    flagged_for_review_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    model_name: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(String(32), default="pending", nullable=False)
    error_message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    duration_ms: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
