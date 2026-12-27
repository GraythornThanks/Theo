"""Private notes participate in the workspace change cursor."""

from alembic import op
import sqlalchemy as sa

revision = "0011"
down_revision = "0010"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "notes",
        sa.Column("user_id", sa.String(), sa.ForeignKey("users.id"), primary_key=True),
        sa.Column("id", sa.String(), primary_key=True),
        sa.Column("text", sa.String(), nullable=False),
        sa.Column("images", sa.JSON(), nullable=False),
        sa.Column("tags", sa.JSON(), nullable=False),
        sa.Column("pinned", sa.Boolean(), nullable=False),
        sa.Column("item", sa.JSON()),
        sa.Column("created_at", sa.String(), nullable=False),
        sa.Column("updated_at", sa.String(), nullable=False),
        sa.Column("version", sa.String(), nullable=False),
    )
    for action in ("INSERT", "UPDATE", "DELETE"):
        op.execute(f"""
            CREATE TRIGGER track_notes_{action} AFTER {action} ON notes
            BEGIN UPDATE space_revision SET value = value + 1; END
        """)


def downgrade() -> None:
    op.drop_table("notes")
