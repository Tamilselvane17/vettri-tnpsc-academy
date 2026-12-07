import hashlib
import math
import re
from typing import Sequence

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.library import DocumentChunk, Embedding

LOCAL_FALLBACK_MODEL = "local-trigram-hash-256"
LOCAL_FALLBACK_DIM = 256


def _local_hash_embedding(text: str, dimensions: int = LOCAL_FALLBACK_DIM) -> list[float]:
    """Deterministic lightweight Tamil+English trigram embedding fallback when Gemini API key is absent."""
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
    if settings.GEMINI_API_KEY and settings.GEMINI_API_KEY.strip():
        try:
            from google import genai

            client = genai.Client(api_key=settings.GEMINI_API_KEY.strip())
            vectors: list[list[float]] = []
            batch_size = 32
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


def generate_query_embedding(query: str, target_model: str | None = None) -> tuple[str, list[float]]:
    if target_model == LOCAL_FALLBACK_MODEL:
        return LOCAL_FALLBACK_MODEL, _local_hash_embedding(query)
    model_name, vectors = generate_embeddings_for_texts([query])
    return model_name, vectors[0]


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
