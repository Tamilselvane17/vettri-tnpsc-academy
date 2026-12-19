from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_admin, get_current_user
from app.core.config import get_settings
from app.db.base import utc_now
from app.db.session import get_db
from app.models.assessment import MockTest, MockTestQuestion, StudentAnswer, TestAttempt
from app.models.enums import MockTestCategory, QuestionDifficulty, TestAttemptStatus, UserRole, VerificationStatus
from app.models.library import TextbookChapter
from app.models.question import Question
from app.models.user import User
from app.services.progress_service import add_wrong_answer_to_revision, record_learning_activity
from app.services.question_selector import select_balanced_questions

router = APIRouter(prefix="/mock-tests", tags=["Mock Tests"])


class MockTestCreateRequest(BaseModel):
    title_ta: str = Field(..., min_length=3, max_length=255)
    title_en: Optional[str] = None
    description_ta: Optional[str] = None
    test_category: MockTestCategory = MockTestCategory.CUSTOM
    standard_class: Optional[int] = Field(default=None, ge=6, le=10)
    chapter_id: Optional[int] = None
    exam_year: Optional[int] = Field(default=None, ge=2000, le=2035)
    total_questions: int = Field(default=10, ge=1, le=200)
    duration_minutes: int = Field(default=15, ge=1, le=300)
    marks_per_question: float = Field(default=1.5, gt=0)
    negative_marks_per_wrong: float = Field(default=0.0, ge=0)
    difficulty: Optional[QuestionDifficulty] = None
    distribution_config: Optional[dict[str, Any]] = None
    question_ids: list[int] = []
    is_published: bool = True


class SaveAttemptStateRequest(BaseModel):
    answers: dict[str, str] = {}
    marked_for_review: list[int] = []
    elapsed_seconds: int = Field(default=0, ge=0)


class SubmitMockTestRequest(BaseModel):
    answers: dict[str, str] = {}
    marked_for_review: list[int] = []
    time_taken_seconds: int = Field(default=60, ge=0)
    auto_submitted: bool = False


