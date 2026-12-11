"""Optional seller websites / storefronts

Revision ID: sellerweb001
Revises: b2b2c001
Create Date: 2026-12-05
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "sellerweb001"
down_revision: Union[str, None] = "b2b2c001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "seller_websites",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("seller_id", sa.String(36), nullable=False),
        sa.Column("name", sa.String(160), nullable=False),
        sa.Column("slug", sa.String(100), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("mode", sa.String(20), nullable=False),
        sa.Column("external_url", sa.String(400), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("logo_path", sa.String(400), nullable=False),
        sa.Column("banner_path", sa.String(400), nullable=False),
        sa.Column("contact_phone", sa.String(20), nullable=False),
        sa.Column("contact_email", sa.String(255), nullable=False),
        sa.Column("theme", sa.JSON(), nullable=False),
        sa.Column("seo", sa.JSON(), nullable=False),
        sa.Column("homepage", sa.JSON(), nullable=False),
        sa.Column("published_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["seller_id"], ["sellers.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("seller_id"),
        sa.UniqueConstraint("slug"),
    )
    op.create_index("ix_seller_websites_seller_id", "seller_websites", ["seller_id"])
    op.create_index("ix_seller_websites_slug", "seller_websites", ["slug"])


def downgrade() -> None:
    op.drop_index("ix_seller_websites_slug", table_name="seller_websites")
    op.drop_index("ix_seller_websites_seller_id", table_name="seller_websites")
    op.drop_table("seller_websites")
