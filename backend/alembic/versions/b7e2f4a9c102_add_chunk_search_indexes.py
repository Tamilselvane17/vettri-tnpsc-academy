"""add_chunk_search_indexes

Revision ID: b7e2f4a9c102
Revises: dab3e7e61c35
Create Date: 2026-12-19 00:20:00.000000

"""
from typing import Sequence, Union

from alembic import op


revision: str = "b7e2f4a9c102"
down_revision: Union[str, None] = "dab3e7e61c35"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    # Full-text GIN index works on all PostgreSQL instances without superuser privileges
    op.execute(
        "CREATE INDEX IF NOT EXISTS ix_document_chunks_content_fts "
        "ON document_chunks USING gin (to_tsvector('simple', content_text))"
    )
    # Trigram GIN index accelerates ILIKE '%...%' queries when pg_trgm extension is allowed
    op.execute(
        """
        DO $$
        BEGIN
            CREATE EXTENSION IF NOT EXISTS pg_trgm;
            CREATE INDEX IF NOT EXISTS ix_document_chunks_content_trgm
                ON document_chunks USING gin (content_text gin_trgm_ops);
        EXCEPTION
            WHEN OTHERS THEN
                NULL;
        END $$;
        """
    )


def downgrade() -> None:
    bind = op.get_bind()
    if bind.dialect.name != "postgresql":
        return

    op.execute("DROP INDEX IF EXISTS ix_document_chunks_content_trgm")
    op.execute("DROP INDEX IF EXISTS ix_document_chunks_content_fts")
