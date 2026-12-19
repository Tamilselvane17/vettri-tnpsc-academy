from datetime import date, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.db.session import get_db
from app.models.assessment import MockTest, TestAttempt
from app.models.learning import DailyProgress
from app.models.library import Textbook, TextbookChapter
from app.models.user import StudentProfile, User

router = APIRouter(prefix="/dashboard", tags=["Dashboard"])


@router.get("/summary")
def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.scalar(select(StudentProfile).where(StudentProfile.user_id == current_user.id))
    today = date.today()
    today_progress = db.scalar(
        select(DailyProgress).where(
            DailyProgress.user_id == current_user.id,
            DailyProgress.progress_date == today,
        )
    )

    total_attempted = db.scalar(
        select(func.coalesce(func.sum(DailyProgress.questions_attempted), 0)).where(
            DailyProgress.user_id == current_user.id
        )
    ) or 0
    total_correct = db.scalar(
        select(func.coalesce(func.sum(DailyProgress.correct_answers), 0)).where(
            DailyProgress.user_id == current_user.id
        )
    ) or 0
    accuracy_pct = round((total_correct / total_attempted) * 100, 1) if total_attempted > 0 else 0.0

    total_chapters = db.scalar(
        select(func.count(TextbookChapter.id))
        .join(Textbook, Textbook.id == TextbookChapter.textbook_id)
        .where(Textbook.is_active.is_(True), Textbook.is_authorized.is_(True))
    ) or 0
    completed_chapters = db.scalar(
        select(func.coalesce(func.sum(DailyProgress.chapters_completed_count), 0)).where(
            DailyProgress.user_id == current_user.id
        )
    ) or 0
    pending_chapters = max(0, int(total_chapters) - int(completed_chapters))

    cal_start = today - timedelta(days=29)
    cal_rows = list(
        db.scalars(
            select(DailyProgress)
            .where(
                DailyProgress.user_id == current_user.id,
                DailyProgress.progress_date >= cal_start,
            )
            .order_by(DailyProgress.progress_date)
        )
    )
    by_date = {row.progress_date: row for row in cal_rows}
    week_start = today - timedelta(days=6)
    weekly_chart = []
    for offset in range(7):
        day = week_start + timedelta(days=offset)
        rec = by_date.get(day)
        weekly_chart.append(
            {
                "date": day.isoformat(),
                "label": day.strftime("%a"),
                "questions": rec.questions_attempted if rec else 0,
                "correct": rec.correct_answers if rec else 0,
                "minutes": rec.study_minutes if rec else 0,
            }
        )

    calendar_30d = []
    for offset in range(30):
        day = cal_start + timedelta(days=offset)
        rec = by_date.get(day)
        calendar_30d.append(
            {
                "date": day.isoformat(),
                "day_num": day.day,
                "questions_attempted": rec.questions_attempted if rec else 0,
                "study_minutes": rec.study_minutes if rec else 0,
                "goal_met": bool(rec.goal_met) if rec else False,
            }
        )

    recent_attempts = db.execute(
        select(TestAttempt, MockTest.title_ta)
        .join(MockTest, MockTest.id == TestAttempt.mock_test_id)
        .where(TestAttempt.user_id == current_user.id)
        .order_by(TestAttempt.started_at.desc())
        .limit(5)
    ).all()

    return {
        "target_exam": profile.target_exam if profile else "TNPSC Group IV",
        "daily_study_goal_minutes": profile.daily_study_goal_minutes if profile else 60,
        "daily_question_goal": profile.daily_question_goal if profile else 20,
        "today_questions_attempted": today_progress.questions_attempted if today_progress else 0,
        "today_study_minutes": today_progress.study_minutes if today_progress else 0,
        "accuracy_pct": accuracy_pct,
        "total_study_minutes": profile.total_study_minutes if profile else 0,
        "current_streak": profile.current_streak if profile else 0,
        "total_points": profile.total_points if profile else 0,
        "completed_chapters": int(completed_chapters),
        "pending_chapters": int(pending_chapters),
        "total_chapters": int(total_chapters),
        "weekly_chart": weekly_chart,
        "calendar_30d": calendar_30d,
        "recent_mock_tests": [
            {
                "id": attempt.id,
                "mock_test_id": attempt.mock_test_id,
                "mock_test_title_ta": title_ta,
                "score": attempt.score,
                "max_score": attempt.max_score,
                "accuracy_pct": attempt.accuracy_pct,
                "status": attempt.status,
            }
            for attempt, title_ta in recent_attempts
        ],
    }
