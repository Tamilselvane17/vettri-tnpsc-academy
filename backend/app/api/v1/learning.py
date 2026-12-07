from datetime import date, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.db.base import utc_now
from app.db.session import get_db
from app.models.assessment import StudentAnswer
from app.models.enums import RevisionSourceReason, StudyTaskType
from app.models.learning import (
    Achievement,
    Bookmark,
    DailyProgress,
    Leaderboard,
    RevisionItem,
    StudyPlan,
)
from app.models.library import Textbook, TextbookChapter
from app.models.question import Question
from app.models.user import StudentProfile, User
from app.services.progress_service import _week_start, record_learning_activity

router = APIRouter(tags=["Revision, Study Planner & Gamification"])


class BookmarkCreateRequest(BaseModel):
    question_id: int
    note_ta: Optional[str] = None
    is_difficult: bool = False


class RevisionReviewRequest(BaseModel):
    remembered: bool


class StudyTaskCreateRequest(BaseModel):
    plan_date: Optional[date] = None
    title_ta: str = Field(..., min_length=2, max_length=255)
    task_type: StudyTaskType = StudyTaskType.CHAPTER_STUDY
    chapter_id: Optional[int] = None
    target_minutes: int = Field(default=30, ge=5, le=300)
    target_questions: int = Field(default=10, ge=0, le=200)


class StudyTaskUpdateRequest(BaseModel):
    is_completed: Optional[bool] = None
    completed_minutes: Optional[int] = Field(default=None, ge=0, le=600)


class LogStudySessionRequest(BaseModel):
    minutes: int = Field(..., ge=1, le=240)


# ---------------- REVISION CENTRE ---------------- #

@router.get("/revision/bookmarks")
def list_bookmarks(
    difficult_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Bookmark, Question)
        .join(Question, Question.id == Bookmark.question_id)
        .where(Bookmark.user_id == current_user.id)
        .order_by(Bookmark.id.desc())
    )
    if difficult_only:
        stmt = stmt.where(Bookmark.is_difficult.is_(True))

    rows = db.execute(stmt).all()
    return [
        {
            "id": bm.id,
            "question_id": q.id,
            "question_text_ta": q.question_text_ta,
            "correct_answer": q.correct_answer,
            "explanation_ta": q.explanation_ta,
            "category": q.category,
            "standard_class": q.standard_class,
            "page_number": q.page_number,
            "note_ta": bm.note_ta,
            "is_difficult": bm.is_difficult,
        }
        for bm, q in rows
    ]


