import os
from pathlib import Path
import tempfile

from fastapi.testclient import TestClient
import pymupdf
import pytest

_tmp_dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["STORAGE_ROOT"] = _tmp_dir.name
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir.name, 'test_content_q.db').as_posix()}"
os.environ["ENVIRONMENT"] = "development"

from app.core.limiter import limiter  # noqa: E402
from app.db.important_pdfs_bank import (  # noqa: E402
    IMPORTANT_FULL_10TH_QUESTIONS,
    IMPORTANT_UNITS_1_TO_3_QUESTIONS,
    IMPORTANT_UNITS_4_TO_6_QUESTIONS,
    IMPORTANT_UNITS_7_TO_9_QUESTIONS,
)
from app.db.session import SessionLocal, engine  # noqa: E402
from app.db.starter_bank import STARTER_QUESTIONS, ensure_starter_question_bank  # noqa: E402
from app.main import app  # noqa: E402
from app.models.enums import MockTestCategory, QuestionCategory, QuestionDifficulty  # noqa: E402
from app.services.question_selector import is_similar_question, normalize_question_text  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()
    _tmp_dir.cleanup()


def _make_pdf(pages: list[str]) -> bytes:
    doc = pymupdf.open()
    for text in pages:
        page = doc.new_page()
        page.insert_text((50, 72), text)
    return doc.tobytes()


def _create_q(client: TestClient, headers: dict, text: str, difficulty: str):
    return client.post(
        "/api/v1/questions",
        headers=headers,
        json={
            "question_text_ta": text,
            "category": "literature",
            "difficulty": difficulty,
            "question_format": "mcq",
            "correct_answer": "A",
            "explanation_ta": "விளக்கம்",
            "publish_immediately": True,
            "options": [
                {"option_label": "A", "option_text_ta": "விடை 1", "is_correct": True, "display_order": 1},
                {"option_label": "B", "option_text_ta": "விடை 2", "is_correct": False, "display_order": 2},
                {"option_label": "C", "option_text_ta": "விடை 3", "is_correct": False, "display_order": 3},
                {"option_label": "D", "option_text_ta": "விடை 4", "is_correct": False, "display_order": 4},
            ],
        },
    )


def test_extract_and_remove_pdf_only_keeps_contents(client):
    limiter.reset()
    admin_res = client.post(
        "/api/v1/auth/login",
        headers={"X-Forwarded-For": "198.51.100.51"},
        json={"email": "admin@tamiltnpsc.academy", "password": "Admin@12345"},
    )
    assert admin_res.status_code == 200
    headers = {"Authorization": f"Bearer {admin_res.json()['access_token']}"}

    pdf_bytes = _make_pdf(
        [
            "Chapter 1: Thirukkural\nArathuppal deals with righteous living.",
            "Chapter 2: Purananuru\nClassical Tamil poetry about valor and charity.",
        ]
    )
    up = client.post(
        "/api/v1/library/textbooks",
        headers=headers,
        data={"title_ta": "Test Govt Book", "standard_class": "7", "process_immediately": "false"},
        files={"file": ("govt_book.pdf", pdf_bytes, "application/pdf")},
    )
    assert up.status_code == 201
    book_id = up.json()["id"]
    assert up.json()["has_pdf_file"] is True

    # Extract content and remove ONLY the PDF file
    rem = client.post(f"/api/v1/library/textbooks/{book_id}/extract-and-remove-pdf", headers=headers)
    assert rem.status_code == 200
    assert rem.json()["has_pdf_file"] is False
    assert rem.json()["chunk_count"] >= 2
    assert rem.json()["processing_status"] == "ready"

    # Previewing the removed PDF must return 404, while search/chunks still work
    assert client.get(f"/api/v1/library/textbooks/{book_id}/preview", headers=headers).status_code == 404
    search = client.get("/api/v1/library/search?q=Purananuru", headers=headers)
    assert search.status_code == 200
    assert search.json()["total_hits"] >= 1


