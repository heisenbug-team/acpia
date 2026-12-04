"""global_tenancy_forensics_notifications

Revision ID: b8c9d0e1f2a3
Revises: f4a7b8e1f797
Create Date: 2026-12-04 20:45:00.000000

"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "b8c9d0e1f2a3"
down_revision: Union[str, None] = "f4a7b8e1f797"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    for stmt in (
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS jurisdiction_code VARCHAR(16) NOT NULL DEFAULT 'GLOBAL'",
        "ALTER TABLE users ADD COLUMN IF NOT EXISTS agency VARCHAR",
        "ALTER TABLE cases ADD COLUMN IF NOT EXISTS module VARCHAR NOT NULL DEFAULT 'guard'",
        "ALTER TABLE cases ADD COLUMN IF NOT EXISTS jurisdiction_code VARCHAR(16) NOT NULL DEFAULT 'GLOBAL'",
        "ALTER TABLE cases ADD COLUMN IF NOT EXISTS shared_with JSONB NOT NULL DEFAULT '[]'::jsonb",
        "ALTER TABLE evidence ADD COLUMN IF NOT EXISTS source_timezone VARCHAR(64) DEFAULT 'UTC'",
        "ALTER TABLE evidence ADD COLUMN IF NOT EXISTS forensics JSONB NOT NULL DEFAULT '{}'::jsonb",
        "ALTER TABLE conversations ADD COLUMN IF NOT EXISTS source_timezone VARCHAR(64) DEFAULT 'UTC'",
        "ALTER TABLE conversations ADD COLUMN IF NOT EXISTS module VARCHAR(16) DEFAULT 'guard'",
        "ALTER TABLE conversations ADD COLUMN IF NOT EXISTS dominant_language VARCHAR(32)",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS source_timezone VARCHAR(64) DEFAULT 'UTC'",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS language_tags JSONB NOT NULL DEFAULT '[]'::jsonb",
        "ALTER TABLE sealed_reports ADD COLUMN IF NOT EXISTS source_timezone VARCHAR(64) DEFAULT 'UTC'",
        "ALTER TABLE sealed_reports ADD COLUMN IF NOT EXISTS jurisdiction_code VARCHAR(16) DEFAULT 'GLOBAL'",
        "ALTER TABLE sealed_reports ADD COLUMN IF NOT EXISTS module VARCHAR(16) DEFAULT 'guard'",
        "ALTER TABLE sealed_reports ADD COLUMN IF NOT EXISTS contact_phone VARCHAR",
        "CREATE INDEX IF NOT EXISTS ix_cases_jurisdiction ON cases (jurisdiction_code)",
        "CREATE INDEX IF NOT EXISTS ix_sealed_reports_jurisdiction ON sealed_reports (jurisdiction_code)",
    ):
        op.execute(stmt)


def downgrade() -> None:
    pass
