"""Keep a recipe's private learning references through drafting and publication."""

from alembic import op
import sqlalchemy as sa

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("recipes", sa.Column("idea", sa.JSON(), nullable=True))


def downgrade() -> None:
    op.drop_column("recipes", "idea")