@router.get("")
def list_mock_tests(
    test_category: Optional[str] = Query(default=None),
    difficulty: Optional[str] = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(MockTest).order_by(MockTest.id.desc())
    if current_user.role != UserRole.ADMIN.value:
        stmt = stmt.where(MockTest.is_published.is_(True))
    if test_category:
        stmt = stmt.where(MockTest.test_category == test_category)

    tests = list(db.scalars(stmt))
    if (
        get_settings().is_production
        and not test_category
        and sum(1 for t in tests if (t.distribution_config or {}).get("is_important")) < 4
    ):
        from app.db.important_pdfs_bank import ensure_important_pdf_mock_tests

        res = ensure_important_pdf_mock_tests(db)
        if res["created_mock_tests"] > 0:
            tests = list(db.scalars(stmt))
    test_ids = [t.id for t in tests]
    breakdown_map: dict[int, dict[str, int]] = {
        tid: {"easy": 0, "medium": 0, "hard": 0} for tid in test_ids
    }
    if test_ids:
        diff_rows = db.execute(
            select(MockTestQuestion.mock_test_id, Question.difficulty, func.count(MockTestQuestion.id))
            .join(Question, Question.id == MockTestQuestion.question_id)
            .where(MockTestQuestion.mock_test_id.in_(test_ids))
            .group_by(MockTestQuestion.mock_test_id, Question.difficulty)
        ).all()
        for tid, diff, cnt in diff_rows:
            if tid in breakdown_map and diff in breakdown_map[tid]:
                breakdown_map[tid][diff] = int(cnt)

    results = []
    for t in tests:
        bd = breakdown_map.get(t.id, {"easy": 0, "medium": 0, "hard": 0})
        if difficulty in ("easy", "medium", "hard") and bd.get(difficulty, 0) == 0:
            continue
        results.append(
            {
                "id": t.id,
                "title_ta": t.title_ta,
                "title_en": t.title_en,
                "description_ta": t.description_ta,
                "test_category": t.test_category,
                "standard_class": t.standard_class,
                "chapter_id": t.chapter_id,
                "exam_year": t.exam_year,
                "total_questions": t.total_questions,
                "max_marks": t.max_marks,
                "duration_minutes": t.duration_minutes,
                "marks_per_question": t.marks_per_question,
                "negative_marks_per_wrong": t.negative_marks_per_wrong,
                "distribution_config": t.distribution_config,
                "difficulty_breakdown": bd,
                "is_published": t.is_published,
                "created_at": t.created_at,
            }
        )
    important_pdf_order = {
        "/pdfs/10th-tamil-units-1-to-3-hard-100.pdf": 1,
        "/pdfs/10th-tamil-units-4-to-6-hard-100.pdf": 2,
        "/pdfs/10th-tamil-units-7-to-9-hard-100.pdf": 3,
        "/pdfs/10th-tamil-full-group4-hard-100.pdf": 4,
    }
    results.sort(
        key=lambda item: (
            0 if (item.get("distribution_config") or {}).get("is_important") else 1,
            important_pdf_order.get((item.get("distribution_config") or {}).get("pdf_url") or "", 99),
        )
    )
    return results


@router.post("", status_code=status.HTTP_201_CREATED)
def create_mock_test(
    payload: MockTestCreateRequest,
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    if payload.question_ids:
        selected_questions = list(
            db.scalars(select(Question).where(Question.id.in_(payload.question_ids)))
        )
    else:
        usage_rows = db.execute(
            select(MockTestQuestion.question_id, func.count(MockTestQuestion.id))
            .group_by(MockTestQuestion.question_id)
        ).all()
        usage_counts = {qid: int(cnt) for qid, cnt in usage_rows}
        stmt = select(Question).where(Question.verification_status == VerificationStatus.PUBLISHED.value)
        if payload.standard_class is not None:
            stmt = stmt.where(Question.standard_class == payload.standard_class)
        if payload.chapter_id is not None:
            stmt = stmt.where(Question.chapter_id == payload.chapter_id)
        if payload.exam_year is not None:
            stmt = stmt.where(Question.exam_year == payload.exam_year)
        pool = list(db.scalars(stmt.limit(max(payload.total_questions * 5, 250))))
        selected_questions = select_balanced_questions(
            pool=pool,
            target_count=payload.total_questions,
            seen_counts=usage_counts,
            difficulty=payload.difficulty.value if payload.difficulty else None,
        )

    if not selected_questions:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="மாதிரித் தேர்வு உருவாக்க வெளியிடப்பட்ட வினாக்கள் தேவை.",
        )

    actual_count = len(selected_questions)
    max_marks = round(actual_count * payload.marks_per_question, 2)

    test = MockTest(
        title_ta=payload.title_ta.strip(),
        title_en=payload.title_en.strip() if payload.title_en else None,
        description_ta=payload.description_ta,
        test_category=payload.test_category.value,
        standard_class=payload.standard_class,
        chapter_id=payload.chapter_id,
        exam_year=payload.exam_year,
        total_questions=actual_count,
        max_marks=max_marks,
        duration_minutes=payload.duration_minutes,
        marks_per_question=payload.marks_per_question,
        negative_marks_per_wrong=payload.negative_marks_per_wrong,
        distribution_config=payload.distribution_config,
        is_published=payload.is_published,
        created_by=admin_user.id,
    )
    db.add(test)
    db.flush()

    for idx, q in enumerate(selected_questions, start=1):
        db.add(
            MockTestQuestion(
                mock_test_id=test.id,
                question_id=q.id,
                question_order=idx,
            )
        )
    db.commit()
    db.refresh(test)
    return {"id": test.id, "title_ta": test.title_ta, "total_questions": test.total_questions, "max_marks": test.max_marks}


@router.get("/attempts")
def list_my_attempts(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(TestAttempt, MockTest.title_ta)
        .join(MockTest, MockTest.id == TestAttempt.mock_test_id)
        .where(TestAttempt.user_id == current_user.id)
        .order_by(TestAttempt.started_at.desc())
        .limit(30)
    ).all()
    return [
        {
            "attempt_id": att.id,
            "mock_test_id": att.mock_test_id,
            "mock_test_title_ta": title_ta,
            "status": att.status,
            "score": att.score,
            "max_score": att.max_score,
            "accuracy_pct": att.accuracy_pct,
            "time_taken_seconds": att.time_taken_seconds,
            "started_at": att.started_at,
            "submitted_at": att.submitted_at,
        }
        for att, title_ta in rows
    ]


@router.patch("/{test_id}/toggle-publish")
def toggle_mock_test_publish(
    test_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    test = db.get(MockTest, test_id)
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="மாதிரித் தேர்வு கிடைக்கவில்லை.")
    test.is_published = not test.is_published
    db.commit()
    db.refresh(test)
    return {"id": test.id, "is_published": test.is_published}


@router.delete("/{test_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_mock_test(
    test_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    test = db.get(MockTest, test_id)
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="மாதிரித் தேர்வு கிடைக்கவில்லை.")
    db.delete(test)
    db.commit()


@router.post("/{test_id}/start")
def start_or_resume_mock_test(
    test_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    test = db.get(MockTest, test_id)
    if not test or (not test.is_published and current_user.role != UserRole.ADMIN.value):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="மாதிரித் தேர்வு கிடைக்கவில்லை.")

    existing_attempt = db.scalar(
        select(TestAttempt).where(
            TestAttempt.user_id == current_user.id,
            TestAttempt.mock_test_id == test_id,
            TestAttempt.status == TestAttemptStatus.IN_PROGRESS.value,
        )
    )

    now = utc_now()
    if existing_attempt:
        expires_at = existing_attempt.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at > now:
            attempt = existing_attempt
        else:
            attempt = _finalize_attempt(
                db=db,
                attempt=existing_attempt,
                test=test,
                answers_map=(existing_attempt.saved_state_json or {}).get("answers", {}),
                marked_ids=(existing_attempt.saved_state_json or {}).get("marked_for_review", []),
                time_taken_seconds=test.duration_minutes * 60,
                auto_submitted=True,
            )
            return {"expired_auto_submitted": True, "attempt_id": attempt.id}
    else:
        attempt = TestAttempt(
            user_id=current_user.id,
            mock_test_id=test_id,
            status=TestAttemptStatus.IN_PROGRESS.value,
            started_at=now,
            expires_at=now + timedelta(minutes=test.duration_minutes),
            max_score=test.max_marks,
            saved_state_json={"answers": {}, "marked_for_review": [], "elapsed_seconds": 0},
        )
        db.add(attempt)
        db.commit()
        db.refresh(attempt)

    links = list(
        db.scalars(
            select(MockTestQuestion)
            .where(MockTestQuestion.mock_test_id == test_id)
            .order_by(MockTestQuestion.question_order)
        )
    )
    q_ids = [link.question_id for link in links]
    q_map = {
        q.id: q
        for q in db.scalars(select(Question).options(joinedload(Question.options)).where(Question.id.in_(q_ids))).unique()
    }

    expires_at = attempt.expires_at
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    remaining_seconds = max(0, int((expires_at - now).total_seconds()))

    sound_enabled = float(test.max_marks) < 16.0
    dist_cfg = test.distribution_config or {}

    return {
        "attempt_id": attempt.id,
        "mock_test": {
            "id": test.id,
            "title_ta": test.title_ta,
            "duration_minutes": test.duration_minutes,
            "total_questions": test.total_questions,
            "max_marks": test.max_marks,
            "marks_per_question": test.marks_per_question,
            "negative_marks_per_wrong": test.negative_marks_per_wrong,
            "sound_feedback_enabled": sound_enabled,
            "is_important": bool(dist_cfg.get("is_important")),
            "pdf_url": dist_cfg.get("pdf_url"),
            "badge_ta": dist_cfg.get("badge_ta"),
            "badge_en": dist_cfg.get("badge_en"),
        },
        "remaining_seconds": remaining_seconds,
        "saved_state": attempt.saved_state_json or {"answers": {}, "marked_for_review": []},
        "questions": [
            {
                "id": q_map[link.question_id].id,
                "order": link.question_order,
                "question_text_ta": q_map[link.question_id].question_text_ta,
                "difficulty": q_map[link.question_id].difficulty,
                "question_format": q_map[link.question_id].question_format,
                **({"correct_answer": q_map[link.question_id].correct_answer} if sound_enabled else {}),
                "options": [
                    {
                        "id": opt.id,
                        "option_label": opt.option_label,
                        "option_text_ta": opt.option_text_ta,
                        "display_order": opt.display_order,
                    }
                    for opt in q_map[link.question_id].options
                ],
            }
            for link in links
            if link.question_id in q_map
        ],
    }


@router.patch("/attempts/{attempt_id}/save")
def save_attempt_progress(
    attempt_id: int,
    payload: SaveAttemptStateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = db.get(TestAttempt, attempt_id)
    if not attempt or attempt.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="தேர்வு முயற்சி கிடைக்கவில்லை.")
    if attempt.status != TestAttemptStatus.IN_PROGRESS.value:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="தேர்வு ஏற்கனவே சமர்ப்பிக்கப்பட்டது.")

    attempt.saved_state_json = {
        "answers": payload.answers,
        "marked_for_review": payload.marked_for_review,
        "elapsed_seconds": payload.elapsed_seconds,
    }
    db.commit()
    return {"saved": True}


