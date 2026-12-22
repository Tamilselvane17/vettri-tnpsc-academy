from functools import lru_cache
import hashlib
import math
import re
from typing import Optional, Sequence

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.library import DocumentChunk, Embedding, QuestionPaper, Textbook, TextbookChapter
from app.services.gemini_client import get_genai_client

LOCAL_FALLBACK_MODEL = "local-trigram-hash-256"
LOCAL_FALLBACK_DIM = 256


def _local_hash_embedding(text: str, dimensions: int = LOCAL_FALLBACK_DIM) -> list[float]:
    """Deterministic lightweight Tamil+English trigram embedding fallback when Gemini API key is absent."""
    import numpy as np

    vec = np.zeros(dimensions, dtype=np.float32)
    normalized = re.sub(r"\s+", " ", text.strip().lower())
    if not normalized:
        return vec.tolist()

    padded = f"  {normalized}  "
    for i in range(len(padded) - 2):
        trigram = padded[i : i + 3]
        digest = hashlib.blake2b(trigram.encode("utf-8"), digest_size=8).digest()
        bucket = int.from_bytes(digest[:4], "little") % dimensions
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[bucket] += sign

    for word in normalized.split(" "):
        if len(word) >= 2:
            digest = hashlib.blake2b(word.encode("utf-8"), digest_size=8).digest()
            bucket = int.from_bytes(digest[:4], "little") % dimensions
            vec[bucket] += 2.0

    norm = float(np.linalg.norm(vec))
    if norm > 0:
        vec /= norm
    return vec.tolist()


def generate_embeddings_for_texts(texts: Sequence[str]) -> tuple[str, list[list[float]]]:
    """Generate embeddings using Google Gemini when configured, else deterministic local vectors."""
    settings = get_settings()
    api_key = (settings.GEMINI_API_KEY or "").strip()
    if api_key:
        try:
            client = get_genai_client(api_key)
            vectors: list[list[float]] = []
            batch_size = 100
            for start in range(0, len(texts), batch_size):
                batch = list(texts[start : start + batch_size])
                response = client.models.embed_content(
                    model=settings.GEMINI_EMBEDDING_MODEL,
                    contents=batch,
                )
                for emb in response.embeddings:
                    vectors.append(list(emb.values))
            if len(vectors) == len(texts):
                return settings.GEMINI_EMBEDDING_MODEL, vectors
        except Exception:
            # Fall back gracefully so document ingestion never silently loses searchability
            pass

    return LOCAL_FALLBACK_MODEL, [_local_hash_embedding(t) for t in texts]


@lru_cache(maxsize=256)
def _cached_query_embedding(normalized_query: str, target_model: Optional[str]) -> tuple[str, tuple[float, ...]]:
    if target_model == LOCAL_FALLBACK_MODEL:
        return LOCAL_FALLBACK_MODEL, tuple(_local_hash_embedding(normalized_query))
    model_name, vectors = generate_embeddings_for_texts([normalized_query])
    return model_name, tuple(vectors[0])


def generate_query_embedding(query: str, target_model: str | None = None) -> tuple[str, list[float]]:
    normalized = re.sub(r"\s+", " ", query.strip())
    model_name, vec = _cached_query_embedding(normalized, target_model)
    return model_name, list(vec)


def cosine_similarity(a: Sequence[float], b: Sequence[float]) -> float:
    if len(a) != len(b) or not a:
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0.0 or norm_b == 0.0:
        return 0.0
    return dot / (norm_a * norm_b)


def store_chunk_embeddings(db: Session, chunks: list[DocumentChunk]) -> str:
    if not chunks:
        return LOCAL_FALLBACK_MODEL
    texts = [chunk.content_text for chunk in chunks]
    model_name, vectors = generate_embeddings_for_texts(texts)

    for chunk, vector in zip(chunks, vectors):
        existing = db.scalar(select(Embedding).where(Embedding.chunk_id == chunk.id))
        if existing:
            existing.model_name = model_name
            existing.dimensions = len(vector)
            existing.vector_json = vector
        else:
            db.add(
                Embedding(
                    chunk_id=chunk.id,
                    model_name=model_name,
                    dimensions=len(vector),
                    vector_json=vector,
                )
            )
    db.flush()
    return model_name


def _query_tokens(query: str) -> list[str]:
    cleaned = re.sub(r"\s+", " ", query.strip())
    tokens = [tok for tok in cleaned.split(" ") if len(tok) >= 2]
    if cleaned and cleaned not in tokens:
        tokens.insert(0, cleaned)
    return tokens[:6]


