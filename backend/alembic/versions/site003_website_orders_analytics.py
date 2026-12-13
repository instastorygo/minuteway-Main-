"""Website order linkage, login requirement and visitor analytics.

Revision ID: site003
Revises: site002
Create Date: 2026-12-05
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "site003"
down_revision: Union[str, None] = "site002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("seller_websites") as batch:
        batch.add_column(
            sa.Column("require_login", sa.Boolean(), nullable=False, server_default=sa.false())
        )

    with op.batch_alter_table("orders") as batch:
        batch.add_column(
            sa.Column(
                "website_id",
                sa.String(length=36),
                sa.ForeignKey("seller_websites.id", ondelete="SET NULL", name="fk_orders_website_id"),
                nullable=True,
            )
        )
        batch.create_index("ix_orders_website", ["website_id", "placed_at"])

    op.create_table(
        "site_visits",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "website_id",
            sa.String(length=36),
            sa.ForeignKey("seller_websites.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "seller_id",
            sa.String(length=36),
            sa.ForeignKey("sellers.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            sa.String(length=36),
            sa.ForeignKey("users.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("visitor_id", sa.String(length=48), nullable=False, server_default=""),
        sa.Column("event", sa.String(length=30), nullable=False, server_default="view"),
        sa.Column("path", sa.String(length=300), nullable=False, server_default=""),
        sa.Column(
            "product_id",
            sa.String(length=36),
            sa.ForeignKey("products.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("referrer", sa.String(length=400), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_site_visits_website_id", "site_visits", ["website_id"])
    op.create_index(
        "ix_site_visits_site_event",
        "site_visits",
        ["website_id", "event", "created_at"],
    )
    op.create_index(
        "ix_site_visits_visitor",
        "site_visits",
        ["website_id", "visitor_id", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_site_visits_visitor", table_name="site_visits")
    op.drop_index("ix_site_visits_site_event", table_name="site_visits")
    op.drop_index("ix_site_visits_website_id", table_name="site_visits")
    op.drop_table("site_visits")
    with op.batch_alter_table("orders") as batch:
        batch.drop_index("ix_orders_website")
        batch.drop_column("website_id")
    with op.batch_alter_table("seller_websites") as batch:
        batch.drop_column("require_login")
