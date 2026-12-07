from datetime import date, datetime
from typing import Optional

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin, utc_now
from app.models.enums import AchievementCategory, RevisionSourceReason, StudyTaskType


class Bookmark(Base, TimestampMixin):
    __tablename__ = "bookmarks"
    __table_args__ = (
        UniqueConstraint("user_id", "question_id", name="uq_bookmarks_user_question"),
        Index("ix_bookmarks_user_difficult", "user_id", "is_difficult"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[int] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), nullable=False, index=True)
    note_ta: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_difficult: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class RevisionItem(Base, TimestampMixin):
    __tablename__ = "revision_items"
    __table_args__ = (
        Index("ix_revision_items_due", "user_id", "next_review_date", "is_mastered"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    question_id: Mapped[Optional[int]] = mapped_column(ForeignKey("questions.id", ondelete="CASCADE"), nullable=True, index=True)
    chapter_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("textbook_chapters.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    source_reason: Mapped[str] = mapped_column(
        String(32),
        default=RevisionSourceReason.WRONG_ANSWER.value,
        nullable=False,
    )
    wrong_count: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    repetition_stage: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ease_factor: Mapped[float] = mapped_column(Float, default=2.5, nullable=False)
    next_review_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    last_reviewed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    is_mastered: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class StudyPlan(Base, TimestampMixin):
    __tablename__ = "study_plans"
    __table_args__ = (
        Index("ix_study_plans_user_date", "user_id", "plan_date", "is_completed"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    plan_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    title_ta: Mapped[str] = mapped_column(String(255), nullable=False)
    task_type: Mapped[str] = mapped_column(String(32), default=StudyTaskType.CHAPTER_STUDY.value, nullable=False)
    chapter_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("textbook_chapters.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    target_minutes: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    target_questions: Mapped[int] = mapped_column(Integer, default=10, nullable=False)
    completed_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    completed_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class DailyProgress(Base, TimestampMixin):
    __tablename__ = "daily_progress"
    __table_args__ = (
        UniqueConstraint("user_id", "progress_date", name="uq_daily_progress_user_date"),
        Index("ix_daily_progress_user_date", "user_id", "progress_date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    progress_date: Mapped[date] = mapped_column(Date, default=date.today, nullable=False)
    questions_attempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    correct_answers: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    study_minutes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    chapters_completed_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    mock_tests_completed: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    points_earned: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    goal_met: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class Achievement(Base, TimestampMixin):
    __tablename__ = "achievements"
    __table_args__ = (
        UniqueConstraint("user_id", "badge_code", name="uq_achievements_user_badge"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    badge_code: Mapped[str] = mapped_column(String(64), nullable=False)
    title_ta: Mapped[str] = mapped_column(String(150), nullable=False)
    title_en: Mapped[str] = mapped_column(String(150), nullable=False)
    description_ta: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(32), default=AchievementCategory.MILESTONE.value, nullable=False)
    points_awarded: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unlocked_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)


class Leaderboard(Base, TimestampMixin):
    __tablename__ = "leaderboard"
    __table_args__ = (
        UniqueConstraint("user_id", "week_start_date", name="uq_leaderboard_user_week"),
        Index("ix_leaderboard_week_points", "week_start_date", "weekly_points"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    week_start_date: Mapped[date] = mapped_column(Date, nullable=False)
    weekly_points: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    questions_attempted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    accuracy_pct: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    streak_days: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    rank_position: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
