"""Buyer requirements and seller quotations

Revision ID: rfq001
Revises: commerce003
Create Date: 2026-12-05
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "rfq001"
down_revision: Union[str, None] = "commerce003"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "requirements",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("number", sa.String(24), nullable=False),
        sa.Column("customer_id", sa.String(36), nullable=False),
        sa.Column("category_id", sa.String(36), nullable=True),
        sa.Column("title", sa.String(180), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit", sa.String(30), nullable=False),
        sa.Column("budget_min_paise", sa.Integer(), nullable=True),
        sa.Column("budget_max_paise", sa.Integer(), nullable=True),
        sa.Column("delivery_city", sa.String(80), nullable=False),
        sa.Column("delivery_pincode", sa.String(10), nullable=False),
        sa.Column("needed_by", sa.DateTime(timezone=True), nullable=True),
        sa.Column("contact_name", sa.String(120), nullable=False),
        sa.Column("contact_email", sa.String(255), nullable=False),
        sa.Column("contact_phone", sa.String(20), nullable=False),
        sa.Column("company_name", sa.String(160), nullable=False),
        sa.Column("gstin", sa.String(15), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("quote_count", sa.Integer(), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["customer_id"], ["users.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["category_id"], ["categories.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("number"),
    )
    op.create_index("ix_requirements_number", "requirements", ["number"])
    op.create_index("ix_requirements_customer", "requirements", ["customer_id", "created_at"])
    op.create_index(
        "ix_requirements_status_category_city",
        "requirements",
        ["status", "category_id", "delivery_city"],
    )

    op.create_table(
        "requirement_quotes",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("requirement_id", sa.String(36), nullable=False),
        sa.Column("seller_id", sa.String(36), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("unit_price_paise", sa.Integer(), nullable=False),
        sa.Column("subtotal_paise", sa.Integer(), nullable=False),
        sa.Column("tax_paise", sa.Integer(), nullable=False),
        sa.Column("shipping_paise", sa.Integer(), nullable=False),
        sa.Column("total_paise", sa.Integer(), nullable=False),
        sa.Column("delivery_days", sa.Integer(), nullable=False),
        sa.Column("valid_until", sa.DateTime(timezone=True), nullable=True),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["requirement_id"], ["requirements.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["seller_id"], ["sellers.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("requirement_id", "seller_id", name="uq_requirement_quote_seller"),
    )
    op.create_index("ix_requirement_quotes_requirement", "requirement_quotes", ["requirement_id", "total_paise"])


def downgrade() -> None:
    op.drop_index("ix_requirement_quotes_requirement", table_name="requirement_quotes")
    op.drop_table("requirement_quotes")
    op.drop_index("ix_requirements_status_category_city", table_name="requirements")
    op.drop_index("ix_requirements_customer", table_name="requirements")
    op.drop_index("ix_requirements_number", table_name="requirements")
    op.drop_table("requirements")
