from collections import OrderedDict, defaultdict
from datetime import date, timedelta
from threading import Lock

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.db.session import get_db
from app.models.assessment import MockTest, StudentAnswer, TestAttempt
from app.models.enums import TestAttemptStatus
from app.models.learning import DailyProgress
from app.models.library import TextbookChapter
from app.models.question import Question
from app.models.user import User
from app.services.gemini_client import generate_content_fast

router = APIRouter(prefix="/analytics", tags=["AI Performance Analysis"])

_REC_CACHE_LOCK = Lock()
_RECOMMENDATION_CACHE: OrderedDict[tuple, list[str]] = OrderedDict()
_RECOMMENDATION_CACHE_MAX = 512

CATEGORY_LABELS_TA = {
    "grammar": "தமிழ் இலக்கணம்",
    "literature": "தமிழ் இலக்கியம்",
    "authors_works": "ஆசிரியர்கள் மற்றும் நூல்கள்",
    "tamil_history": "தமிழ் வரலாறு",
    "literary_concepts": "இலக்கியக் கோட்பாடுகள்",
    "vocabulary": "சொல்லகராதி",
    "previous_year": "முந்தைய ஆண்டு வினாக்கள்",
}


def _generate_tamil_recommendations(
    user_id: int,
    total_answered: int,
    overall_acc: float,
    weak_categories: list[dict],
    weak_chapters: list[dict],
    repeated_wrong_count: int,
    active_days_14: int,
    mock_attempt_count: int,
) -> list[str]:
    if not weak_categories and not weak_chapters and overall_acc == 0:
        return [
            "பயிற்சித் தொடங்க: தினசரி 10-வினா பயிற்சி அல்லது டிஜிட்டல் நூலகத்தில் 6-ஆம் வகுப்பு தமிழ் பாடநூலில் இருந்து தொடங்குங்கள்."
        ]

    cache_key = (
        user_id,
        total_answered,
        overall_acc,
        repeated_wrong_count,
        active_days_14,
        mock_attempt_count,
    )
    with _REC_CACHE_LOCK:
        cached = _RECOMMENDATION_CACHE.get(cache_key)
        if cached is not None:
            _RECOMMENDATION_CACHE.move_to_end(cache_key)
            return cached

    recommendations: list[str] = []
    settings = get_settings()
    if settings.GEMINI_API_KEY and settings.GEMINI_API_KEY.strip():
        try:
            summary_payload = {
                "overall_accuracy_pct": overall_acc,
                "weak_categories": weak_categories[:3],
                "weak_chapters": weak_chapters[:3],
                "repeated_wrong_count": repeated_wrong_count,
                "active_days_last_14": active_days_14,
            }
            prompt = (
                "You are a TNPSC Tamil mentor. Based ONLY on this actual student performance JSON, "
                "write 3 short, actionable recommendations in simple Tamil (one per line, no bullets or numbering). "
                "Cite exact percentages from the JSON.\n"
                f"{summary_payload}"
            )
            _, resp = generate_content_fast(contents=prompt)
            lines = [line.strip(" -•1234567890.") for line in (resp.text or "").splitlines() if line.strip()]
            if lines:
                result = lines[:4]
                with _REC_CACHE_LOCK:
                    _RECOMMENDATION_CACHE[cache_key] = result
                    while len(_RECOMMENDATION_CACHE) > _RECOMMENDATION_CACHE_MAX:
                        _RECOMMENDATION_CACHE.popitem(last=False)
                return result
        except Exception:
            pass

    for cat in weak_categories[:2]:
        recommendations.append(
            f"நீங்கள் {cat['label_ta']} பகுதியில் {cat['accuracy_pct']}% மதிப்பெண் பெற்றுள்ளீர்கள். "
            f"இந்தப் பகுதியை மீண்டும் படித்து 10 வினாக்கள் பயிற்சி செய்ய பரிந்துரைக்கிறோம்."
        )
    for ch in weak_chapters[:2]:
        recommendations.append(
            f"'{ch['chapter_title_ta']}' இயலில் {ch['accuracy_pct']}% துல்லியம் உள்ளது; பாடநூல் பக்கங்களை மீண்டும் திருப்புதல் செய்யுங்கள்."
        )
    if repeated_wrong_count > 0:
        recommendations.append(
            f"நீங்கள் {repeated_wrong_count} வினாக்களை மீண்டும் மீண்டும் தவறாகப் பதிலளித்துள்ளீர்கள். "
            "திருப்புதல் மையத்தில் (Revision Centre) உள்ள தவறுகள் நோட்டைப் பயிற்சி செய்யவும்."
        )
    if active_days_14 < 5:
        recommendations.append(
            f"கடந்த 14 நாட்களில் {active_days_14} நாட்கள் மட்டுமே பயிற்சி செய்துள்ளீர்கள். தினசரி குறைந்தது 15 நிமிடம் பயிற்சி செய்யவும்."
        )
    if not recommendations:
        recommendations.append(
            f"உங்கள் ஒட்டுமொத்த துல்லியம் {overall_acc}% ஆக உள்ளது. முழுநீள மாதிரித் தேர்வு (Mock Test) எழுதி வேகத்தை மேம்படுத்துங்கள்."
        )
    return recommendations


