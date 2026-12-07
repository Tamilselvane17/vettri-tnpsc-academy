from typing import Optional

from sqlalchemy import Boolean, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin
from app.models.enums import (
    DocumentSourceType,
    QuestionCategory,
    QuestionDifficulty,
    QuestionFormat,
    ReportStatus,
    VerificationStatus,
)


class Question(Base, TimestampMixin):
    __tablename__ = "questions"
    __table_args__ = (
        Index("ix_questions_filter", "category", "difficulty", "verification_status"),
        Index("ix_questions_source_refs", "standard_class", "chapter_id", "exam_year"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    question_text_ta: Mapped[str] = mapped_column(Text, nullable=False)
    question_text_en: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    category: Mapped[str] = mapped_column(
        String(50),
        default=QuestionCategory.LITERATURE.value,
        nullable=False,
        index=True,
    )
    difficulty: Mapped[str] = mapped_column(
        String(32),
        default=QuestionDifficulty.MEDIUM.value,
        nullable=False,
        index=True,
    )
    question_format: Mapped[str] = mapped_column(
        String(32),
        default=QuestionFormat.MCQ.value,
        nullable=False,
    )
    correct_answer: Mapped[str] = mapped_column(String(500), nullable=False)
    explanation_ta: Mapped[str] = mapped_column(Text, nullable=False)
    source_type: Mapped[str] = mapped_column(
        String(32),
        default=DocumentSourceType.TEXTBOOK.value,
        nullable=False,
    )
    textbook_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("textbooks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    chapter_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("textbook_chapters.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    question_paper_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("question_papers.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    source_chunk_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("document_chunks.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    standard_class: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    page_number: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    exam_year: Mapped[Optional[int]] = mapped_column(Integer, nullable=True, index=True)
    is_ai_generated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    verification_status: Mapped[str] = mapped_column(
        String(32),
        default=VerificationStatus.PENDING_REVIEW.value,
        nullable=False,
        index=True,
    )
    review_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reported_error_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reviewed_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    options: Mapped[list["QuestionOption"]] = relationship(
        back_populates="question",
        cascade="all, delete-orphan",
        order_by="QuestionOption.display_order",
    )
    reports: Mapped[list["QuestionReport"]] = relationship(
        back_populates="question",
        cascade="all, delete-orphan",
    )


class QuestionOption(Base, TimestampMixin):
    __tablename__ = "question_options"
    __table_args__ = (
        Index("ix_question_options_q_order", "question_id", "display_order"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    question_id: Mapped[int] = mapped_column(
        ForeignKey("questions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    option_label: Mapped[str] = mapped_column(String(10), nullable=False)
    option_text_ta: Mapped[str] = mapped_column(Text, nullable=False)
    option_text_en: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    display_order: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    question: Mapped["Question"] = relationship(back_populates="options")


class QuestionReport(Base, TimestampMixin):
    __tablename__ = "question_reports"
    __table_args__ = (
        Index("ix_question_reports_status", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    question_id: Mapped[int] = mapped_column(
        ForeignKey("questions.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    reported_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    reason_ta: Mapped[str] = mapped_column(Text, nullable=False)
    status: Mapped[str] = mapped_column(String(32), default=ReportStatus.OPEN.value, nullable=False)
    admin_resolution_note: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    resolved_by: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    question: Mapped["Question"] = relationship(back_populates="reports")