@router.post("/revision/bookmarks", status_code=status.HTTP_201_CREATED)
def upsert_bookmark(
    payload: BookmarkCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.get(Question, payload.question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினா கிடைக்கவில்லை.")

    bm = db.scalar(
        select(Bookmark).where(
            Bookmark.user_id == current_user.id,
            Bookmark.question_id == payload.question_id,
        )
    )
    if bm:
        bm.is_difficult = payload.is_difficult
        if payload.note_ta is not None:
            bm.note_ta = payload.note_ta
    else:
        bm = Bookmark(
            user_id=current_user.id,
            question_id=payload.question_id,
            note_ta=payload.note_ta,
            is_difficult=payload.is_difficult,
        )
        db.add(bm)

    if payload.is_difficult:
        existing_rev = db.scalar(
            select(RevisionItem).where(
                RevisionItem.user_id == current_user.id,
                RevisionItem.question_id == payload.question_id,
            )
        )
        if not existing_rev:
            db.add(
                RevisionItem(
                    user_id=current_user.id,
                    question_id=payload.question_id,
                    chapter_id=q.chapter_id,
                    source_reason=RevisionSourceReason.DIFFICULT.value,
                    next_review_date=date.today(),
                )
            )
    db.commit()
    db.refresh(bm)
    return {"id": bm.id, "question_id": bm.question_id, "is_difficult": bm.is_difficult}


@router.delete("/revision/bookmarks/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_bookmark(
    question_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    bm = db.scalar(
        select(Bookmark).where(
            Bookmark.user_id == current_user.id,
            Bookmark.question_id == question_id,
        )
    )
    if bm:
        db.delete(bm)
        db.commit()


@router.get("/revision/items")
def list_revision_items(
    due_only: bool = Query(default=False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(RevisionItem, Question)
        .join(Question, Question.id == RevisionItem.question_id)
        .options(joinedload(Question.options))
        .where(RevisionItem.user_id == current_user.id)
        .order_by(RevisionItem.next_review_date.asc(), RevisionItem.wrong_count.desc())
    )
    if due_only:
        stmt = stmt.where(
            RevisionItem.is_mastered.is_(False),
            RevisionItem.next_review_date <= date.today(),
        )

    rows = db.execute(stmt).unique().all()
    return [
        {
            "id": item.id,
            "question_id": q.id,
            "question_text_ta": q.question_text_ta,
            "correct_answer": q.correct_answer,
            "explanation_ta": q.explanation_ta,
            "options": [
                {"option_label": o.option_label, "option_text_ta": o.option_text_ta}
                for o in q.options
            ],
            "source_reason": item.source_reason,
            "wrong_count": item.wrong_count,
            "repetition_stage": item.repetition_stage,
            "next_review_date": item.next_review_date,
            "is_mastered": item.is_mastered,
        }
        for item, q in rows
    ]


@router.post("/revision/items/{item_id}/review")
def review_spaced_repetition_item(
    item_id: int,
    payload: RevisionReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.get(RevisionItem, item_id)
    if not item or item.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="திருப்புதல் உருப்படி கிடைக்கவில்லை.")

    intervals = [1, 3, 7, 14, 30]
    if payload.remembered:
        item.repetition_stage += 1
        if item.repetition_stage >= len(intervals):
            item.is_mastered = True
            item.next_review_date = date.today() + timedelta(days=30)
        else:
            days = intervals[item.repetition_stage]
            item.next_review_date = date.today() + timedelta(days=days)
        record_learning_activity(db=db, user_id=current_user.id, points_earned=5)
    else:
        item.repetition_stage = 0
        item.wrong_count += 1
        item.is_mastered = False
        item.next_review_date = date.today() + timedelta(days=1)

    item.last_reviewed_at = utc_now()
    db.commit()
    return {
        "id": item.id,
        "repetition_stage": item.repetition_stage,
        "next_review_date": item.next_review_date,
        "is_mastered": item.is_mastered,
    }


class RetryWrongRequest(BaseModel):
    selected_answer: str


@router.post("/revision/items/{item_id}/retry")
def retry_revision_question(
    item_id: int,
    payload: RetryWrongRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    item = db.get(RevisionItem, item_id)
    if not item or item.user_id != current_user.id or not item.question_id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="திருப்புதல் வினா கிடைக்கவில்லை.")
    q = db.get(Question, item.question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினா கிடைக்கவில்லை.")

    selected = payload.selected_answer.strip()
    is_correct = selected.lower() == q.correct_answer.strip().lower()
    db.add(
        StudentAnswer(
            user_id=current_user.id,
            question_id=q.id,
            selected_answer=selected,
            is_correct=is_correct,
            answered_at=utc_now(),
        )
    )
    intervals = [1, 3, 7, 14, 30]
    if is_correct:
        item.repetition_stage += 1
        if item.repetition_stage >= len(intervals):
            item.is_mastered = True
            item.next_review_date = date.today() + timedelta(days=30)
        else:
            item.next_review_date = date.today() + timedelta(days=intervals[item.repetition_stage])
        record_learning_activity(
            db=db,
            user_id=current_user.id,
            questions_attempted=1,
            correct_answers=1,
            points_earned=5,
        )
    else:
        item.repetition_stage = 0
        item.wrong_count += 1
        item.is_mastered = False
        item.next_review_date = date.today() + timedelta(days=1)
        record_learning_activity(
            db=db,
            user_id=current_user.id,
            questions_attempted=1,
            correct_answers=0,
            points_earned=1,
        )
    item.last_reviewed_at = utc_now()
    db.commit()
    return {
        "is_correct": is_correct,
        "correct_answer": q.correct_answer,
        "explanation_ta": q.explanation_ta,
        "repetition_stage": item.repetition_stage,
        "is_mastered": item.is_mastered,
    }


@router.get("/planner/chapters-progress")
def get_chapters_progress(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(TextbookChapter, Textbook)
        .join(Textbook, Textbook.id == TextbookChapter.textbook_id)
        .where(Textbook.is_active.is_(True), Textbook.is_authorized.is_(True))
        .order_by(Textbook.standard_class, TextbookChapter.chapter_number)
    ).all()
    completed_chapter_ids = set(
        db.scalars(
            select(StudyPlan.chapter_id).where(
                StudyPlan.user_id == current_user.id,
                StudyPlan.is_completed.is_(True),
                StudyPlan.chapter_id.is_not(None),
            )
        )
    )
    return [
        {
            "chapter_id": ch.id,
            "textbook_id": book.id,
            "standard_class": book.standard_class,
            "textbook_title_ta": book.title_ta,
            "chapter_number": ch.chapter_number,
            "title_ta": ch.title_ta,
            "start_page": ch.start_page,
            "end_page": ch.end_page,
            "is_completed": ch.id in completed_chapter_ids,
        }
        for ch, book in rows
    ]


# ---------------- STUDY PLANNER ---------------- #

@router.get("/planner/tasks")
def list_study_tasks(
    start_date: Optional[date] = Query(default=None),
    end_date: Optional[date] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(StudyPlan).where(StudyPlan.user_id == current_user.id).order_by(StudyPlan.plan_date.asc(), StudyPlan.id.asc())
    if start_date:
        stmt = stmt.where(StudyPlan.plan_date >= start_date)
    if end_date:
        stmt = stmt.where(StudyPlan.plan_date <= end_date)

    tasks = list(db.scalars(stmt))
    return [
        {
            "id": task.id,
            "plan_date": task.plan_date,
            "title_ta": task.title_ta,
            "task_type": task.task_type,
            "chapter_id": task.chapter_id,
            "target_minutes": task.target_minutes,
            "target_questions": task.target_questions,
            "completed_minutes": task.completed_minutes,
            "is_completed": task.is_completed,
        }
        for task in tasks
    ]


@router.post("/planner/tasks", status_code=status.HTTP_201_CREATED)
def create_study_task(
    payload: StudyTaskCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = StudyPlan(
        user_id=current_user.id,
        plan_date=payload.plan_date or date.today(),
        title_ta=payload.title_ta.strip(),
        task_type=payload.task_type.value,
        chapter_id=payload.chapter_id,
        target_minutes=payload.target_minutes,
        target_questions=payload.target_questions,
    )
    db.add(task)
    db.commit()
    db.refresh(task)
    return {
        "id": task.id,
        "plan_date": task.plan_date,
        "title_ta": task.title_ta,
        "task_type": task.task_type,
        "target_minutes": task.target_minutes,
        "target_questions": task.target_questions,
        "completed_minutes": task.completed_minutes,
        "is_completed": task.is_completed,
    }


@router.patch("/planner/tasks/{task_id}")
def update_study_task(
    task_id: int,
    payload: StudyTaskUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.get(StudyPlan, task_id)
    if not task or task.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="படிப்பு இலக்கு கிடைக்கவில்லை.")

    was_completed = task.is_completed
    if payload.is_completed is not None:
        task.is_completed = payload.is_completed
        task.completed_at = utc_now() if payload.is_completed else None
    if payload.completed_minutes is not None:
        task.completed_minutes = payload.completed_minutes

    if not was_completed and task.is_completed:
        record_learning_activity(
            db=db,
            user_id=current_user.id,
            study_minutes=task.completed_minutes or task.target_minutes,
            chapters_completed=1 if task.task_type == StudyTaskType.CHAPTER_STUDY.value else 0,
            points_earned=10,
        )

    db.commit()
    db.refresh(task)
    return {"id": task.id, "is_completed": task.is_completed, "completed_minutes": task.completed_minutes}


@router.delete("/planner/tasks/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_study_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    task = db.get(StudyPlan, task_id)
    if not task or task.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="படிப்பு இலக்கு கிடைக்கவில்லை.")
    db.delete(task)
    db.commit()


@router.post("/planner/log-session")
def log_study_timer_session(
    payload: LogStudySessionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    record_learning_activity(
        db=db,
        user_id=current_user.id,
        study_minutes=payload.minutes,
        points_earned=max(5, payload.minutes // 5),
    )
    db.commit()
    return {"logged_minutes": payload.minutes}


# ---------------- GAMIFICATION & LEADERBOARD ---------------- #

@router.get("/gamification/leaderboard")
def get_weekly_leaderboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    wk_start = _week_start(date.today())
    rows = db.execute(
        select(Leaderboard, User)
        .join(User, User.id == Leaderboard.user_id)
        .where(Leaderboard.week_start_date == wk_start)
        .order_by(Leaderboard.weekly_points.desc(), Leaderboard.streak_days.desc())
        .limit(50)
    ).all()

    entries = [
        {
            "rank": idx,
            "user_id": usr.id,
            "full_name": usr.full_name,
            "weekly_points": lb.weekly_points,
            "questions_attempted": lb.questions_attempted,
            "accuracy_pct": lb.accuracy_pct,
            "streak_days": lb.streak_days,
            "is_current_user": usr.id == current_user.id,
        }
        for idx, (lb, usr) in enumerate(rows, start=1)
    ]

    return {
        "week_start_date": wk_start.isoformat(),
        "entries": entries,
    }


@router.get("/gamification/achievements")
def get_achievements(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.scalar(select(StudentProfile).where(StudentProfile.user_id == current_user.id))
    unlocked = list(
        db.scalars(
            select(Achievement)
            .where(Achievement.user_id == current_user.id)
            .order_by(Achievement.unlocked_at.desc())
        )
    )
    unlocked_codes = {a.badge_code for a in unlocked}

    catalog = [
        ("first_step", "முதல் அடி", "First Step", "முதல் பயிற்சியை நிறைவு செய்தல்", 10),
        ("daily_goal_keeper", "தினசரி இலக்கு நாயகன்", "Daily Goal Keeper", "தினசரி கற்றல் இலக்கை அடைதல்", 20),
        ("streak_3", "3-நாள் தொடர்ச்சி", "3-Day Streak", "தொடர்ந்து 3 நாட்கள் பயிற்சி", 30),
        ("streak_7", "வார சாதனையாளர்", "7-Day Streak", "தொடர்ந்து 7 நாட்கள் பயிற்சி", 70),
    ]

    return {
        "total_points": profile.total_points if profile else 0,
        "current_streak": profile.current_streak if profile else 0,
        "longest_streak": profile.longest_streak if profile else 0,
        "unlocked": [
            {
                "badge_code": a.badge_code,
                "title_ta": a.title_ta,
                "title_en": a.title_en,
                "description_ta": a.description_ta,
                "points_awarded": a.points_awarded,
                "unlocked_at": a.unlocked_at,
            }
            for a in unlocked
        ],
        "catalog": [
            {
                "badge_code": code,
                "title_ta": ta,
                "title_en": en,
                "description_ta": desc,
                "points_awarded": pts,
                "is_unlocked": code in unlocked_codes,
            }
            for code, ta, en, desc, pts in catalog
        ],
    }