def _finalize_attempt(
    db: Session,
    attempt: TestAttempt,
    test: MockTest,
    answers_map: dict[str, str],
    marked_ids: list[int],
    time_taken_seconds: int,
    auto_submitted: bool,
) -> TestAttempt:
    links = list(
        db.scalars(
            select(MockTestQuestion)
            .where(MockTestQuestion.mock_test_id == test.id)
            .order_by(MockTestQuestion.question_order)
        )
    )
    q_ids = [link.question_id for link in links]
    questions = {
        q.id: q
        for q in db.scalars(select(Question).where(Question.id.in_(q_ids)))
    }

    correct = 0
    incorrect = 0
    unanswered = 0
    marked_set = set(marked_ids)

    for link in links:
        q = questions.get(link.question_id)
        if not q:
            continue
        selected = (answers_map.get(str(q.id)) or "").strip()
        if not selected:
            unanswered += 1
            is_correct = False
        elif selected.lower() == q.correct_answer.strip().lower():
            correct += 1
            is_correct = True
        else:
            incorrect += 1
            is_correct = False
            add_wrong_answer_to_revision(db, attempt.user_id, q.id, q.chapter_id)

        db.add(
            StudentAnswer(
                user_id=attempt.user_id,
                question_id=q.id,
                test_attempt_id=attempt.id,
                selected_answer=selected or None,
                is_correct=is_correct,
                is_marked_for_review=q.id in marked_set,
                answered_at=datetime.now(timezone.utc),
            )
        )

    score = round(
        (correct * test.marks_per_question) - (incorrect * test.negative_marks_per_wrong),
        2,
    )
    attempted = correct + incorrect
    total_q = len(links)
    accuracy = round((correct / total_q) * 100, 1) if total_q > 0 else 0.0

    attempt.status = (
        TestAttemptStatus.AUTO_SUBMITTED.value if auto_submitted else TestAttemptStatus.SUBMITTED.value
    )
    attempt.submitted_at = utc_now()
    attempt.time_taken_seconds = time_taken_seconds
    attempt.total_attempted = attempted
    attempt.correct_count = correct
    attempt.incorrect_count = incorrect
    attempt.unanswered_count = unanswered
    attempt.score = score
    attempt.max_score = test.max_marks
    attempt.accuracy_pct = accuracy

    points_earned = 15 + (correct * 3)
    record_learning_activity(
        db=db,
        user_id=attempt.user_id,
        questions_attempted=attempted,
        correct_answers=correct,
        study_minutes=max(1, round(time_taken_seconds / 60)),
        mock_tests_completed=1,
        points_earned=points_earned,
    )
    db.commit()
    db.refresh(attempt)
    return attempt