def test_deduplicate_and_balanced_easy_medium_hard_selection(client):
    limiter.reset()
    admin_res = client.post(
        "/api/v1/auth/login",
        headers={"X-Forwarded-For": "198.51.100.52"},
        json={"email": "admin@tamiltnpsc.academy", "password": "Admin@12345"},
    )
    headers = {"Authorization": f"Bearer {admin_res.json()['access_token']}"}
    stu_res = client.post(
        "/api/v1/auth/login",
        headers={"X-Forwarded-For": "198.51.100.53"},
        json={"email": "student@tamiltnpsc.academy", "password": "Student@12345"},
    )
    stu_headers = {"Authorization": f"Bearer {stu_res.json()['access_token']}"}

    # Create easy, medium, hard + one near-duplicate question
    assert _create_q(client, headers, "திருக்குறளை இயற்றியவர் யார்?", "easy").status_code == 201
    assert _create_q(client, headers, "திருக்குறளை இயற்றியவர் யார் ?", "easy").status_code == 201
    assert _create_q(client, headers, "சிலப்பதிகாரத்தின் ஆசிரியர் இளங்கோவடிகள் எந்த மரபைச் சேர்ந்தவர்?", "medium").status_code == 201
    assert _create_q(client, headers, "தொல்காப்பியத்தில் பொருளதிகாரம் எத்தனை இயல்களைக் கொண்டுள்ளது?", "hard").status_code == 201

    dedup = client.post("/api/v1/questions/deduplicate", headers=headers)
    assert dedup.status_code == 200
    assert dedup.json()["deleted_count"] >= 1

    # Balanced practice returns easy, medium, and hard without duplicates
    prac = client.post(
        "/api/v1/practice/start",
        headers=stu_headers,
        json={"mode": "daily_10", "question_count": 3},
    )
    assert prac.status_code == 200
    diffs = {q["difficulty"] for q in prac.json()["questions"]}
    assert diffs == {"easy", "medium", "hard"}

    # Filtered hard practice returns only hard
    hard_prac = client.post(
        "/api/v1/practice/start",
        headers=stu_headers,
        json={"mode": "random", "difficulty": "hard", "question_count": 5},
    )
    assert hard_prac.status_code == 200
    assert all(q["difficulty"] == "hard" for q in hard_prac.json()["questions"])

    # Mock test auto-balances difficulties and exposes difficulty_breakdown
    mt = client.post(
        "/api/v1/mock-tests",
        headers=headers,
        json={"title_ta": "Balanced Mock Test", "total_questions": 3, "duration_minutes": 10},
    )
    assert mt.status_code == 201
    tests = client.get("/api/v1/mock-tests", headers=stu_headers).json()
    created_mt = next(t for t in tests if t["id"] == mt.json()["id"])
    assert created_mt["difficulty_breakdown"] == {"easy": 1, "medium": 1, "hard": 1}


