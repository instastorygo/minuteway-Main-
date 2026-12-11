"""Seller website checkout links and buyer reviews.

Revision ID: site002
Revises: b2b001
Create Date: 2026-12-05
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "site002"
down_revision: Union[str, None] = "b2b001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("seller_websites") as batch:
        batch.add_column(sa.Column("checkout_url", sa.String(length=400), nullable=False, server_default=""))
        batch.add_column(
            sa.Column(
                "checkout_label",
                sa.String(length=60),
                nullable=False,
                server_default="Buy on seller website",
            )
        )
        batch.add_column(sa.Column("show_reviews", sa.Boolean(), nullable=False, server_default=sa.true()))

    op.create_table(
        "site_reviews",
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
            "order_id",
            sa.String(length=36),
            sa.ForeignKey("orders.id", ondelete="SET NULL"),
            nullable=True,
        ),
        sa.Column("customer_name", sa.String(length=120), nullable=False, server_default=""),
        sa.Column("rating", sa.Integer(), nullable=False, server_default="5"),
        sa.Column("title", sa.String(length=160), nullable=False, server_default=""),
        sa.Column("body", sa.Text(), nullable=False, server_default=""),
        sa.Column("is_verified", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("status", sa.String(length=20), nullable=False, server_default="published"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("order_id", name="uq_site_review_order"),
    )
    op.create_index("ix_site_reviews_website_id", "site_reviews", ["website_id"])
    op.create_index(
        "ix_site_reviews_site_status",
        "site_reviews",
        ["website_id", "status", "created_at"],
    )


def downgrade() -> None:
    op.drop_index("ix_site_reviews_site_status", table_name="site_reviews")
    op.drop_index("ix_site_reviews_website_id", table_name="site_reviews")
    op.drop_table("site_reviews")
    with op.batch_alter_table("seller_websites") as batch:
        batch.drop_column("show_reviews")
        batch.drop_column("checkout_label")
        batch.drop_column("checkout_url")
