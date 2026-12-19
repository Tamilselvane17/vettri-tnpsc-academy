from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_admin, get_current_user
from app.db.session import get_db
from app.models.assessment import MockTestQuestion, StudentAnswer
from app.models.enums import UserRole, VerificationStatus
from app.models.library import AIGenerationLog, QuestionPaper, Textbook, TextbookChapter
from app.models.question import Question, QuestionOption, QuestionReport
from app.models.user import User
from app.services.question_selector import is_similar_question, normalize_question_text
from app.schemas.questions import (
    AIGenerationLogOut,
    BulkQuestionReviewRequest,
    GenerateQuestionsRequest,
    QuestionCreate,
    QuestionOut,
    QuestionReportCreate,
    QuestionReportOut,
    QuestionReviewAction,
    QuestionUpdate,
    ResolveReportRequest,
)
from app.services.question_generator import generate_grounded_questions

router = APIRouter(prefix="/questions", tags=["Questions & AI Engine"])


def _enrich_question_out(db: Session, q: Question) -> QuestionOut:
    out = QuestionOut.model_validate(q)
    if q.textbook_id:
        book = db.get(Textbook, q.textbook_id)
        out.source_title_ta = book.title_ta if book else None
    elif q.question_paper_id:
        paper = db.get(QuestionPaper, q.question_paper_id)
        out.source_title_ta = paper.title_ta if paper else None
    if q.chapter_id:
        chapter = db.get(TextbookChapter, q.chapter_id)
        out.chapter_title_ta = chapter.title_ta if chapter else None
    return out


@router.get("", response_model=list[QuestionOut])
def list_questions(
    category: Optional[str] = Query(default=None),
    difficulty: Optional[str] = Query(default=None),
    verification_status: Optional[str] = Query(default=None),
    standard_class: Optional[int] = Query(default=None, ge=6, le=10),
    chapter_id: Optional[int] = Query(default=None),
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Question)
        .options(joinedload(Question.options))
        .order_by(Question.id.desc())
        .limit(limit)
    )
    if current_user.role != UserRole.ADMIN.value:
        stmt = stmt.where(Question.verification_status == VerificationStatus.PUBLISHED.value)
    elif verification_status:
        stmt = stmt.where(Question.verification_status == verification_status)

    if category:
        stmt = stmt.where(Question.category == category)
    if difficulty:
        stmt = stmt.where(Question.difficulty == difficulty)
    if standard_class is not None:
        stmt = stmt.where(Question.standard_class == standard_class)
    if chapter_id is not None:
        stmt = stmt.where(Question.chapter_id == chapter_id)

    questions = list(db.scalars(stmt).unique())
    return [_enrich_question_out(db, q) for q in questions]


