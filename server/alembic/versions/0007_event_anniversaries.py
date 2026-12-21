"""Store the recurrence calendar on an anniversary's original event."""

from alembic import op
import sqlalchemy as sa

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("planner_tasks", sa.Column("anniversary", sa.String(), nullable=True))


def downgrade() -> None:
    op.drop_column("planner_tasks", "anniversary")
