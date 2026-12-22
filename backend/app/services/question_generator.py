from __future__ import annotations

import json
import random
import time
from typing import Optional

from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.enums import (
    DocumentSourceType,
    QuestionCategory,
    QuestionDifficulty,
    QuestionFormat,
    VerificationStatus,
)
from app.models.library import (
    AIGenerationLog,
    DocumentChunk,
    QuestionPaper,
    Textbook,
    TextbookChapter,
)
from app.models.question import Question, QuestionOption
from app.services.embedding_service import retrieve_ranked_chunks
from app.services.gemini_client import generate_content_fast
from app.services.question_selector import is_similar_question, normalize_question_text


class _GeneratedOption(BaseModel):
    label: str
    text_ta: str
    is_correct: bool


class _GeneratedQuestionItem(BaseModel):
    question_text_ta: str
    options: list[_GeneratedOption] = []
    correct_answer: str
    explanation_ta: str
    source_chunk_id: int
    page_number: int


class _GeneratedBatch(BaseModel):
    questions: list[_GeneratedQuestionItem]


def _retrieve_relevant_chunks(
    db: Session,
    textbook_id: Optional[int],
    chapter_id: Optional[int],
    question_paper_id: Optional[int],
    topic_query: Optional[str],
    limit: int = 6,
) -> list[tuple[DocumentChunk, Optional[Textbook], Optional[TextbookChapter], Optional[QuestionPaper]]]:
    ranked = retrieve_ranked_chunks(
        db=db,
        query=topic_query,
        textbook_id=textbook_id,
        chapter_id=chapter_id,
        question_paper_id=question_paper_id,
        limit=max(limit * 4, 24),
    )
    if not ranked:
        return []

    chunk_ids = [c.id for _, c, _, _, _ in ranked]
    used_rows = db.execute(
        select(Question.source_chunk_id, func.count(Question.id))
        .where(Question.source_chunk_id.in_(chunk_ids))
        .group_by(Question.source_chunk_id)
    ).all()
    used_counts = {cid: cnt for cid, cnt in used_rows if cid is not None}

    # Prefer chunks that have fewer existing questions, randomizing within the same usage count
    ranked_with_usage = [(used_counts.get(c.id, 0), random.random(), c, b, ch, p) for _, c, b, ch, p in ranked]
    ranked_with_usage.sort(key=lambda item: (item[0], item[1]))
    return [(c, b, ch, p) for _, _, c, b, ch, p in ranked_with_usage[:limit]]


def _call_gemini_for_questions(
    chunks: list[tuple[DocumentChunk, Optional[Textbook], Optional[TextbookChapter], Optional[QuestionPaper]]],
    category: QuestionCategory,
    difficulty: QuestionDifficulty,
    question_format: QuestionFormat,
    count: int,
    avoid_questions: Optional[list[str]] = None,
) -> tuple[str, list[_GeneratedQuestionItem]]:
    context_blocks = []
    for chunk, book, chapter, paper in chunks:
        source_desc = (
            f"{book.title_ta} (Class {book.standard_class})"
            if book
            else (f"{paper.title_ta} ({paper.exam_name} {paper.exam_year})" if paper else "Document")
        )
        chapter_desc = f", Chapter {chapter.chapter_number}: {chapter.title_ta}" if chapter else ""
        context_blocks.append(
            f"[CHUNK_ID={chunk.id} | SOURCE={source_desc}{chapter_desc} | PAGE={chunk.page_number}]\n{chunk.content_text}"
        )

    avoid_block = ""
    if avoid_questions:
        avoid_lines = "\n".join(f"- {q[:180]}" for q in avoid_questions[:40])
        avoid_block = (
            "\nDO NOT REPEAT, REWORD, OR CREATE SIMILAR QUESTIONS TO THESE EXISTING QUESTIONS:\n"
            f"{avoid_lines}\n"
        )

    prompt = (
        "நீங்கள் ஒரு TNPSC தமிழ் தேர்வு நிபுணர். கீழே கொடுக்கப்பட்டுள்ள அங்கீகரிக்கப்பட்ட பாடப்பகுதிகளின் "
        "அடிப்படையில் மட்டுமே வினாக்களை உருவாக்கவும்.\n"
        "STRICT RULES:\n"
        "1. Use ONLY facts explicitly present in the provided chunks. Never invent citations, page numbers, or answers.\n"
        "2. Every question MUST cite the exact integer CHUNK_ID and PAGE from the chunk it came from.\n"
        "3. Write clear, simple, accurate Tamil in question_text_ta and explanation_ta.\n"
        "4. For mcq or match_following, provide exactly 4 options labeled A, B, C, D with one is_correct=true.\n"
        "5. For true_false, provide 2 options (A: சரி, B: தவறு). For fill_blank, provide 4 options or empty options with exact correct_answer.\n"
        "6. Make every generated question distinct from the others in this batch and from existing questions.\n"
        f"Category: {category.value}\n"
        f"Difficulty: {difficulty.value}\n"
        f"Format: {question_format.value}\n"
        f"Count: {count}\n"
        f"{avoid_block}\n"
        "SOURCE EXCERPTS:\n" + "\n\n---\n\n".join(context_blocks)
    )

    from google.genai import types

    model_used, response = generate_content_fast(
        contents=prompt,
        config=types.GenerateContentConfig(
            response_mime_type="application/json",
            response_schema=_GeneratedBatch,
            temperature=0.2,
        ),
    )

    raw = response.text or "{}"
    parsed = _GeneratedBatch.model_validate(json.loads(raw))
    return model_used, parsed.questions


