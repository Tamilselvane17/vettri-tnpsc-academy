from pathlib import Path
import re
from typing import Optional

from sqlalchemy import text
from sqlalchemy.engine import Engine

from app.core.config import BASE_DIR, Settings
from app.db.base import Base

_REV_RE = re.compile(r'^revision(?:\s*:\s*[^=]+)?\s*=\s*["\']([^"\']+)["\']', re.MULTILINE)
_DOWN_REV_RE = re.compile(
    r'^down_revision(?:\s*:\s*[^=]+)?\s*=\s*(?:["\']([^"\']+)["\']|None)',
    re.MULTILINE,
)


def _detect_alembic_head() -> Optional[str]:
    """Read the single head revision from alembic/versions without importing alembic."""
    versions_dir = BASE_DIR / "alembic" / "versions"
    if not versions_dir.is_dir():
        return None
    revisions: set[str] = set()
    down_revisions: set[str] = set()
    for path in versions_dir.glob("*.py"):
        if path.name.startswith("__"):
            continue
        content = path.read_text(encoding="utf-8")
        rev_match = _REV_RE.search(content)
        if not rev_match:
            continue
        revisions.add(rev_match.group(1))
        down_match = _DOWN_REV_RE.search(content)
        if down_match and down_match.group(1):
            down_revisions.add(down_match.group(1))
    heads = revisions - down_revisions
    if len(heads) == 1:
        return next(iter(heads))
    return None


def _run_alembic_upgrade() -> None:
    from alembic import command
    from alembic.config import Config

    alembic_ini = BASE_DIR / "alembic.ini"
    cfg = Config(str(alembic_ini))
    cfg.set_main_option("script_location", str(BASE_DIR / "alembic"))
    command.upgrade(cfg, "head")


def ensure_db_schema(engine: Engine, settings: Settings) -> None:
    """Ensure schema is up-to-date while avoiding redundant reflection or alembic subprocesses."""
    head_rev = _detect_alembic_head()
    current_rev: Optional[str] = None
    has_alembic_table = False

    try:
        with engine.connect() as conn:
            row = conn.execute(text("SELECT version_num FROM alembic_version LIMIT 1")).first()
            has_alembic_table = True
            current_rev = row[0] if row else None
    except Exception:
        has_alembic_table = False

    if has_alembic_table:
        if head_rev and current_rev == head_rev:
            return
        _run_alembic_upgrade()
        return

    if settings.is_production and (BASE_DIR / "alembic.ini").is_file():
        _run_alembic_upgrade()
        return

    Base.metadata.create_all(bind=engine)
