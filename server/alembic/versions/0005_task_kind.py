"""Distinguish informational calendar events from actionable tasks."""

from alembic import op
import sqlalchemy as sa

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("planner_tasks", sa.Column("kind", sa.String(), nullable=False, server_default="todo"))


def downgrade() -> None:
    op.drop_column("planner_tasks", "kind")