def generate_grounded_questions(
    db: Session,
    admin_user_id: int,
    textbook_id: Optional[int],
    chapter_id: Optional[int],
    question_paper_id: Optional[int],
    topic_query: Optional[str],
    category: QuestionCategory,
    difficulty: QuestionDifficulty,
    question_format: QuestionFormat,
    count: int,
) -> tuple[AIGenerationLog, list[Question]]:
    start_ts = time.perf_counter()
    settings = get_settings()

    chunks = _retrieve_relevant_chunks(
        db=db,
        textbook_id=textbook_id,
        chapter_id=chapter_id,
        question_paper_id=question_paper_id,
        topic_query=topic_query,
        limit=6,
    )
    if not chunks:
        raise ValueError(
            "தேர்ந்தெடுக்கப்பட்ட பாடநூல் அல்லது வினாத்தாளில் செயலாக்கப்பட்ட உரைப்பகுதிகள் (chunks) இல்லை. முதலில் PDF-ஐ செயலாக்கவும்."
        )

    log = AIGenerationLog(
        requested_by=admin_user_id,
        textbook_id=textbook_id,
        chapter_id=chapter_id,
        question_paper_id=question_paper_id,
        category=category.value,
        difficulty=difficulty.value,
        question_format=question_format.value,
        requested_count=count,
        model_name=settings.GEMINI_MODEL,
        status="pending",
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    chunk_map = {chunk.id: (chunk, book, ch, paper) for chunk, book, ch, paper in chunks}
    existing_stmt = select(Question.question_text_ta)
    if textbook_id is not None:
        existing_stmt = existing_stmt.where(Question.textbook_id == textbook_id)
    elif question_paper_id is not None:
        existing_stmt = existing_stmt.where(Question.question_paper_id == question_paper_id)
    else:
        existing_stmt = existing_stmt.where(Question.category == category.value)
    existing_texts = list(db.scalars(existing_stmt.order_by(Question.id.desc()).limit(200)))
    existing_norms = [n for n in (normalize_question_text(t) for t in existing_texts) if n]

    try:
        model_used, generated_items = _call_gemini_for_questions(
            chunks=chunks,
            category=category,
            difficulty=difficulty,
            question_format=question_format,
            count=count,
            avoid_questions=existing_texts[:40],
        )
        log.model_name = model_used

        created_questions: list[Question] = []
        flagged_count = 0

        for item in generated_items:
            if len(created_questions) >= count:
                break
            if is_similar_question(item.question_text_ta, existing_norms):
                continue
            item_norm = normalize_question_text(item.question_text_ta)
            if item_norm:
                existing_norms.append(item_norm)
            matched = chunk_map.get(item.source_chunk_id)
            if not matched:
                # Unclear or unverifiable source citation -> force pending_review without fabricating source
                flagged_count += 1
                q = Question(
                    question_text_ta=item.question_text_ta.strip(),
                    category=category.value,
                    difficulty=difficulty.value,
                    question_format=question_format.value,
                    correct_answer=item.correct_answer.strip(),
                    explanation_ta=item.explanation_ta.strip(),
                    source_type=DocumentSourceType.TEXTBOOK.value if textbook_id else DocumentSourceType.QUESTION_PAPER.value,
                    textbook_id=textbook_id,
                    chapter_id=chapter_id,
                    question_paper_id=question_paper_id,
                    source_chunk_id=None,
                    page_number=None,
                    is_ai_generated=True,
                    verification_status=VerificationStatus.PENDING_REVIEW.value,
                    review_notes="மூல ஆவணப் பகுதி (chunk) உறுதிப்படுத்தப்படவில்லை; நிர்வாகி சரிபார்ப்பு தேவை.",
                    created_by=admin_user_id,
                )
            else:
                chunk, book, ch, paper = matched
                is_exact_page = chunk.page_number == item.page_number
                if not is_exact_page:
                    flagged_count += 1
                q = Question(
                    question_text_ta=item.question_text_ta.strip(),
                    category=category.value,
                    difficulty=difficulty.value,
                    question_format=question_format.value,
                    correct_answer=item.correct_answer.strip(),
                    explanation_ta=item.explanation_ta.strip(),
                    source_type=chunk.source_type,
                    textbook_id=chunk.textbook_id,
                    chapter_id=chunk.chapter_id,
                    question_paper_id=chunk.question_paper_id,
                    source_chunk_id=chunk.id,
                    standard_class=book.standard_class if book else None,
                    page_number=chunk.page_number,
                    exam_year=paper.exam_year if paper else None,
                    is_ai_generated=True,
                    # Always stage AI questions in pending_review so Admin approves/publishes
                    verification_status=VerificationStatus.PENDING_REVIEW.value,
                    review_notes=(
                        None
                        if is_exact_page
                        else f"பக்க எண் குறிப்பு மாற்றம்: AI={item.page_number}, ஆதாரம்={chunk.page_number}."
                    ),
                    created_by=admin_user_id,
                )

            db.add(q)
            db.flush()

            for idx, opt in enumerate(item.options, start=1):
                db.add(
                    QuestionOption(
                        question_id=q.id,
                        option_label=opt.label.strip()[:10],
                        option_text_ta=opt.text_ta.strip(),
                        is_correct=opt.is_correct,
                        display_order=idx,
                    )
                )
            created_questions.append(q)

        log.generated_count = len(created_questions)
        log.flagged_for_review_count = flagged_count
        log.status = "completed"
        log.duration_ms = int((time.perf_counter() - start_ts) * 1000)
        db.commit()
        for q in created_questions:
            db.refresh(q)
        return log, created_questions
    except Exception as exc:
        db.rollback()
        failed_log = db.get(AIGenerationLog, log.id)
        if failed_log:
            failed_log.status = "failed"
            failed_log.error_message = str(exc)[:1000]
            failed_log.duration_ms = int((time.perf_counter() - start_ts) * 1000)
            db.commit()
        raise
