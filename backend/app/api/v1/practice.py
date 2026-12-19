from datetime import datetime, timezone
import random
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.db.base import utc_now
from app.db.session import get_db
from app.models.assessment import PracticeSession, StudentAnswer
from app.models.enums import PracticeMode, QuestionCategory, QuestionDifficulty, VerificationStatus
from app.models.library import TextbookChapter
from app.models.question import Question
from app.models.user import User
from app.services.progress_service import add_wrong_answer_to_revision, record_learning_activity
from app.services.question_selector import select_balanced_questions

router = APIRouter(prefix="/practice", tags=["Daily Practice"])


class StartPracticeRequest(BaseModel):
    mode: PracticeMode = PracticeMode.DAILY_10
    chapter_id: Optional[int] = None
    standard_class: Optional[int] = Field(default=None, ge=6, le=10)
    category: Optional[QuestionCategory] = None
    difficulty: Optional[QuestionDifficulty] = None
    question_count: Optional[int] = Field(default=None, ge=1, le=50)


class PracticeAnswerItem(BaseModel):
    question_id: int
    selected_answer: Optional[str] = None
    time_spent_seconds: int = Field(default=10, ge=0, le=3600)


class SubmitPracticeRequest(BaseModel):
    answers: list[PracticeAnswerItem]
    time_taken_seconds: int = Field(default=60, ge=1, le=14400)