def test_starter_question_bank_covers_all_sections_and_difficulties_without_duplicates(client):
    # Verify STARTER_QUESTIONS has >=7 Easy, >=7 Medium, >=7 Hard in all 7 categories and 0 duplicates
    seen_norms: list[str] = []
    counts: dict[tuple[str, str], int] = {}
    for item in STARTER_QUESTIONS:
        assert not is_similar_question(item["question_text_ta"], seen_norms), (
            f"Duplicate in starter bank: {item['question_text_ta']}"
        )
        seen_norms.append(normalize_question_text(item["question_text_ta"]))
        key = (item["category"], item["difficulty"])
        counts[key] = counts.get(key, 0) + 1

    for cat in QuestionCategory:
        for diff in QuestionDifficulty:
            assert counts.get((cat.value, diff.value), 0) >= 7, f"Missing {cat.value}/{diff.value}"

    # Verify idempotent DB seeding and all 6 mock test tabs + 4 Important PDF tests
    with SessionLocal() as db:
        first = ensure_starter_question_bank(db)
        assert first["created_questions"] > 500
        assert first["created_mock_tests"] == 28
        second = ensure_starter_question_bank(db)
        assert second["created_questions"] == 0
        assert second["created_mock_tests"] == 0

    limiter.reset()
    stu_res = client.post(
        "/api/v1/auth/login",
        headers={"X-Forwarded-For": "198.51.100.54"},
        json={"email": "student@tamiltnpsc.academy", "password": "Student@12345"},
    )
    assert stu_res.status_code == 200
    stu_headers = {"Authorization": f"Bearer {stu_res.json()['access_token']}"}

    for cat in (
        MockTestCategory.CHAPTER.value,
        MockTestCategory.CLASS.value,
        MockTestCategory.PREVIOUS_YEAR.value,
        MockTestCategory.SUBJECT.value,
        MockTestCategory.FULL_LENGTH.value,
        MockTestCategory.CUSTOM.value,
    ):
        tab_tests = client.get(f"/api/v1/mock-tests?test_category={cat}", headers=stu_headers).json()
        marks_set = {t["max_marks"] for t in tab_tests}
        assert {25.0, 50.0, 100.0}.issubset(marks_set), f"Missing test marks in tab {cat}: {marks_set}"
        assert any(t["difficulty_breakdown"]["hard"] == 50 for t in tab_tests)
        assert any(t["difficulty_breakdown"]["medium"] == 25 for t in tab_tests)
        assert any(t["difficulty_breakdown"]["easy"] == 25 for t in tab_tests)
        assert any(
            t["total_questions"] == 100
            and t["difficulty_breakdown"]["hard"] == 0
            and t["difficulty_breakdown"]["easy"] > 0
            and t["difficulty_breakdown"]["medium"] > 0
            for t in tab_tests
        )

    # Verify sound_feedback_enabled is True for < 16 marks and False for >= 16 marks
    admin_res = client.post(
        "/api/v1/auth/login",
        headers={"X-Forwarded-For": "198.51.100.55"},
        json={"email": "admin@tamiltnpsc.academy", "password": "Admin@12345"},
    )
    assert admin_res.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_res.json()['access_token']}"}

    small_mt = client.post(
        "/api/v1/mock-tests",
        headers=admin_headers,
        json={"title_ta": "Sound Enabled 15 Marks", "total_questions": 15, "marks_per_question": 1.0, "duration_minutes": 15},
    )
    assert small_mt.status_code == 201
    small_start = client.post(f"/api/v1/mock-tests/{small_mt.json()['id']}/start", headers=stu_headers)
    assert small_start.status_code == 200
    assert small_start.json()["mock_test"]["sound_feedback_enabled"] is True

    big_mt = client.post(
        "/api/v1/mock-tests",
        headers=admin_headers,
        json={"title_ta": "Sound Disabled 25 Marks", "total_questions": 25, "marks_per_question": 1.0, "duration_minutes": 25},
    )
    assert big_mt.status_code == 201
    big_start = client.post(f"/api/v1/mock-tests/{big_mt.json()['id']}/start", headers=stu_headers)
    assert big_start.status_code == 200
    assert big_start.json()["mock_test"]["sound_feedback_enabled"] is False

    # Verify all four 100-question Important PDF banks and Mock Tests
    for bank in (
        IMPORTANT_UNITS_1_TO_3_QUESTIONS,
        IMPORTANT_UNITS_4_TO_6_QUESTIONS,
        IMPORTANT_UNITS_7_TO_9_QUESTIONS,
        IMPORTANT_FULL_10TH_QUESTIONS,
    ):
        assert len(bank) == 100
        for item in bank:
            assert item["question_text_ta"].strip()
            assert len(item["options"]) == 4
            assert all(lbl in {"A", "B", "C", "D"} and txt.strip() for lbl, txt in item["options"])
            assert item["correct_answer"] in {"A", "B", "C", "D"}
            assert item["explanation_ta"].strip()
            assert item["difficulty"] == "hard"

    all_tests = client.get("/api/v1/mock-tests", headers=stu_headers).json()
    important_tests = [t for t in all_tests if (t.get("distribution_config") or {}).get("is_important")]
    assert len(important_tests) == 4
    assert [t["distribution_config"]["pdf_url"] for t in important_tests] == [
        "/pdfs/10th-tamil-units-1-to-3-hard-100.pdf",
        "/pdfs/10th-tamil-units-4-to-6-hard-100.pdf",
        "/pdfs/10th-tamil-units-7-to-9-hard-100.pdf",
        "/pdfs/10th-tamil-full-group4-hard-100.pdf",
    ]
    public_dir = Path(__file__).resolve().parents[2] / "frontend" / "public"
    for imp_t in important_tests:
        assert imp_t["total_questions"] == 100
        assert imp_t["max_marks"] == 100.0
        assert imp_t["difficulty_breakdown"] == {"easy": 0, "medium": 0, "hard": 100}
        pdf_rel = imp_t["distribution_config"]["pdf_url"].lstrip("/")
        assert (public_dir / pdf_rel).is_file(), f"Missing static PDF: {pdf_rel}"

    imp_start = client.post(f"/api/v1/mock-tests/{important_tests[0]['id']}/start", headers=stu_headers)
    assert imp_start.status_code == 200
    imp_payload = imp_start.json()
    assert imp_payload["mock_test"]["is_important"] is True
    assert imp_payload["mock_test"]["pdf_url"]
    assert len(imp_payload["questions"]) == 100
