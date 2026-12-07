from datetime import date, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.db.base import utc_now
from app.models.enums import AchievementCategory, RevisionSourceReason
from app.models.learning import Achievement, DailyProgress, Leaderboard, RevisionItem
from app.models.user import StudentProfile


def _week_start(target_date: date) -> date:
    return target_date - timedelta(days=target_date.weekday())


def record_learning_activity(
    db: Session,
    user_id: int,
    questions_attempted: int = 0,
    correct_answers: int = 0,
    study_minutes: int = 0,
    mock_tests_completed: int = 0,
    chapters_completed: int = 0,
    points_earned: int = 0,
) -> None:
    today = date.today()
    profile = db.scalar(select(StudentProfile).where(StudentProfile.user_id == user_id))
    if not profile:
        profile = StudentProfile(user_id=user_id)
        db.add(profile)
        db.flush()

    # Update streak based on last_activity_date
    if profile.last_activity_date is None:
        profile.current_streak = 1
    elif profile.last_activity_date == today:
        pass
    elif profile.last_activity_date == today - timedelta(days=1):
        profile.current_streak += 1
    else:
        profile.current_streak = 1

    profile.longest_streak = max(profile.longest_streak, profile.current_streak)
    profile.last_activity_date = today
    profile.total_points += points_earned
    profile.total_study_minutes += study_minutes

    # Daily progress row
    daily = db.scalar(
        select(DailyProgress).where(
            DailyProgress.user_id == user_id,
            DailyProgress.progress_date == today,
        )
    )
    if not daily:
        daily = DailyProgress(user_id=user_id, progress_date=today)
        db.add(daily)
        db.flush()

    daily.questions_attempted += questions_attempted
    daily.correct_answers += correct_answers
    daily.study_minutes += study_minutes
    daily.mock_tests_completed += mock_tests_completed
    daily.chapters_completed_count += chapters_completed
    daily.points_earned += points_earned
    daily.goal_met = (
        daily.questions_attempted >= profile.daily_question_goal
        or daily.study_minutes >= profile.daily_study_goal_minutes
    )

    # Weekly leaderboard row
    wk_start = _week_start(today)
    lb = db.scalar(
        select(Leaderboard).where(
            Leaderboard.user_id == user_id,
            Leaderboard.week_start_date == wk_start,
        )
    )
    if not lb:
        lb = Leaderboard(user_id=user_id, week_start_date=wk_start)
        db.add(lb)
        db.flush()

    lb.weekly_points += points_earned
    lb.questions_attempted += questions_attempted
    lb.streak_days = profile.current_streak

    wk_correct = db.scalar(
        select(func.coalesce(func.sum(DailyProgress.correct_answers), 0)).where(
            DailyProgress.user_id == user_id,
            DailyProgress.progress_date >= wk_start,
        )
    ) or 0
    wk_total = db.scalar(
        select(func.coalesce(func.sum(DailyProgress.questions_attempted), 0)).where(
            DailyProgress.user_id == user_id,
            DailyProgress.progress_date >= wk_start,
        )
    ) or 0
    lb.accuracy_pct = round((wk_correct / wk_total) * 100, 1) if wk_total > 0 else 0.0

    # Recompute weekly ranks
    all_week = list(
        db.scalars(
            select(Leaderboard)
            .where(Leaderboard.week_start_date == wk_start)
            .order_by(Leaderboard.weekly_points.desc(), Leaderboard.streak_days.desc())
        )
    )
    for rank_idx, entry in enumerate(all_week, start=1):
        entry.rank_position = rank_idx

    # Consistency & milestone badges
    _award_badges(db, user_id, profile, daily)


def add_wrong_answer_to_revision(
    db: Session,
    user_id: int,
    question_id: int,
    chapter_id: int | None,
) -> None:
    item = db.scalar(
        select(RevisionItem).where(
            RevisionItem.user_id == user_id,
            RevisionItem.question_id == question_id,
        )
    )
    if item:
        item.wrong_count += 1
        item.repetition_stage = 0
        item.next_review_date = date.today() + timedelta(days=1)
        item.is_mastered = False
    else:
        db.add(
            RevisionItem(
                user_id=user_id,
                question_id=question_id,
                chapter_id=chapter_id,
                source_reason=RevisionSourceReason.WRONG_ANSWER.value,
                wrong_count=1,
                repetition_stage=0,
                ease_factor=2.5,
                next_review_date=date.today() + timedelta(days=1),
                is_mastered=False,
            )
        )


def _award_badges(db: Session, user_id: int, profile: StudentProfile, daily: DailyProgress) -> None:
    existing_codes = set(
        db.scalars(select(Achievement.badge_code).where(Achievement.user_id == user_id))
    )
    candidates: list[tuple[bool, str, str, str, str, str, int]] = [
        (
            profile.total_points >= 10,
            "first_step",
            "முதல் அடி",
            "First Step",
            "முதல் பயிற்சியை வெற்றிகரமாக நிறைவு செய்தீர்கள்.",
            AchievementCategory.MILESTONE.value,
            10,
        ),
        (
            daily.goal_met,
            "daily_goal_keeper",
            "தினசரி இலக்கு நாயகன்",
            "Daily Goal Keeper",
            "இன்றைய தினசரி கற்றல் இலக்கை நிறைவு செய்தீர்கள்.",
            AchievementCategory.CONSISTENCY.value,
            20,
        ),
        (
            profile.current_streak >= 3,
            "streak_3",
            "3-நாள் தொடர்ச்சி",
            "3-Day Consistency",
            "தொடர்ந்து 3 நாட்கள் இடைவிடாமல் பயிற்சி செய்தீர்கள்.",
            AchievementCategory.STREAK.value,
            30,
        ),
        (
            profile.current_streak >= 7,
            "streak_7",
            "வார சாதனையாளர்",
            "7-Day Streak Champion",
            "தொடர்ந்து 7 நாட்கள் TNPSC பயிற்சியில் ஈடுபட்டீர்கள்.",
            AchievementCategory.STREAK.value,
            70,
        ),
    ]
    for cond, code, ta, en, desc, cat, pts in candidates:
        if cond and code not in existing_codes:
            db.add(
                Achievement(
                    user_id=user_id,
                    badge_code=code,
                    title_ta=ta,
                    title_en=en,
                    description_ta=desc,
                    category=cat,
                    points_awarded=pts,
                    unlocked_at=utc_now(),
                )
            )
            profile.total_points += pts
