from datetime import datetime
from typing import Any, Optional

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, utc_now
from app.models.enums import MockTestCategory, PracticeMode, TestAttemptStatus


class MockTest(Base, TimestampMixin):
    __tablename__ = "mock_tests"
    __table_args__ = (
        Index("ix_mock_tests_cat_pub", "test_category", "is_published"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title_ta: Mapped[str] = mapped_column(String(255), nullable=False)
    title_en: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    description_ta: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    test_category: Mapped[str] = mapped_column(
        String(32),
        default=MockTestCategory.CUSTOM.value,
        nullable=False,
        index=True,
    )
    standard_class: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    chapter_id: Mapped[Optional[int]] = mapped_column(ForeignKey("textbook_chapters.id", ondelete="SET NULL"), nullable=True)
    exam_year: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    max_marks: Mapped[float] = mapped_column(Float, nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    marks_per_question: Mapped[float] = mapped_column(Float, default=1.5, nullable=False)
    negative_marks_per_wrong: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    distribution_config: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)

    test_questions: Mapped[list["MockTestQuestion"]] = relationship(
        back_populates="mock_test",
        cascade="all, delete-orphan",
        order_by="MockTestQuestion.question_order",
    )
    attempts: Mapped[list["TestAttempt"]] = relationship(
        back_populates="mock_test",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )


class MockTestQuestion(Base, TimestampMixin):
    __tablename__ = "mock_test_questions"
    __table_args__ = (
        UniqueConstraint("mock_test_id", "question_id", name="uq_mock_test_question"),
        Index("ix_mock_test_questions_order", "mock_test_id", "question_order"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    mock_test_id: Mapped[int] = mapped_column(ForeignKey("mock_tests.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)
    question_order: Mapped[int] = mapped_column(Integer, nullable=False)
    marks_override: Mapped[Optional[float]] = mapped_column(Float, nullable=True)

    mock_test: Mapped["MockTest"] = relationship(back_populates="test_questions")


class PracticeSession(Base, TimestampMixin):
    __tablename__ = "practice_sessions"
    __table_args__ = (
        Index("ix_practice_sessions_user_mode", "user_id", "mode", "started_at"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    mode: Mapped[str] = mapped_column(String(32), default=PracticeMode.DAILY_10.value, nullable=False)
    chapter_id: Mapped[Optional[int]] = mapped_column(ForeignKey("textbook_chapters.id", ondelete="SET NULL"), nullable=True)
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    correct_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    incorrect_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    accuracy_pct: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    time_taken_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    points_earned: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    answers: Mapped[list["StudentAnswer"]] = relationship(
        back_populates="practice_session",
        cascade="all, delete-orphan",
    )


class TestAttempt(Base, TimestampMixin):
    __tablename__ = "test_attempts"
    __table_args__ = (
        Index("ix_test_attempts_user_test", "user_id", "mock_test_id", "status"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    mock_test_id: Mapped[int] = mapped_column(ForeignKey("mock_tests.id", ondelete="CASCADE"), nullable=False, index=True)
    status: Mapped[str] = mapped_column(
        String(32),
        default=TestAttemptStatus.IN_PROGRESS.value,
        nullable=False,
        index=True,
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    submitted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    time_taken_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_attempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    correct_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    incorrect_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unanswered_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    max_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    accuracy_pct: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    saved_state_json: Mapped[Optional[dict[str, Any]]] = mapped_column(JSON, nullable=True)

    mock_test: Mapped["MockTest"] = relationship(back_populates="attempts")
    answers: Mapped[list["StudentAnswer"]] = relationship(
        back_populates="test_attempt",
        cascade="all, delete-orphan",
    )


class StudentAnswer(Base, TimestampMixin):
    __tablename__ = "student_answers"
    __table_args__ = (
        Index("ix_student_answers_user_question", "user_id", "question_id", "is_correct"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)
    test_attempt_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("test_attempts.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    practice_session_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("practice_sessions.id", ondelete="CASCADE"),
        nullable=True,
        index=True,
    )
    selected_answer: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_marked_for_review: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    time_spent_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    answered_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    test_attempt: Mapped[Optional["TestAttempt"]] = relationship(back_populates="answers")
    practice_session: Mapped[Optional["PracticeSession"]] = relationship(back_populates="answers")
