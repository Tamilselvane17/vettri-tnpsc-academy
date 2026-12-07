import json
import time
from typing import Any, Optional

from pydantic import BaseModel
from sqlalchemy import select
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
    Embedding,
    QuestionPaper,
    Textbook,
    TextbookChapter,
)
from app.models.question import Question, QuestionOption
from app.services.embedding_service import cosine_similarity, generate_query_embedding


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
    limit: int = 8,
) -> list[tuple[DocumentChunk, Optional[Textbook], Optional[TextbookChapter], Optional[QuestionPaper]]]:
    stmt = (
        select(DocumentChunk, Embedding, Textbook, TextbookChapter, QuestionPaper)
        .outerjoin(Embedding, Embedding.chunk_id == DocumentChunk.id)
        .outerjoin(Textbook, Textbook.id == DocumentChunk.textbook_id)
        .outerjoin(TextbookChapter, TextbookChapter.id == DocumentChunk.chapter_id)
        .outerjoin(QuestionPaper, QuestionPaper.id == DocumentChunk.question_paper_id)
    )
    if textbook_id is not None:
        stmt = stmt.where(DocumentChunk.textbook_id == textbook_id)
    if chapter_id is not None:
        stmt = stmt.where(DocumentChunk.chapter_id == chapter_id)
    if question_paper_id is not None:
        stmt = stmt.where(DocumentChunk.question_paper_id == question_paper_id)

    rows = db.execute(stmt).all()
    if not rows:
        return []

    if topic_query and topic_query.strip():
        first_model = next((emb.model_name for _, emb, _, _, _ in rows if emb is not None), None)
        _, q_vec = generate_query_embedding(topic_query.strip(), target_model=first_model)
        q_lower = topic_query.strip().lower()
        scored = []
        for chunk, emb, book, chapter, paper in rows:
            sim = cosine_similarity(q_vec, emb.vector_json) if emb else 0.0
            bonus = 0.35 if q_lower in chunk.content_text.lower() else 0.0
            scored.append((sim + bonus, chunk, book, chapter, paper))
        scored.sort(key=lambda item: item[0], reverse=True)
        return [(c, b, ch, p) for _, c, b, ch, p in scored[:limit]]

    return [(c, b, ch, p) for c, _, b, ch, p in rows[:limit]]


def _call_gemini_for_questions(
    chunks: list[tuple[DocumentChunk, Optional[Textbook], Optional[TextbookChapter], Optional[QuestionPaper]]],
    category: QuestionCategory,
    difficulty: QuestionDifficulty,
    question_format: QuestionFormat,
    count: int,
) -> tuple[str, list[_GeneratedQuestionItem]]:
    settings = get_settings()
    if not settings.GEMINI_API_KEY or not settings.GEMINI_API_KEY.strip():
        raise RuntimeError(
            "GEMINI_API_KEY கட்டமைக்கப்படவில்லை. Render Environment Variables (அல்லது backend/.env கோப்பில்) GEMINI_API_KEY சேர்த்து மீண்டும் முயற்சிக்கவும்."
        )

    from google import genai
    from google.genai import types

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

    prompt = (
        "நீங்கள் ஒரு TNPSC தமிழ் தேர்வு நிபுணர். கீழே கொடுக்கப்பட்டுள்ள அங்கீகரிக்கப்பட்ட பாடப்பகுதிகளின் "
        "அடிப்படையில் மட்டுமே வினாக்களை உருவாக்கவும்.\n"
        "STRICT RULES:\n"
        "1. Use ONLY facts explicitly present in the provided chunks. Never invent citations, page numbers, or answers.\n"
        "2. Every question MUST cite the exact integer CHUNK_ID and PAGE from the chunk it came from.\n"
        "3. Write clear, simple, accurate Tamil in question_text_ta and explanation_ta.\n"
        "4. For mcq or match_following, provide exactly 4 options labeled A, B, C, D with one is_correct=true.\n"
        "5. For true_false, provide 2 options (A: சரி, B: தவறு). For fill_blank, provide 4 options or empty options with exact correct_answer.\n"
        f"Category: {category.value}\n"
        f"Difficulty: {difficulty.value}\n"
        f"Format: {question_format.value}\n"
        f"Count: {count}\n\n"
        "SOURCE EXCERPTS:\n" + "\n\n---\n\n".join(context_blocks)
    )

    client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
    candidate_models: list[str] = []
    for m in [settings.GEMINI_MODEL, "gemini-3.5-flash-lite", "gemini-2.5-flash-lite", "gemini-2.5-flash"]:
        if m and m not in candidate_models:
            candidate_models.append(m)

    last_exc: Exception | None = None
    response = None
    model_used = settings.GEMINI_MODEL
    for candidate in candidate_models:
        try:
            response = client.models.generate_content(
                model=candidate,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_schema=_GeneratedBatch,
                    temperature=0.2,
                ),
            )
            model_used = candidate
            break
        except Exception as exc:
            last_exc = exc
            if "NOT_FOUND" in str(exc) or "404" in str(exc):
                continue
            raise

    if response is None:
        raise RuntimeError(f"Gemini model call failed: {last_exc}")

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
        limit=10,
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

    try:
        model_used, generated_items = _call_gemini_for_questions(
            chunks=chunks,
            category=category,
            difficulty=difficulty,
            question_format=question_format,
            count=count,
        )
        log.model_name = model_used

        created_questions: list[Question] = []
        flagged_count = 0

        for item in generated_items[:count]:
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