@router.get("/performance")
def get_performance_analysis(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(StudentAnswer, Question, TextbookChapter)
        .join(Question, Question.id == StudentAnswer.question_id)
        .outerjoin(TextbookChapter, TextbookChapter.id == Question.chapter_id)
        .where(StudentAnswer.user_id == current_user.id)
    ).all()

    total_answered = len(rows)
    total_correct = sum(1 for ans, _, _ in rows if ans.is_correct)
    total_time = sum(ans.time_spent_seconds for ans, _, _ in rows)
    overall_accuracy = round((total_correct / total_answered) * 100, 1) if total_answered else 0.0
    avg_time_per_q = round(total_time / total_answered, 1) if total_answered else 0.0

    cat_stats: dict[str, list[int]] = defaultdict(lambda: [0, 0])  # [total, correct]
    chap_stats: dict[int, dict] = {}
    wrong_counts: dict[int, dict] = {}

    for ans, q, ch in rows:
        cat_stats[q.category][0] += 1
        if ans.is_correct:
            cat_stats[q.category][1] += 1

        if ch:
            if ch.id not in chap_stats:
                chap_stats[ch.id] = {
                    "chapter_id": ch.id,
                    "chapter_title_ta": ch.title_ta,
                    "total": 0,
                    "correct": 0,
                }
            chap_stats[ch.id]["total"] += 1
            if ans.is_correct:
                chap_stats[ch.id]["correct"] += 1

        if not ans.is_correct:
            if q.id not in wrong_counts:
                wrong_counts[q.id] = {
                    "question_id": q.id,
                    "question_text_ta": q.question_text_ta,
                    "category": CATEGORY_LABELS_TA.get(q.category, q.category),
                    "wrong_count": 0,
                }
            wrong_counts[q.id]["wrong_count"] += 1

    category_performance = []
    for cat_key, (tot, cor) in cat_stats.items():
        acc = round((cor / tot) * 100, 1) if tot else 0.0
        category_performance.append(
            {
                "category": cat_key,
                "label_ta": CATEGORY_LABELS_TA.get(cat_key, cat_key),
                "total": tot,
                "correct": cor,
                "accuracy_pct": acc,
            }
        )
    category_performance.sort(key=lambda item: item["accuracy_pct"])

    chapter_performance = []
    for entry in chap_stats.values():
        acc = round((entry["correct"] / entry["total"]) * 100, 1) if entry["total"] else 0.0
        chapter_performance.append({**entry, "accuracy_pct": acc})
    chapter_performance.sort(key=lambda item: item["accuracy_pct"])

    strong_chapters = [c for c in chapter_performance if c["accuracy_pct"] >= 75]
    weak_chapters = [c for c in chapter_performance if c["accuracy_pct"] < 75]
    weak_categories = [c for c in category_performance if c["accuracy_pct"] < 75]

    repeatedly_wrong = sorted(
        [w for w in wrong_counts.values() if w["wrong_count"] >= 2],
        key=lambda x: x["wrong_count"],
        reverse=True,
    )

    attempts = db.execute(
        select(TestAttempt, MockTest)
        .join(MockTest, MockTest.id == TestAttempt.mock_test_id)
        .where(
            TestAttempt.user_id == current_user.id,
            TestAttempt.status.in_([TestAttemptStatus.SUBMITTED.value, TestAttemptStatus.AUTO_SUBMITTED.value]),
        )
        .order_by(TestAttempt.submitted_at.asc())
    ).all()
    mock_trends = [
        {
            "attempt_id": att.id,
            "title_ta": mt.title_ta,
            "score": att.score,
            "max_score": att.max_score,
            "accuracy_pct": att.accuracy_pct,
            "date": att.submitted_at.date().isoformat() if att.submitted_at else "",
        }
        for att, mt in attempts
    ]

    since_14 = date.today() - timedelta(days=13)
    active_days_14 = len(
        list(
            db.scalars(
                select(DailyProgress.id).where(
                    DailyProgress.user_id == current_user.id,
                    DailyProgress.progress_date >= since_14,
                    DailyProgress.questions_attempted > 0,
                )
            )
        )
    )

    recommendations = _generate_tamil_recommendations(
        user_id=current_user.id,
        total_answered=total_answered,
        overall_acc=overall_accuracy,
        weak_categories=weak_categories,
        weak_chapters=weak_chapters,
        repeated_wrong_count=len(repeatedly_wrong),
        active_days_14=active_days_14,
        mock_attempt_count=len(mock_trends),
    )

    return {
        "overall_accuracy_pct": overall_accuracy,
        "total_questions_answered": total_answered,
        "total_correct": total_correct,
        "avg_time_per_question_sec": avg_time_per_q,
        "learning_consistency_days_14": active_days_14,
        "category_performance": category_performance,
        "chapter_performance": chapter_performance,
        "strong_chapters": strong_chapters,
        "weak_chapters": weak_chapters,
        "repeatedly_wrong_questions": repeatedly_wrong,
        "mock_test_trends": mock_trends,
        "recommendations_ta": recommendations,
    }
