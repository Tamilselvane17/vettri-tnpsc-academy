from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from slowapi import _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded

from app.api.v1 import admin, analytics, auth, dashboard, health, learning, library, mock_tests, practice, questions
from app.core.config import get_settings
from app.core.limiter import limiter
from app.db.base import Base
from app.db.seed import seed_default_accounts
from app.db.session import SessionLocal, engine
import app.models  # noqa: F401

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    settings.resolved_storage_root.mkdir(parents=True, exist_ok=True)
    (settings.resolved_storage_root / "textbooks").mkdir(parents=True, exist_ok=True)
    (settings.resolved_storage_root / "question_papers").mkdir(parents=True, exist_ok=True)
    (settings.resolved_storage_root / "backups").mkdir(parents=True, exist_ok=True)

    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_default_accounts(db)
    yield


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        description="படி | பயிற்சி செய் | முன்னேறு | வெற்றி பெறு — AI-Powered TNPSC Tamil Learning Platform",
        version="1.0.0",
        lifespan=lifespan,
    )

    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    app.include_router(health.router, prefix=settings.API_V1_PREFIX)
    app.include_router(auth.router, prefix=settings.API_V1_PREFIX)
    app.include_router(dashboard.router, prefix=settings.API_V1_PREFIX)
    app.include_router(library.router, prefix=settings.API_V1_PREFIX)
    app.include_router(questions.router, prefix=settings.API_V1_PREFIX)
    app.include_router(practice.router, prefix=settings.API_V1_PREFIX)
    app.include_router(mock_tests.router, prefix=settings.API_V1_PREFIX)
    app.include_router(analytics.router, prefix=settings.API_V1_PREFIX)
    app.include_router(learning.router, prefix=settings.API_V1_PREFIX)
    app.include_router(admin.router, prefix=settings.API_V1_PREFIX)

    dist_dir = Path(settings.FRONTEND_DIST_DIR)
    if dist_dir.is_dir() and (dist_dir / "index.html").is_file():
        assets_dir = dist_dir / "assets"
        if assets_dir.is_dir():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="frontend-assets")

        @app.get("/{full_path:path}", include_in_schema=False)
        def serve_spa(full_path: str):
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="Not found")
            candidate = (dist_dir / full_path).resolve()
            if full_path and candidate.is_file() and candidate.is_relative_to(dist_dir.resolve()):
                return FileResponse(candidate)
            return FileResponse(dist_dir / "index.html")

    return app


app = create_app()
