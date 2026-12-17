"""Keep partial progress and deduplicate habit writes across devices."""

import sqlalchemy as sa
from alembic import op

revision = "0004"
down_revision = "0003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("planner_habits", sa.Column("before_fill", sa.JSON(), nullable=True))
    op.create_table(
        "planner_habit_operations",
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("habit_id", sa.String(), nullable=False),
        sa.Column("operation_id", sa.String(), nullable=False),
        sa.Column("is_delete", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("user_id", "habit_id", "operation_id"),
    )


def downgrade() -> None:
    op.drop_table("planner_habit_operations")
    op.drop_column("planner_habits", "before_fill")
