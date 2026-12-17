"""Only an explicitly shared gathering has an invitation."""

import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("meal_events", sa.Column("invite_token", sa.String(), nullable=True))
    op.add_column("meal_events", sa.Column("guest_taboos", sa.JSON(), nullable=True))


def downgrade() -> None:
    # SQLite 3.35+ supports DROP COLUMN without rebuilding the FK target.
    op.drop_column("meal_events", "guest_taboos")
    op.drop_column("meal_events", "invite_token")