@router.post("", response_model=QuestionOut, status_code=status.HTTP_201_CREATED)
def create_question_manual(
    payload: QuestionCreate,
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    verification = (
        VerificationStatus.PUBLISHED.value
        if payload.publish_immediately
        else VerificationStatus.PENDING_REVIEW.value
    )
    q = Question(
        question_text_ta=payload.question_text_ta.strip(),
        question_text_en=payload.question_text_en.strip() if payload.question_text_en else None,
        category=payload.category.value,
        difficulty=payload.difficulty.value,
        question_format=payload.question_format.value,
        correct_answer=payload.correct_answer.strip(),
        explanation_ta=payload.explanation_ta.strip(),
        source_type=payload.source_type.value,
        textbook_id=payload.textbook_id,
        chapter_id=payload.chapter_id,
        question_paper_id=payload.question_paper_id,
        source_chunk_id=payload.source_chunk_id,
        standard_class=payload.standard_class,
        page_number=payload.page_number,
        exam_year=payload.exam_year,
        is_ai_generated=False,
        verification_status=verification,
        created_by=admin_user.id,
        reviewed_by=admin_user.id if payload.publish_immediately else None,
    )
    db.add(q)
    db.flush()

    for idx, opt in enumerate(payload.options, start=1):
        db.add(
            QuestionOption(
                question_id=q.id,
                option_label=opt.option_label.strip(),
                option_text_ta=opt.option_text_ta.strip(),
                option_text_en=opt.option_text_en.strip() if opt.option_text_en else None,
                is_correct=opt.is_correct,
                display_order=opt.display_order or idx,
            )
        )
    db.commit()
    q = db.scalar(select(Question).options(joinedload(Question.options)).where(Question.id == q.id))
    return _enrich_question_out(db, q)


@router.post("/generate")
def generate_ai_questions(
    payload: GenerateQuestionsRequest,
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    try:
        log, created = generate_grounded_questions(
            db=db,
            admin_user_id=admin_user.id,
            textbook_id=payload.textbook_id,
            chapter_id=payload.chapter_id,
            question_paper_id=payload.question_paper_id,
            topic_query=payload.topic_query,
            category=payload.category,
            difficulty=payload.difficulty,
            question_format=payload.question_format,
            count=payload.count,
        )
    except (ValueError, RuntimeError) as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"AI சேவைப் பிழை: {str(exc)[:300]}",
        )

    ids = [q.id for q in created]
    loaded = list(
        db.scalars(select(Question).options(joinedload(Question.options)).where(Question.id.in_(ids))).unique()
    )
    return {
        "log": AIGenerationLogOut.model_validate(log),
        "questions": [_enrich_question_out(db, q) for q in loaded],
    }


@router.get("/generation-logs", response_model=list[AIGenerationLogOut])
def list_generation_logs(
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    logs = list(db.scalars(select(AIGenerationLog).order_by(AIGenerationLog.id.desc()).limit(25)))
    return [AIGenerationLogOut.model_validate(item) for item in logs]


@router.patch("/{question_id}", response_model=QuestionOut)
def update_question(
    question_id: int,
    payload: QuestionUpdate,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    q = db.scalar(select(Question).options(joinedload(Question.options)).where(Question.id == question_id))
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினா கிடைக்கவில்லை.")

    if payload.question_text_ta is not None:
        q.question_text_ta = payload.question_text_ta.strip()
    if payload.question_text_en is not None:
        q.question_text_en = payload.question_text_en.strip()
    if payload.category is not None:
        q.category = payload.category.value
    if payload.difficulty is not None:
        q.difficulty = payload.difficulty.value
    if payload.question_format is not None:
        q.question_format = payload.question_format.value
    if payload.correct_answer is not None:
        q.correct_answer = payload.correct_answer.strip()
    if payload.explanation_ta is not None:
        q.explanation_ta = payload.explanation_ta.strip()
    if payload.standard_class is not None:
        q.standard_class = payload.standard_class
    if payload.chapter_id is not None:
        q.chapter_id = payload.chapter_id
    if payload.page_number is not None:
        q.page_number = payload.page_number
    if payload.review_notes is not None:
        q.review_notes = payload.review_notes

    if payload.options is not None:
        q.options.clear()
        db.flush()
        for idx, opt in enumerate(payload.options, start=1):
            q.options.append(
                QuestionOption(
                    option_label=opt.option_label.strip(),
                    option_text_ta=opt.option_text_ta.strip(),
                    option_text_en=opt.option_text_en.strip() if opt.option_text_en else None,
                    is_correct=opt.is_correct,
                    display_order=opt.display_order or idx,
                )
            )

    db.commit()
    q = db.scalar(select(Question).options(joinedload(Question.options)).where(Question.id == question_id))
    return _enrich_question_out(db, q)


@router.post("/bulk-review")
def bulk_review_questions(
    payload: BulkQuestionReviewRequest,
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    questions = list(db.scalars(select(Question).where(Question.id.in_(payload.question_ids))))
    for q in questions:
        q.verification_status = payload.status.value
        if payload.review_notes is not None:
            q.review_notes = payload.review_notes
        q.reviewed_by = admin_user.id
    db.commit()
    return {"updated_count": len(questions), "status": payload.status.value}


@router.post("/deduplicate")
def deduplicate_existing_questions(
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    """Detect and remove/archive repeated or near-duplicate questions in the bank."""
    all_questions = list(
        db.scalars(
            select(Question).where(Question.verification_status != VerificationStatus.REJECTED.value)
        )
    )
    ans_refs = {
        qid
        for qid in db.scalars(select(StudentAnswer.question_id).distinct())
        if qid is not None
    }
    mt_refs = {
        qid
        for qid in db.scalars(select(MockTestQuestion.question_id).distinct())
        if qid is not None
    }
    referenced_ids = ans_refs | mt_refs

    # Keep published and referenced questions first
    all_questions.sort(
        key=lambda q: (
            0 if q.verification_status == VerificationStatus.PUBLISHED.value else 1,
            0 if q.id in referenced_ids else 1,
            q.id,
        )
    )

    kept_norms: list[str] = []
    deleted_count = 0
    archived_count = 0

    for q in all_questions:
        if is_similar_question(q.question_text_ta, kept_norms):
            if q.id in referenced_ids:
                q.verification_status = VerificationStatus.REJECTED.value
                q.review_notes = "நகல் வினா (Duplicate) என்பதால் நிறுத்தப்பட்டது."
                archived_count += 1
            else:
                db.delete(q)
                deleted_count += 1
            continue
        norm = normalize_question_text(q.question_text_ta)
        if norm:
            kept_norms.append(norm)

    db.commit()
    return {
        "kept_count": len(kept_norms),
        "deleted_count": deleted_count,
        "archived_count": archived_count,
    }


@router.post("/{question_id}/review", response_model=QuestionOut)
def review_question(
    question_id: int,
    payload: QuestionReviewAction,
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    q = db.scalar(select(Question).options(joinedload(Question.options)).where(Question.id == question_id))
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினா கிடைக்கவில்லை.")

    q.verification_status = payload.status.value
    if payload.review_notes is not None:
        q.review_notes = payload.review_notes
    q.reviewed_by = admin_user.id
    db.commit()
    db.refresh(q)
    return _enrich_question_out(db, q)


@router.delete("/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question(
    question_id: int,
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    q = db.get(Question, question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினா கிடைக்கவில்லை.")
    db.delete(q)
    db.commit()


@router.post("/{question_id}/report", response_model=QuestionReportOut, status_code=status.HTTP_201_CREATED)
def report_question_error(
    question_id: int,
    payload: QuestionReportCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.get(Question, question_id)
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="வினா கிடைக்கவில்லை.")

    report = QuestionReport(
        question_id=question_id,
        reported_by=current_user.id,
        reason_ta=payload.reason_ta.strip(),
    )
    q.reported_error_count += 1
    db.add(report)
    db.commit()
    db.refresh(report)
    return QuestionReportOut.model_validate(report)


@router.get("/reports/list", response_model=list[QuestionReportOut])
def list_question_reports(
    status_filter: Optional[str] = Query(default=None),
    _admin: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    stmt = select(QuestionReport).order_by(QuestionReport.id.desc())
    if status_filter:
        stmt = stmt.where(QuestionReport.status == status_filter)
    reports = list(db.scalars(stmt))
    return [QuestionReportOut.model_validate(r) for r in reports]


@router.post("/reports/{report_id}/resolve", response_model=QuestionReportOut)
def resolve_question_report(
    report_id: int,
    payload: ResolveReportRequest,
    admin_user: User = Depends(get_current_admin),
    db: Session = Depends(get_db),
):
    report = db.get(QuestionReport, report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="புகார் கிடைக்கவில்லை.")
    report.status = payload.status
    report.admin_resolution_note = payload.admin_resolution_note
    report.resolved_by = admin_user.id
    db.commit()
    db.refresh(report)
    return QuestionReportOut.model_validate(report)
