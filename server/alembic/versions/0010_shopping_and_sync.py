"""Keep shopping calculations and a lightweight change cursor for the owner."""

from alembic import op
import sqlalchemy as sa

revision = "0010"
down_revision = "0009"
branch_labels = None
depends_on = None

# Only workspace data. Polling touches the auth session and must never
# invalidate the cursor itself. Triggers also cover bulk SQL and guest orders.
TABLES = (
    "recipes", "recipe_tags", "meal_events", "fridge_items", "shopping_items",
    "kitchen_settings", "planner_lists", "planner_tasks", "planner_habits",
)
OPERATIONS = ("INSERT", "UPDATE", "DELETE")


def upgrade() -> None:
    op.add_column("shopping_items", sa.Column("plan", sa.JSON(), nullable=True))
    op.create_table("space_revision", sa.Column("value", sa.Integer(), nullable=False))
    op.execute("INSERT INTO space_revision VALUES (1)")
    for table in TABLES:
        for action in OPERATIONS:
            op.execute(f"""
                CREATE TRIGGER track_{table}_{action} AFTER {action} ON {table}
                BEGIN UPDATE space_revision SET value = value + 1; END
            """)


def downgrade() -> None:
    for table in TABLES:
        for action in OPERATIONS:
            op.execute(f"DROP TRIGGER track_{table}_{action}")
    op.drop_table("space_revision")
    op.drop_column("shopping_items", "plan")