@router.post("/attempts/{attempt_id}/submit")
def submit_mock_test_attempt(
    attempt_id: int,
    payload: SubmitMockTestRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = db.get(TestAttempt, attempt_id)
    if not attempt or attempt.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="தேர்வு முயற்சி கிடைக்கவில்லை.")
    if attempt.status != TestAttemptStatus.IN_PROGRESS.value:
        return {"attempt_id": attempt.id, "already_submitted": True}

    test = db.get(MockTest, attempt.mock_test_id)
    _finalize_attempt(
        db=db,
        attempt=attempt,
        test=test,
        answers_map=payload.answers,
        marked_ids=payload.marked_for_review,
        time_taken_seconds=payload.time_taken_seconds,
        auto_submitted=payload.auto_submitted,
    )
    return {"attempt_id": attempt.id, "status": attempt.status}


@router.get("/attempts/{attempt_id}/result")
def get_mock_test_result(
    attempt_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    attempt = db.get(TestAttempt, attempt_id)
    if not attempt or (attempt.user_id != current_user.id and current_user.role != UserRole.ADMIN.value):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="தேர்வு முடிவு கிடைக்கவில்லை.")

    test = db.get(MockTest, attempt.mock_test_id)
    answers = list(
        db.scalars(select(StudentAnswer).where(StudentAnswer.test_attempt_id == attempt.id))
    )

    review = []
    for ans in answers:
        q = db.scalar(select(Question).options(joinedload(Question.options)).where(Question.id == ans.question_id))
        if not q:
            continue
        ch_title = None
        if q.chapter_id:
            ch = db.get(TextbookChapter, q.chapter_id)
            ch_title = ch.title_ta if ch else None
        sorted_opts = sorted(q.options, key=lambda o: o.display_order)
        opt_map = {o.option_label.strip().upper(): o.option_text_ta for o in sorted_opts}
        sel_key = (ans.selected_answer or "").strip().upper()
        cor_key = q.correct_answer.strip().upper()
        review.append(
            {
                "question_id": q.id,
                "question_text_ta": q.question_text_ta,
                "selected_answer": ans.selected_answer,
                "selected_answer_text": opt_map.get(sel_key) if sel_key else None,
                "correct_answer": q.correct_answer,
                "correct_answer_text": opt_map.get(cor_key),
                "is_correct": ans.is_correct,
                "explanation_ta": q.explanation_ta,
                "standard_class": q.standard_class,
                "chapter_title_ta": ch_title,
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

    return {
        "attempt_id": attempt.id,
        "mock_test_title_ta": test.title_ta if test else "",
        "status": attempt.status,
        "score": attempt.score,
        "max_score": attempt.max_score,
        "accuracy_pct": attempt.accuracy_pct,
        "total_attempted": attempt.total_attempted,
        "correct_count": attempt.correct_count,
        "incorrect_count": attempt.incorrect_count,
        "unanswered_count": attempt.unanswered_count,
        "time_taken_seconds": attempt.time_taken_seconds,
        "submitted_at": attempt.submitted_at,
        "review": review,
    }
