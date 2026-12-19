import os
from pathlib import Path
import tempfile

import pymupdf
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import inspect

# Configure isolated temporary storage/SQLite DB before importing app
_tmp_dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["STORAGE_ROOT"] = _tmp_dir.name
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir.name, 'test_tnpsc.db').as_posix()}"
os.environ["ENVIRONMENT"] = "development"

from app.db.session import engine  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()
    _tmp_dir.cleanup()


def _make_sample_pdf_bytes(text_pages: list[str]) -> bytes:
    doc = pymupdf.open()
    for page_text in text_pages:
        page = doc.new_page()
        page.insert_text((50, 72), page_text)
    return doc.tobytes()


def test_phase1_all_normalized_tables_exist(client):
    tables = set(inspect(engine).get_table_names())
    expected_tables = {
        "users",
        "student_profiles",
        "textbooks",
        "textbook_chapters",
        "question_papers",
        "questions",
        "question_options",
        "mock_tests",
        "mock_test_questions",
        "test_attempts",
        "student_answers",
        "practice_sessions",
        "bookmarks",
        "revision_items",
        "study_plans",
        "daily_progress",
        "achievements",
        "leaderboard",
        "document_chunks",
        "embeddings",
        "ai_generation_logs",
        "question_reports",
    }
    assert expected_tables.issubset(tables)


def test_phase2_auth_rbac_and_profile(client):
    health = client.get("/api/v1/health")
    assert health.status_code == 200
    assert health.json()["status"] == "ok"

    # Register student
    reg_res = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Kavin Tamil",
            "email": "kavin@example.com",
            "password": "Password@123",
            "target_exam": "TNPSC Group IV",
            "daily_study_goal_minutes": 90,
            "daily_question_goal": 25,
            "preferred_language": "ta",
        },
    )
    assert reg_res.status_code == 201
    student_token = reg_res.json()["access_token"]
    student_headers = {"Authorization": f"Bearer {student_token}"}

    # Update profile
    patch_res = client.patch(
        "/api/v1/auth/me",
        headers=student_headers,
        json={"daily_study_goal_minutes": 120, "target_exam": "TNPSC Group II / IIA"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["student_profile"]["daily_study_goal_minutes"] == 120
    assert patch_res.json()["student_profile"]["target_exam"] == "TNPSC Group II / IIA"

    # Dashboard summary
    dash_res = client.get("/api/v1/dashboard/summary", headers=student_headers)
    assert dash_res.status_code == 200
    assert dash_res.json()["daily_study_goal_minutes"] == 120

    # Student must be forbidden from admin upload endpoint
    pdf_bytes = _make_sample_pdf_bytes(["Chapter 1: Tamil Grammar Basics"])
    forbidden_res = client.post(
        "/api/v1/library/textbooks",
        headers=student_headers,
        data={"title_ta": "Unauthorized Book", "standard_class": "6"},
        files={"file": ("test.pdf", pdf_bytes, "application/pdf")},
    )
    assert forbidden_res.status_code == 403

    # Forgot & Reset password flow
    forgot_res = client.post("/api/v1/auth/forgot-password", json={"email": "kavin@example.com"})
    assert forgot_res.status_code == 200
    reset_token = forgot_res.json()["dev_reset_token"]

    reset_res = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "NewPassword@123"},
    )
    assert reset_res.status_code == 200

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "kavin@example.com", "password": "NewPassword@123"},
    )
    assert login_res.status_code == 200

    # Authenticated change-password flow
    chg_res = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {login_res.json()['access_token']}"},
        json={"current_password": "NewPassword@123", "new_password": "UpdatedPass@123"},
    )
    assert chg_res.status_code == 200
    assert client.post(
        "/api/v1/auth/login",
        json={"email": "kavin@example.com", "password": "UpdatedPass@123"},
    ).status_code == 200


def test_phase3_admin_document_upload_processing_search_and_cleanup(client):
    # Login as seeded admin
    admin_login = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@tamiltnpsc.academy", "password": "Admin@12345"},
    )
    assert admin_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    # Reject non-PDF upload
    bad_upload = client.post(
        "/api/v1/library/textbooks",
        headers=admin_headers,
        data={"title_ta": "Bad File", "standard_class": "6"},
        files={"file": ("notes.txt", b"not a pdf", "text/plain")},
    )
    assert bad_upload.status_code == 400

    # Upload real PDF textbook
    pdf_bytes = _make_sample_pdf_bytes(
        [
            "Chapter 1: Classical Tamil Literature\nThirukkural teaches universal ethics and virtue.",
            "Chapter 2: Tamil Grammar\nEzhu Vagai Vetrumai explains case markers clearly.",
        ]
    )
    upload_res = client.post(
        "/api/v1/library/textbooks",
        headers=admin_headers,
        data={
            "title_ta": "6-ஆம் வகுப்பு தமிழ்",
            "standard_class": "6",
            "process_immediately": "false",
        },
        files={"file": ("std6_tamil.pdf", pdf_bytes, "application/pdf")},
    )
    assert upload_res.status_code == 201
    book_id = upload_res.json()["id"]

    # Process synchronously to verify extraction, chapter detection, chunking, and embeddings
    proc_res = client.post(f"/api/v1/library/textbooks/{book_id}/process", headers=admin_headers)
    assert proc_res.status_code == 200
    proc_data = proc_res.json()
    assert proc_data["processing_status"] == "ready"
    assert proc_data["total_pages"] == 2
    assert proc_data["chunk_count"] >= 2
    assert len(proc_data["chapters"]) == 2

    # Search extracted chunks
    search_res = client.get("/api/v1/library/search?q=Thirukkural&standard_class=6", headers=admin_headers)
    assert search_res.status_code == 200
    hits = search_res.json()["hits"]
    assert len(hits) >= 1
    assert hits[0]["page_number"] == 1

    # Preview authorized PDF & HD page PNG render
    preview_res = client.get(f"/api/v1/library/textbooks/{book_id}/preview", headers=admin_headers)
    assert preview_res.status_code == 200
    assert preview_res.headers["content-type"].startswith("application/pdf")

    img_res = client.get(f"/api/v1/library/textbooks/{book_id}/page-image/1", headers=admin_headers)
    assert img_res.status_code == 200
    assert img_res.headers["content-type"] == "image/png"
    assert img_res.content.startswith(b"\x89PNG")

    # Delete textbook
    del_res = client.delete(f"/api/v1/library/textbooks/{book_id}", headers=admin_headers)
    assert del_res.status_code == 204
