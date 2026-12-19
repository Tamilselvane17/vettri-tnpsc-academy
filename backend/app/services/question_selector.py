from collections import defaultdict
from difflib import SequenceMatcher
import random
import re
from typing import Optional, Sequence

from app.models.enums import QuestionDifficulty
from app.models.question import Question

_PUNCT_RE = re.compile(r"[^\w\u0B80-\u0BFF]+", re.UNICODE)
_DIFFICULTY_ORDER = (
    QuestionDifficulty.EASY.value,
    QuestionDifficulty.MEDIUM.value,
    QuestionDifficulty.HARD.value,
)
_TEMPLATE_STOPWORDS = {
    "என்ற",
    "என்பதன்",
    "என்பது",
    "என்ன",
    "எது",
    "எவை",
    "எந்த",
    "எத்தனை",
    "எவ்வாறு",
    "எவ்வகை",
    "யார்",
    "எங்கு",
    "எப்போது",
    "சொல்லின்",
    "பொருள்",
    "நூலின்",
    "நூல்",
    "நூலை",
    "பாடலை",
    "பாடியவர்",
    "இயற்றியவர்",
    "எழுதியவர்",
    "ஆசிரியர்",
    "அழைக்கப்படுபவர்",
    "அழைக்கப்படும்",
    "போற்றப்படுபவர்",
    "வகைப்படும்",
    "கொண்டது",
    "உள்ள",
    "ஆகும்",
    "tnpsc",
    "pyq",
}


def normalize_question_text(text: str) -> str:
    """Normalize Tamil/English question text for duplicate and near-duplicate detection."""
    cleaned = _PUNCT_RE.sub(" ", (text or "").strip().lower())
    return " ".join(cleaned.split())


def _content_tokens(normalized_text: str) -> set[str]:
    tokens = [tok for tok in normalized_text.split() if tok not in _TEMPLATE_STOPWORDS]
    return set(tokens) if tokens else set(normalized_text.split())


def is_similar_question(
    candidate_text: str,
    existing_normalized: Sequence[str],
    threshold: float = 0.78,
) -> bool:
    """Return True if candidate matches or closely paraphrases an existing normalized question."""
    cand_norm = normalize_question_text(candidate_text)
    if not cand_norm:
        return False

    cand_tokens = set(cand_norm.split())
    cand_content = _content_tokens(cand_norm)
    for ref in existing_normalized:
        if cand_norm == ref:
            return True
        if len(cand_norm) >= 24 and len(ref) >= 24 and (cand_norm in ref or ref in cand_norm):
            return True
        ref_tokens = set(ref.split())
        ref_content = _content_tokens(ref)
        if cand_tokens and ref_tokens and cand_content and ref_content:
            full_jaccard = len(cand_tokens & ref_tokens) / len(cand_tokens | ref_tokens)
            content_jaccard = len(cand_content & ref_content) / len(cand_content | ref_content)
            # Require content words to actually overlap so template-sharing questions stay distinct
            if content_jaccard >= threshold or (
                content_jaccard >= 0.65
                and full_jaccard >= 0.65
                and SequenceMatcher(None, cand_norm, ref).ratio() >= threshold
            ):
                return True
    return False


def deduplicate_questions(
    questions: Sequence[Question],
    similarity_threshold: float = 0.78,
) -> list[Question]:
    """Filter out duplicate or near-duplicate questions while preserving input order."""
    kept: list[Question] = []
    seen_norms: list[str] = []
    for q in questions:
        if is_similar_question(q.question_text_ta, seen_norms, threshold=similarity_threshold):
            continue
        norm = normalize_question_text(q.question_text_ta)
        if norm:
            seen_norms.append(norm)
        kept.append(q)
    return kept


def _order_by_freshness(
    questions: list[Question],
    seen_counts: dict[int, int],
) -> list[Question]:
    """Prioritize unseen questions first, then least-seen, randomizing within each tier."""
    tiers: dict[int, list[Question]] = defaultdict(list)
    for q in questions:
        tiers[seen_counts.get(q.id, 0)].append(q)
    ordered: list[Question] = []
    for count in sorted(tiers):
        bucket = tiers[count]
        random.shuffle(bucket)
        ordered.extend(bucket)
    return ordered


def select_balanced_questions(
    pool: Sequence[Question],
    target_count: int,
    seen_counts: Optional[dict[int, int]] = None,
    difficulty: Optional[str] = None,
) -> list[Question]:
    """Select non-duplicate questions prioritized by freshness and balanced across Easy/Medium/Hard."""
    if target_count <= 0 or not pool:
        return []

    counts = seen_counts or {}
    filtered = list(pool)
    if difficulty and difficulty in _DIFFICULTY_ORDER:
        filtered = [q for q in filtered if q.difficulty == difficulty]
        ordered = _order_by_freshness(filtered, counts)
        return deduplicate_questions(ordered)[:target_count]

    buckets: dict[str, list[Question]] = {diff: [] for diff in _DIFFICULTY_ORDER}
    other: list[Question] = []
    for q in filtered:
        if q.difficulty in buckets:
            buckets[q.difficulty].append(q)
        else:
            other.append(q)

    ordered_buckets = {
        diff: deduplicate_questions(_order_by_freshness(items, counts))
        for diff, items in buckets.items()
    }
    ordered_other = deduplicate_questions(_order_by_freshness(other, counts))

    selected: list[Question] = []
    selected_norms: list[str] = []
    selected_ids: set[int] = set()

    # Round-robin across easy -> medium -> hard so every session/test gets all 3 levels
    while len(selected) < target_count:
        progressed = False
        for diff in _DIFFICULTY_ORDER:
            bucket = ordered_buckets[diff]
            while bucket:
                cand = bucket.pop(0)
                if cand.id in selected_ids:
                    continue
                if is_similar_question(cand.question_text_ta, selected_norms):
                    continue
                selected.append(cand)
                selected_ids.add(cand.id)
                norm = normalize_question_text(cand.question_text_ta)
                if norm:
                    selected_norms.append(norm)
                progressed = True
                break
            if len(selected) >= target_count:
                break
        if not progressed:
            break

    if len(selected) < target_count and ordered_other:
        for cand in ordered_other:
            if len(selected) >= target_count:
                break
            if cand.id in selected_ids or is_similar_question(cand.question_text_ta, selected_norms):
                continue
            selected.append(cand)
            selected_ids.add(cand.id)

    return selected