def retrieve_ranked_chunks(
    db: Session,
    query: Optional[str] = None,
    textbook_id: Optional[int] = None,
    chapter_id: Optional[int] = None,
    question_paper_id: Optional[int] = None,
    standard_class: Optional[int] = None,
    exam_year: Optional[int] = None,
    only_authorized: bool = False,
    limit: int = 10,
    min_score: float = 0.0,
    use_remote_embeddings: bool = True,
) -> list[tuple[float, DocumentChunk, Optional[Textbook], Optional[TextbookChapter], Optional[QuestionPaper]]]:
    """Retrieve relevant chunks using SQL keyword/FTS pre-filtering before similarity ranking."""
    if use_remote_embeddings:
        base_stmt = (
            select(DocumentChunk, Embedding, Textbook, TextbookChapter, QuestionPaper)
            .outerjoin(Embedding, Embedding.chunk_id == DocumentChunk.id)
            .outerjoin(Textbook, Textbook.id == DocumentChunk.textbook_id)
            .outerjoin(TextbookChapter, TextbookChapter.id == DocumentChunk.chapter_id)
            .outerjoin(QuestionPaper, QuestionPaper.id == DocumentChunk.question_paper_id)
        )
    else:
        base_stmt = (
            select(DocumentChunk, Textbook, TextbookChapter, QuestionPaper)
            .outerjoin(Textbook, Textbook.id == DocumentChunk.textbook_id)
            .outerjoin(TextbookChapter, TextbookChapter.id == DocumentChunk.chapter_id)
            .outerjoin(QuestionPaper, QuestionPaper.id == DocumentChunk.question_paper_id)
        )
    if textbook_id is not None:
        base_stmt = base_stmt.where(DocumentChunk.textbook_id == textbook_id)
    if chapter_id is not None:
        base_stmt = base_stmt.where(DocumentChunk.chapter_id == chapter_id)
    if question_paper_id is not None:
        base_stmt = base_stmt.where(DocumentChunk.question_paper_id == question_paper_id)
    if standard_class is not None:
        base_stmt = base_stmt.where(Textbook.standard_class == standard_class)
    if exam_year is not None:
        base_stmt = base_stmt.where(QuestionPaper.exam_year == exam_year)
    if only_authorized:
        base_stmt = base_stmt.where(
            or_(DocumentChunk.textbook_id.is_(None), (Textbook.is_active.is_(True) & Textbook.is_authorized.is_(True))),
            or_(
                DocumentChunk.question_paper_id.is_(None),
                (QuestionPaper.is_active.is_(True) & QuestionPaper.is_authorized.is_(True)),
            ),
        )

    cleaned_query = (query or "").strip()
    if not cleaned_query:
        raw_rows = db.execute(base_stmt.limit(limit)).all()
        if use_remote_embeddings:
            return [(1.0, c, b, ch, p) for c, _, b, ch, p in raw_rows]
        return [(1.0, c, b, ch, p) for c, b, ch, p in raw_rows]

    candidate_limit = 150 if use_remote_embeddings else max(40, limit * 4)
    tokens = _query_tokens(cleaned_query)
    raw_rows = []
    if tokens:
        token_filters = [DocumentChunk.content_text.ilike(f"%{tok}%") for tok in tokens]
        if db.bind and db.bind.dialect.name == "postgresql":
            token_filters.append(
                func.to_tsvector("simple", DocumentChunk.content_text).op("@@")(
                    func.plainto_tsquery("simple", cleaned_query)
                )
            )
        raw_rows = db.execute(base_stmt.where(or_(*token_filters)).limit(candidate_limit)).all()

    if not raw_rows and use_remote_embeddings:
        raw_rows = db.execute(base_stmt.limit(200)).all()
    if not raw_rows:
        return []

    q_lower = cleaned_query.lower()

    def _compute_keyword_bonus(lower_text: str) -> float:
        if q_lower in lower_text:
            return 0.35
        if len(tokens) > 1:
            matched_tokens = sum(1 for tok in tokens[1:] if tok.lower() in lower_text)
            if matched_tokens:
                return min(0.28, matched_tokens * 0.1)
        return 0.0

    scored: list[tuple[float, DocumentChunk, Optional[Textbook], Optional[TextbookChapter], Optional[QuestionPaper]]] = []

    if use_remote_embeddings:
        first_model = next((emb.model_name for _, emb, _, _, _ in raw_rows if emb is not None), None)
        _, q_vec = generate_query_embedding(cleaned_query, target_model=first_model)
        candidates = (
            (cosine_similarity(q_vec, emb.vector_json) if emb else 0.0, chunk, book, chapter, paper)
            for chunk, emb, book, chapter, paper in raw_rows
        )
    else:
        q_local = _local_hash_embedding(cleaned_query)
        candidates = (
            (cosine_similarity(q_local, _local_hash_embedding(chunk.content_text)), chunk, book, chapter, paper)
            for chunk, book, chapter, paper in raw_rows
        )

    for vec_score, chunk, book, chapter, paper in candidates:
        keyword_bonus = _compute_keyword_bonus(chunk.content_text.lower())
        total_score = round(vec_score + keyword_bonus, 4)
        if min_score > 0.0 and total_score <= min_score and keyword_bonus == 0.0:
            continue
        scored.append((total_score, chunk, book, chapter, paper))

    scored.sort(key=lambda item: item[0], reverse=True)
    return scored[:limit]
