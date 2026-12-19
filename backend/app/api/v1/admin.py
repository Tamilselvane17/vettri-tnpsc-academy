from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_admin
from app.db.session import get_db
from app.models.assessment import MockTest, PracticeSession, TestAttempt
from app.models.enums import ReportStatus, UserRole, VerificationStatus
from app.models.library import QuestionPaper, Textbook, TextbookChapter
from app.models.question import Question, QuestionReport
from app.models.user import User

router = APIRouter(prefix="/admin", tags=["Admin Management"])


@router.get("/overview")
def get_admin_overview(
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    total_students = db.scalar(select(func.count(User.id)).where(User.role == UserRole.STUDENT.value)) or 0
    total_textbooks = db.scalar(select(func.count(Textbook.id))) or 0
    total_papers = db.scalar(select(func.count(QuestionPaper.id))) or 0
    total_chapters = db.scalar(select(func.count(TextbookChapter.id))) or 0
    total_questions = db.scalar(select(func.count(Question.id))) or 0
    published_questions = (
        db.scalar(
            select(func.count(Question.id)).where(
                Question.verification_status == VerificationStatus.PUBLISHED.value
            )
        )
        or 0
    )
    pending_review_questions = (
        db.scalar(
            select(func.count(Question.id)).where(
                Question.verification_status == VerificationStatus.PENDING_REVIEW.value
            )
        )
        or 0
    )
    total_mock_tests = db.scalar(select(func.count(MockTest.id))) or 0
    open_reports = (
        db.scalar(select(func.count(QuestionReport.id)).where(QuestionReport.status == ReportStatus.OPEN.value)) or 0
    )

    return {
        "total_students": int(total_students),
        "total_textbooks": int(total_textbooks),
        "total_papers": int(total_papers),
        "total_chapters": int(total_chapters),
        "total_questions": int(total_questions),
        "published_questions": int(published_questions),
        "pending_review_questions": int(pending_review_questions),
        "total_mock_tests": int(total_mock_tests),
        "open_reports": int(open_reports),
    }


@router.get("/students")
def list_students_with_stats(
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    students = list(
        db.scalars(
            select(User)
            .options(joinedload(User.student_profile))
            .where(User.role == UserRole.STUDENT.value)
            .order_by(User.created_at.desc())
        )
    )
    result = []
    for stu in students:
        practice_count = (
            db.scalar(select(func.count(PracticeSession.id)).where(PracticeSession.user_id == stu.id)) or 0
        )
        test_count = db.scalar(select(func.count(TestAttempt.id)).where(TestAttempt.user_id == stu.id)) or 0
        result.append(
            {
                "id": stu.id,
                "full_name": stu.full_name,
                "email": stu.email,
                "is_active": stu.is_active,
                "target_exam": stu.student_profile.target_exam if stu.student_profile else "-",
                "current_streak": stu.student_profile.current_streak if stu.student_profile else 0,
                "total_points": stu.student_profile.total_points if stu.student_profile else 0,
                "total_study_minutes": stu.student_profile.total_study_minutes if stu.student_profile else 0,
                "practice_sessions": int(practice_count),
                "mock_attempts": int(test_count),
            }
        )
    return result


@router.patch("/students/{user_id}/toggle-active")
def toggle_student_active(
    user_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    student = db.get(User, user_id)
    if not student or student.role != UserRole.STUDENT.value:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="மாணவர் கிடைக்கவில்லை.")
    student.is_active = not student.is_active
    if not student.is_active:
        student.token_version += 1
    db.commit()
    return {"id": student.id, "is_active": student.is_active}
