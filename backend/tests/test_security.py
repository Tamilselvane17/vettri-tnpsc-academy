import os
from pathlib import Path
import tempfile
import time

from fastapi.testclient import TestClient
import pytest

_tmp_dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
os.environ["STORAGE_ROOT"] = _tmp_dir.name
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp_dir.name, 'test_security.db').as_posix()}"
os.environ["ENVIRONMENT"] = "development"

from app.core.config import Settings  # noqa: E402
from app.core.limiter import limiter  # noqa: E402
from app.core.security import _totp_at  # noqa: E402
from app.db.session import engine  # noqa: E402
from app.main import app, create_app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()
    _tmp_dir.cleanup()


def test_security_headers_present(client):
    res = client.get("/api/v1/health")
    assert res.status_code == 200
    assert res.headers["x-content-type-options"] == "nosniff"
    assert res.headers["x-frame-options"] == "SAMEORIGIN"
    assert res.headers["referrer-policy"] == "strict-origin-when-cross-origin"
    assert "frame-ancestors 'self'" in res.headers["content-security-policy"]
    assert "camera=()" in res.headers["permissions-policy"]


def test_production_rejects_default_secret_key_and_hides_docs(monkeypatch):
    bad_prod = Settings(ENVIRONMENT="production")
    with pytest.raises(RuntimeError, match="SECRET_KEY"):
        bad_prod.validate_production_security()

    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("SECRET_KEY", "x" * 40)
    from app.core import config as cfg_mod

    cfg_mod.get_settings.cache_clear()
    try:
        prod_app = create_app()
        assert prod_app.docs_url is None
        assert prod_app.openapi_url is None
    finally:
        cfg_mod.get_settings.cache_clear()


def test_weak_password_rejected_on_register(client):
    res = client.post(
        "/api/v1/auth/register",
        headers={"X-Forwarded-For": "198.51.100.10"},
        json={
            "full_name": "Weak User",
            "email": "weak@example.com",
            "password": "password123",
        },
    )
    assert res.status_code == 422


def test_account_lockout_and_token_revocation(client):
    limiter.reset()
    reg = client.post(
        "/api/v1/auth/register",
        headers={"X-Forwarded-For": "198.51.100.11"},
        json={
            "full_name": "Lockout Tester",
            "email": "lockout@example.com",
            "password": "StrongPass@123",
        },
    )
    assert reg.status_code == 201
    access_token = reg.json()["access_token"]
    refresh_token = reg.json()["refresh_token"]

    # Logout must revoke both access and refresh tokens via token_version
    out = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {access_token}", "X-Forwarded-For": "198.51.100.11"},
    )
    assert out.status_code == 200
    assert client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access_token}"}).status_code == 401
    assert client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token}).status_code == 401

    # 5 failed attempts from distinct proxy IPs trigger account lockout
    for idx in range(5):
        bad = client.post(
            "/api/v1/auth/login",
            headers={"CF-Connecting-IP": f"198.51.100.{20 + idx}"},
            json={"email": "lockout@example.com", "password": "WrongPassword@9"},
        )
        assert bad.status_code == 401

    locked = client.post(
        "/api/v1/auth/login",
        headers={"CF-Connecting-IP": "198.51.100.30"},
        json={"email": "lockout@example.com", "password": "StrongPass@123"},
    )
    assert locked.status_code == 429


def test_admin_2fa_setup_login_and_disable(client):
    limiter.reset()
    login_res = client.post(
        "/api/v1/auth/login",
        headers={"X-Forwarded-For": "198.51.100.40"},
        json={"email": "admin@tamiltnpsc.academy", "password": "Admin@12345"},
    )
    assert login_res.status_code == 200
    token = login_res.json()["access_token"]

    setup_res = client.post(
        "/api/v1/auth/2fa/setup",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert setup_res.status_code == 200
    secret = setup_res.json()["secret"]

    otp = _totp_at(secret, int(time.time() // 30))
    enable_res = client.post(
        "/api/v1/auth/2fa/enable",
        headers={"Authorization": f"Bearer {token}"},
        json={"otp_code": otp},
    )
    assert enable_res.status_code == 200

    # Login without OTP must be rejected with X-2FA-Required
    no_otp = client.post(
        "/api/v1/auth/login",
        headers={"X-Forwarded-For": "198.51.100.41"},
        json={"email": "admin@tamiltnpsc.academy", "password": "Admin@12345"},
    )
    assert no_otp.status_code == 403
    assert no_otp.headers.get("x-2fa-required") == "true"

    # Login with valid OTP succeeds
    valid_otp = _totp_at(secret, int(time.time() // 30))
    with_otp = client.post(
        "/api/v1/auth/login",
        headers={"X-Forwarded-For": "198.51.100.42"},
        json={"email": "admin@tamiltnpsc.academy", "password": "Admin@12345", "otp_code": valid_otp},
    )
    assert with_otp.status_code == 200
    new_token = with_otp.json()["access_token"]

    # Disable 2FA cleanly
    disable_res = client.post(
        "/api/v1/auth/2fa/disable",
        headers={"Authorization": f"Bearer {new_token}"},
        json={"current_password": "Admin@12345", "otp_code": valid_otp},
    )
    assert disable_res.status_code == 200


def test_alembic_head_detection_and_schema_fast_path():
    from sqlalchemy import create_engine, text
    from app.core.config import Settings
    from app.db.migrate import _detect_alembic_head, ensure_db_schema

    head = _detect_alembic_head()
    assert head == "c4d9e8f1a203"

    mem_engine = create_engine("sqlite:///:memory:")
    with mem_engine.begin() as conn:
        conn.execute(text("CREATE TABLE alembic_version (version_num VARCHAR(32) NOT NULL)"))
        conn.execute(text("INSERT INTO alembic_version (version_num) VALUES (:v)"), {"v": head})

    # Must return immediately without running alembic or failing on in-memory DB
    ensure_db_schema(mem_engine, Settings(ENVIRONMENT="production", SECRET_KEY="x" * 32))
    mem_engine.dispose()


def test_gzip_and_cached_frontend_assets(client):
    res = client.get("/", headers={"Accept-Encoding": "gzip"})
    assert res.status_code == 200
    assert res.headers.get("cache-control") == "no-cache, no-store, must-revalidate"

    assets_dir = Path(__file__).resolve().parents[2] / "frontend" / "dist" / "assets"
    js_files = list(assets_dir.glob("index-*.js"))
    if js_files:
        asset_res = client.get(f"/assets/{js_files[0].name}", headers={"Accept-Encoding": "gzip"})
        assert asset_res.status_code == 200
        assert asset_res.headers.get("cache-control") == "public, max-age=31536000, immutable"


def test_pages_dev_cors_preflight_allowed(client):
    res = client.options(
        "/api/v1/auth/register",
        headers={
            "Origin": "https://vettri-tnpsc-academy.pages.dev",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert res.status_code == 200
    assert res.headers.get("access-control-allow-origin") == "https://vettri-tnpsc-academy.pages.dev"
