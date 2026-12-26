from contextlib import asynccontextmanager
import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.v1 import admin, analytics, auth, dashboard, health, learning, library, mock_tests, practice, questions
from app.core.config import get_settings
from app.core.limiter import limiter
from app.db.migrate import ensure_db_schema
from app.db.seed import seed_default_accounts
from app.db.session import SessionLocal, engine
from app.db.starter_bank import ensure_starter_question_bank
import app.models  # noqa: F401

settings = get_settings()
logger = logging.getLogger("tnpsc.security")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    active_settings = get_settings()
    active_settings.validate_production_security()
    active_settings.resolved_storage_root.mkdir(parents=True, exist_ok=True)
    (active_settings.resolved_storage_root / "textbooks").mkdir(parents=True, exist_ok=True)
    (active_settings.resolved_storage_root / "question_papers").mkdir(parents=True, exist_ok=True)
    (active_settings.resolved_storage_root / "backups").mkdir(parents=True, exist_ok=True)

    ensure_db_schema(engine, active_settings)
    with SessionLocal() as db:
        seed_default_accounts(db)
        if active_settings.is_production:
            ensure_starter_question_bank(db)
    yield


def create_app() -> FastAPI:
    active_settings = get_settings()
    is_prod = active_settings.is_production
    app = FastAPI(
        title=active_settings.APP_NAME,
        description="படி | பயிற்சி செய் | முன்னேறு | வெற்றி பெறு — AI-Powered TNPSC Tamil Learning Platform",
        version="1.0.0",
        lifespan=lifespan,
        docs_url=None if is_prod else "/docs",
        redoc_url=None if is_prod else "/redoc",
        openapi_url=None if is_prod else "/openapi.json",
    )

    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    allowed_origins = list(dict.fromkeys([
        *active_settings.CORS_ORIGINS,
        "https://vettri-tnpsc-academy.pages.dev",
    ]))
    cors_connect = " ".join(o for o in allowed_origins if o.startswith("http"))
    csp_policy = (
        "default-src 'self'; "
        "script-src 'self'; "
        "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; "
        "font-src 'self' https://fonts.gstatic.com data:; "
        "img-src 'self' data: blob:; "
        "media-src 'self' blob:; "
        f"connect-src 'self' {cors_connect}; "
        "frame-src 'self' blob:; "
        "object-src 'self' blob:; "
        "base-uri 'self'; "
        "form-action 'self'; "
        "frame-ancestors 'self'"
    ).strip()

    @app.middleware("http")
    async def add_security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        response.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        response.headers.setdefault("Content-Security-Policy", csp_policy)
        if is_prod:
            response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return response

    app.add_middleware(GZipMiddleware, minimum_size=500)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=allowed_origins,
        allow_origin_regex=r"^https://([a-zA-Z0-9-]+\.)?vettri-tnpsc-academy\.pages\.dev$",
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type"],
    )

    app.include_router(health.router, prefix=active_settings.API_V1_PREFIX)
    app.include_router(auth.router, prefix=active_settings.API_V1_PREFIX)
    app.include_router(dashboard.router, prefix=active_settings.API_V1_PREFIX)
    app.include_router(library.router, prefix=active_settings.API_V1_PREFIX)
    app.include_router(questions.router, prefix=active_settings.API_V1_PREFIX)
    app.include_router(practice.router, prefix=active_settings.API_V1_PREFIX)
    app.include_router(mock_tests.router, prefix=active_settings.API_V1_PREFIX)
    app.include_router(analytics.router, prefix=active_settings.API_V1_PREFIX)
    app.include_router(learning.router, prefix=active_settings.API_V1_PREFIX)
    app.include_router(admin.router, prefix=active_settings.API_V1_PREFIX)

    dist_dir = Path(active_settings.FRONTEND_DIST_DIR)
    if dist_dir.is_dir() and (dist_dir / "index.html").is_file():
        class CachedStaticFiles(StaticFiles):
            async def get_response(self, path: str, scope):
                response = await super().get_response(path, scope)
                if response.status_code == 200:
                    response.headers.setdefault("Cache-Control", "public, max-age=31536000, immutable")
                return response

        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", CachedStaticFiles(directory=str(assets_dir)), name="frontend-assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (dist_dir / full_path).resolve()
            if full_path and candidate.is_file() and candidate.is_relative_to(dist_dir.resolve()):
                headers = (
                    {"Cache-Control": "public, max-age=86400"}
                    if full_path.startswith(("pdfs/", "sounds/"))
                    else None
                )
                return FileResponse(candidate, headers=headers)
            return FileResponse(
                dist_dir / "index.html",
                headers={"Cache-Control": "no-cache, no-store, must-revalidate"},
            )

    return app


app = create_app()
