"""Distinguish birthdays and support multiple reminder days on annual events."""

from alembic import op
import sqlalchemy as sa

revision = "0012"
down_revision = "0011"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("planner_tasks", sa.Column("anniversary_kind", sa.String(), nullable=True))
    op.add_column("planner_tasks", sa.Column("reminder_days", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("planner_tasks", "reminder_days")
    op.drop_column("planner_tasks", "anniversary_kind")