@router.post("/start")
def start_practice_session(
    payload: StartPracticeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    target_count = payload.question_count or (20 if payload.mode == PracticeMode.DAILY_20 else 10)

    stmt = (
        select(Question)
        .options(joinedload(Question.options))
        .where(Question.verification_status == VerificationStatus.PUBLISHED.value)
    )

    if payload.mode == PracticeMode.CHAPTER and payload.chapter_id:
        stmt = stmt.where(Question.chapter_id == payload.chapter_id)
    elif payload.mode == PracticeMode.PREVIOUS_YEAR:
        stmt = stmt.where(Question.category == QuestionCategory.PREVIOUS_YEAR.value)
    elif payload.mode == PracticeMode.WEAK_TOPIC:
        wrong_q_ids = list(
            db.scalars(
                select(StudentAnswer.question_id)
                .where(StudentAnswer.user_id == current_user.id, StudentAnswer.is_correct.is_(False))
                .limit(30)
            )
        )
        if wrong_q_ids:
            stmt = stmt.where(Question.id.in_(wrong_q_ids))

    if payload.standard_class is not None:
        stmt = stmt.where(Question.standard_class == payload.standard_class)
    if payload.category is not None:
        stmt = stmt.where(Question.category == payload.category.value)

    pool = list(db.scalars(stmt).unique())
    if not pool:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="இந்தப் பிரிவில் வெளியிடப்பட்ட வினாக்கள் இன்னும் இல்லை. நிர்வாகி வினாக்களை வெளியிட்டதும் முயற்சிக்கவும்.",
        )

    seen_rows = db.execute(
        select(StudentAnswer.question_id, func.count(StudentAnswer.id))
        .where(StudentAnswer.user_id == current_user.id)
        .group_by(StudentAnswer.question_id)
    ).all()
    seen_counts = {qid: cnt for qid, cnt in seen_rows}

    selected = select_balanced_questions(
        pool=pool,
        target_count=target_count,
        seen_counts=seen_counts,
        difficulty=payload.difficulty.value if payload.difficulty else None,
    )
    if not selected:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="தேர்ந்தெடுக்கப்பட்ட கடின நிலையில் வெளியிடப்பட்ட வினாக்கள் இல்லை.",
        )

    session = PracticeSession(
        user_id=current_user.id,
        mode=payload.mode.value,
        chapter_id=payload.chapter_id,
        total_questions=len(selected),
        started_at=utc_now(),
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    return {
        "session_id": session.id,
        "mode": session.mode,
        "total_questions": len(selected),
        "questions": [
            {
                "id": q.id,
                "question_text_ta": q.question_text_ta,
                "category": q.category,
                "difficulty": q.difficulty,
                "question_format": q.question_format,
                "standard_class": q.standard_class,
                "page_number": q.page_number,
                "options": [
                    {
                        "id": opt.id,
                        "option_label": opt.option_label,
                        "option_text_ta": opt.option_text_ta,
                        "display_order": opt.display_order,
                    }
                    for opt in q.options
                ],
            }
            for q in selected
        ],
    }


@router.post("/{session_id}/submit")
def submit_practice_session(
    session_id: int,
    payload: SubmitPracticeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = db.get(PracticeSession, session_id)
    if not session or session.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="பயிற்சி அமர்வு கிடைக்கவில்லை.")
    if session.completed_at is not None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="இந்தப் பயிற்சி ஏற்கனவே சமர்ப்பிக்கப்பட்டது.")

    correct_count = 0
    incorrect_count = 0
    review_items = []

    for item in payload.answers:
        q = db.scalar(select(Question).options(joinedload(Question.options)).where(Question.id == item.question_id))
        if not q:
            continue
        selected_val = (item.selected_answer or "").strip()
        is_correct = bool(selected_val) and selected_val.lower() == q.correct_answer.strip().lower()
        if is_correct:
            correct_count += 1
        else:
            incorrect_count += 1
            add_wrong_answer_to_revision(db, current_user.id, q.id, q.chapter_id)

        db.add(
            StudentAnswer(
                user_id=current_user.id,
                question_id=q.id,
                practice_session_id=session.id,
                selected_answer=selected_val or None,
                is_correct=is_correct,
                time_spent_seconds=item.time_spent_seconds,
                answered_at=datetime.now(timezone.utc),
            )
        )

        chapter_title = None
        if q.chapter_id:
            ch = db.get(TextbookChapter, q.chapter_id)
            chapter_title = ch.title_ta if ch else None

        sorted_opts = sorted(q.options, key=lambda o: o.display_order)
        opt_map = {o.option_label.strip().upper(): o.option_text_ta for o in sorted_opts}
        sel_key = selected_val.upper()
        cor_key = q.correct_answer.strip().upper()
        review_items.append(
            {
                "question_id": q.id,
                "question_text_ta": q.question_text_ta,
                "selected_answer": selected_val or None,
                "selected_answer_text": opt_map.get(sel_key) if sel_key else None,
                "correct_answer": q.correct_answer,
                "correct_answer_text": opt_map.get(cor_key),
                "is_correct": is_correct,
                "explanation_ta": q.explanation_ta,
                "standard_class": q.standard_class,
                "chapter_title_ta": chapter_title,
                "page_number": q.page_number,
                "options": [
                    {
                        "option_label": o.option_label,
                        "option_text_ta": o.option_text_ta,
                        "is_correct": o.is_correct,
                    }
                    for o in sorted_opts
                ],
            }
        )

    total = len(review_items) or session.total_questions
    accuracy = round((correct_count / total) * 100, 1) if total > 0 else 0.0
    # Consistency-first points: 5 points for completing + 2 per correct answer
    points_earned = 5 + (correct_count * 2)

    session.total_questions = total
    session.correct_count = correct_count
    session.incorrect_count = incorrect_count
    session.accuracy_pct = accuracy
    session.time_taken_seconds = payload.time_taken_seconds
    session.points_earned = points_earned
    session.completed_at = utc_now()

    study_minutes = max(1, round(payload.time_taken_seconds / 60))
    record_learning_activity(
        db=db,
        user_id=current_user.id,
        questions_attempted=total,
        correct_answers=correct_count,
        study_minutes=study_minutes,
        points_earned=points_earned,
    )
    db.commit()

    return {
        "session_id": session.id,
        "total_questions": total,
        "correct_answers": correct_count,
        "incorrect_answers": incorrect_count,
        "accuracy_pct": accuracy,
        "time_taken_seconds": payload.time_taken_seconds,
        "points_earned": points_earned,
        "review": review_items,
    }


@router.get("/history")
def list_practice_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    sessions = list(
        db.scalars(
            select(PracticeSession)
            .where(PracticeSession.user_id == current_user.id, PracticeSession.completed_at.is_not(None))
            .order_by(PracticeSession.completed_at.desc())
            .limit(20)
        )
    )
    return [
        {
            "id": s.id,
            "mode": s.mode,
            "total_questions": s.total_questions,
            "correct_count": s.correct_count,
            "incorrect_count": s.incorrect_count,
            "accuracy_pct": s.accuracy_pct,
            "time_taken_seconds": s.time_taken_seconds,
            "points_earned": s.points_earned,
            "completed_at": s.completed_at,
        }
        for s in sessions
    ]
