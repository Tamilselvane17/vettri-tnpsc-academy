import os
from pathlib import Path
import tempfile

import pytest
from fastapi.testclient import TestClient

_tmp_dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["STORAGE_ROOT"] = _tmp_dir.name
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir.name, 'test_full.db').as_posix()}"
os.environ["ENVIRONMENT"] = "development"

from app.db.session import engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()
    _tmp_dir.cleanup()


def test_full_learning_workflow_phases_4_to_6(client):
    # Login admin & student
    admin_res = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@tamiltnpsc.academy", "password": "Admin@12345"},
    )
    assert admin_res.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_res.json()['access_token']}"}

    student_res = client.post(
        "/api/v1/auth/login",
        json={"email": "student@tamiltnpsc.academy", "password": "Student@12345"},
    )
    assert student_res.status_code == 200
    student_headers = {"Authorization": f"Bearer {student_res.json()['access_token']}"}

    # 1. Admin creates two questions (one staged for review, then published)
    q1_res = client.post(
        "/api/v1/questions",
        headers=admin_headers,
        json={
            "question_text_ta": "திருக்குறளில் எத்தனை அதிகாரங்கள் உள்ளன?",
            "category": "literature",
            "difficulty": "easy",
            "question_format": "mcq",
            "correct_answer": "B",
            "explanation_ta": "திருக்குறளில் 133 அதிகாரங்கள் உள்ளன.",
            "standard_class": 6,
            "page_number": 12,
            "publish_immediately": False,
            "options": [
                {"option_label": "A", "option_text_ta": "100", "is_correct": False, "display_order": 1},
                {"option_label": "B", "option_text_ta": "133", "is_correct": True, "display_order": 2},
                {"option_label": "C", "option_text_ta": "150", "is_correct": False, "display_order": 3},
                {"option_label": "D", "option_text_ta": "130", "is_correct": False, "display_order": 4},
            ],
        },
    )
    assert q1_res.status_code == 201
    q1_id = q1_res.json()["id"]
    assert q1_res.json()["verification_status"] == "pending_review"

    # Student should not see unpublished question
    stu_list = client.get("/api/v1/questions", headers=student_headers)
    assert all(item["id"] != q1_id for item in stu_list.json())

    # Admin publishes q1
    pub_res = client.post(
        f"/api/v1/questions/{q1_id}/review",
        headers=admin_headers,
        json={"status": "published"},
    )
    assert pub_res.status_code == 200
    assert pub_res.json()["verification_status"] == "published"

    q2_res = client.post(
        "/api/v1/questions",
        headers=admin_headers,
        json={
            "question_text_ta": "வேற்றுமை எத்தனை வகைப்படும்?",
            "category": "grammar",
            "difficulty": "medium",
            "question_format": "mcq",
            "correct_answer": "C",
            "explanation_ta": "வேற்றுமை எட்டு வகைப்படும்.",
            "standard_class": 8,
            "page_number": 45,
            "publish_immediately": True,
            "options": [
                {"option_label": "A", "option_text_ta": "6", "is_correct": False, "display_order": 1},
                {"option_label": "B", "option_text_ta": "7", "is_correct": False, "display_order": 2},
                {"option_label": "C", "option_text_ta": "8", "is_correct": True, "display_order": 3},
                {"option_label": "D", "option_text_ta": "9", "is_correct": False, "display_order": 4},
            ],
        },
    )
    assert q2_res.status_code == 201
    q2_id = q2_res.json()["id"]

    # 2. Daily Practice: start & submit (1 correct, 1 wrong -> triggers wrong-answer revision item)
    p_start = client.post(
        "/api/v1/practice/start",
        headers=student_headers,
        json={"mode": "daily_10", "question_count": 2},
    )
    assert p_start.status_code == 200
    session_id = p_start.json()["session_id"]

    p_submit = client.post(
        f"/api/v1/practice/{session_id}/submit",
        headers=student_headers,
        json={
            "time_taken_seconds": 40,
            "answers": [
                {"question_id": q1_id, "selected_answer": "B", "time_spent_seconds": 15},
                {"question_id": q2_id, "selected_answer": "A", "time_spent_seconds": 25},
            ],
        },
    )
    assert p_submit.status_code == 200
    assert p_submit.json()["correct_answers"] == 1
    assert p_submit.json()["incorrect_answers"] == 1
    assert p_submit.json()["accuracy_pct"] == 50.0

    # 3. Mock Test: Admin creates, student starts, saves state, submits, reads result
    mt_create = client.post(
        "/api/v1/mock-tests",
        headers=admin_headers,
        json={
            "title_ta": "TNPSC தமிழ் மாதிரித் தேர்வு 1",
            "test_category": "custom",
            "total_questions": 2,
            "duration_minutes": 10,
            "marks_per_question": 2.0,
            "negative_marks_per_wrong": 0.5,
            "question_ids": [q1_id, q2_id],
            "is_published": True,
        },
    )
    assert mt_create.status_code == 201
    test_id = mt_create.json()["id"]

    mt_start = client.post(f"/api/v1/mock-tests/{test_id}/start", headers=student_headers)
    assert mt_start.status_code == 200
    assert mt_start.json()["mock_test"]["sound_feedback_enabled"] is True
    assert "correct_answer" in mt_start.json()["questions"][0]
    attempt_id = mt_start.json()["attempt_id"]

    mt_save = client.patch(
        f"/api/v1/mock-tests/attempts/{attempt_id}/save",
        headers=student_headers,
        json={"answers": {str(q1_id): "B"}, "marked_for_review": [q2_id], "elapsed_seconds": 20},
    )
    assert mt_save.status_code == 200

    mt_submit = client.post(
        f"/api/v1/mock-tests/attempts/{attempt_id}/submit",
        headers=student_headers,
        json={
            "answers": {str(q1_id): "B", str(q2_id): "C"},
            "marked_for_review": [],
            "time_taken_seconds": 55,
            "auto_submitted": False,
        },
    )
    assert mt_submit.status_code == 200

    mt_result = client.get(f"/api/v1/mock-tests/attempts/{attempt_id}/result", headers=student_headers)
    assert mt_result.status_code == 200
    assert mt_result.json()["score"] == 4.0
    assert mt_result.json()["accuracy_pct"] == 100.0
    assert len(mt_result.json()["review"][0]["options"]) == 4
    assert mt_result.json()["review"][0]["correct_answer_text"] is not None

    # 4. AI Performance Analytics
    perf = client.get("/api/v1/analytics/performance", headers=student_headers)
    assert perf.status_code == 200
    assert perf.json()["total_questions_answered"] == 4
    assert len(perf.json()["recommendations_ta"]) >= 1

    # 5. Revision Centre: q2 was missed in practice, check revision item & bookmark
    rev_items = client.get("/api/v1/revision/items", headers=student_headers)
    assert rev_items.status_code == 200
    assert len(rev_items.json()) >= 1
    rev_id = rev_items.json()[0]["id"]

    rev_ack = client.post(
        f"/api/v1/revision/items/{rev_id}/review",
        headers=student_headers,
        json={"remembered": True},
    )
    assert rev_ack.status_code == 200
    assert rev_ack.json()["repetition_stage"] == 1

    bm = client.post(
        "/api/v1/revision/bookmarks",
        headers=student_headers,
        json={"question_id": q1_id, "is_difficult": True},
    )
    assert bm.status_code == 201

    # 6. Study Planner & Gamification
    task_res = client.post(
        "/api/v1/planner/tasks",
        headers=student_headers,
        json={"title_ta": "திருக்குறள் திருப்புதல்", "target_minutes": 30},
    )
    assert task_res.status_code == 201
    task_id = task_res.json()["id"]

    task_done = client.patch(
        f"/api/v1/planner/tasks/{task_id}",
        headers=student_headers,
        json={"is_completed": True},
    )
    assert task_done.status_code == 200
    assert task_done.json()["is_completed"] is True

    lb = client.get("/api/v1/gamification/leaderboard", headers=student_headers)
    assert lb.status_code == 200
    assert len(lb.json()["entries"]) >= 1

    ach = client.get("/api/v1/gamification/achievements", headers=student_headers)
    assert ach.status_code == 200
    assert ach.json()["total_points"] > 0

    # 7. Admin Overview & Student Stats
    admin_ov = client.get("/api/v1/admin/overview", headers=admin_headers)
    assert admin_ov.status_code == 200
    assert admin_ov.json()["published_questions"] >= 2

    # 8. Pre-extracted Ingestion + Book Reader + Chapter Management
    ingest_res = client.post(
        "/api/v1/library/ingest-extracted",
        headers=admin_headers,
        json={
            "source_type": "textbook",
            "title_ta": "6-ஆம் வகுப்பு தமிழ் (சோதனை)",
            "standard_class": 6,
            "file_name": "std6_sample.pdf",
            "file_size_bytes": 1024,
            "file_hash_sha256": "abc1234567890fedcba0987654321",
            "total_pages": 2,
            "chapters": [{"chapter_number": 1, "title_ta": "இன்பத்தமிழ்", "start_page": 1, "end_page": 2}],
        },
    )
    assert ingest_res.status_code == 201
    book_id = ingest_res.json()["document_id"]

    batch_res = client.post(
        "/api/v1/library/ingest-chunks-batch",
        headers=admin_headers,
        json={
            "source_type": "textbook",
            "document_id": book_id,
            "finalize_ready": True,
            "chunks": [
                {"page_number": 1, "chunk_index": 1, "content_text": "தமிழுக்கும் அமுதென்று பேர்."},
                {"page_number": 2, "chunk_index": 2, "content_text": "யாமறிந்த மொழிகளிலே தமிழ்மொழி போல் இனிதாவது எங்கும் காணோம்."},
            ],
        },
    )
    assert batch_res.status_code == 200
    assert batch_res.json()["finalized"] is True

    read_res = client.get(f"/api/v1/library/textbooks/{book_id}/read", headers=student_headers)
    assert read_res.status_code == 200
    assert len(read_res.json()["pages"]) == 2
    assert read_res.json()["chapters"][0]["title_ta"] == "இன்பத்தமிழ்"

    books_list = client.get("/api/v1/library/textbooks", headers=student_headers)
    assert books_list.status_code == 200
    cloud_book = next(b for b in books_list.json() if b["id"] == book_id)
    assert cloud_book["has_pdf_file"] is False
    assert cloud_book["chunk_count"] == 2

    search_res = client.get("/api/v1/library/search?q=அமுதென்று", headers=student_headers)
    assert search_res.status_code == 200
    assert search_res.json()["total_hits"] >= 1

    # 9. Dashboard 30-day calendar, mock_test_title_ta, attempts list & bulk review / delete mock test
    dash_res = client.get("/api/v1/dashboard/summary", headers=student_headers)
    assert dash_res.status_code == 200
    assert len(dash_res.json()["calendar_30d"]) == 30
    assert dash_res.json()["recent_mock_tests"][0]["mock_test_title_ta"] == "TNPSC தமிழ் மாதிரித் தேர்வு 1"

    attempts_res = client.get("/api/v1/mock-tests/attempts", headers=student_headers)
    assert attempts_res.status_code == 200
    assert len(attempts_res.json()) >= 1
    assert attempts_res.json()[0]["mock_test_title_ta"] == "TNPSC தமிழ் மாதிரித் தேர்வு 1"

    bulk_res = client.post(
        "/api/v1/questions/bulk-review",
        headers=admin_headers,
        json={"question_ids": [q1_id, q2_id], "status": "published"},
    )
    assert bulk_res.status_code == 200
    assert bulk_res.json()["updated_count"] == 2

    retry_res = client.post(
        f"/api/v1/revision/items/{rev_id}/retry",
        headers=student_headers,
        json={"selected_answer": "C"},
    )
    assert retry_res.status_code == 200
    assert retry_res.json()["is_correct"] is True

    tog_res = client.patch(f"/api/v1/mock-tests/{test_id}/toggle-publish", headers=admin_headers)
    assert tog_res.status_code == 200
    assert tog_res.json()["is_published"] is False

    del_mt = client.delete(f"/api/v1/mock-tests/{test_id}", headers=admin_headers)
    assert del_mt.status_code == 204
