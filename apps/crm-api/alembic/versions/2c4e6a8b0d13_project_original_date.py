"""Project gets original_date (the date printed on an imported job's papers).

Twin of the NestJS migration
`crm-api-nest/prisma/migrations/20261222000000_project_original_date`.

Revision ID: 2c4e6a8b0d13
Revises: 7b3e9a1c4d20
Create Date: 2026-12-22
"""

from collections.abc import Sequence

import sqlalchemy as sa

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "2c4e6a8b0d13"
down_revision: str | None = "7b3e9a1c4d20"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("project", sa.Column("original_date", sa.Date(), nullable=True))


def downgrade() -> None:
    op.drop_column("project", "original_date")
