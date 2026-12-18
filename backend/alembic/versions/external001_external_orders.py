"""external supplier checkout referrals and events

Revision ID: external001
Revises: site004
Create Date: 2026-12-10
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "external001"
down_revision: Union[str, None] = "site004"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        "external_checkout_referrals",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column("code", sa.String(length=40), nullable=False, unique=True),
        sa.Column("seller_id", sa.String(length=36), sa.ForeignKey("sellers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("website_id", sa.String(length=36), sa.ForeignKey("seller_websites.id", ondelete="SET NULL")),
        sa.Column("product_id", sa.String(length=36), sa.ForeignKey("products.id", ondelete="SET NULL")),
        sa.Column("customer_user_id", sa.String(length=36), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("order_id", sa.String(length=36), sa.ForeignKey("orders.id", ondelete="SET NULL")),
        sa.Column("checkout_mode", sa.String(length=20), nullable=False),
        sa.Column("checkout_label", sa.String(length=60), nullable=False),
        sa.Column("destination_url", sa.String(length=1200), nullable=False),
        sa.Column("product_name", sa.String(length=180), nullable=False),
        sa.Column("quantity", sa.Integer(), nullable=False),
        sa.Column("variant_name", sa.String(length=120), nullable=False),
        sa.Column("total_paise", sa.Integer(), nullable=False),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("status", sa.String(length=30), nullable=False),
        sa.Column("payment_status", sa.String(length=20), nullable=False),
        sa.Column("supplier_order_id", sa.String(length=120), nullable=False),
        sa.Column("last_event_at", sa.DateTime(timezone=True)),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("meta", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_external_referrals_seller", "external_checkout_referrals", ["seller_id", "created_at"])
    op.create_index("ix_external_referrals_order", "external_checkout_referrals", ["order_id"])

    op.create_table(
        "external_order_events",
        sa.Column("id", sa.String(length=36), primary_key=True),
        sa.Column(
            "referral_id",
            sa.String(length=36),
            sa.ForeignKey("external_checkout_referrals.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("event_key", sa.String(length=255), nullable=False, unique=True),
        sa.Column("event_type", sa.String(length=40), nullable=False),
        sa.Column("supplier_order_id", sa.String(length=120), nullable=False),
        sa.Column("order_status", sa.String(length=30), nullable=False),
        sa.Column("payment_status", sa.String(length=20), nullable=False),
        sa.Column("total_paise", sa.Integer()),
        sa.Column("currency", sa.String(length=3), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("signature_verified", sa.Boolean(), nullable=False),
        sa.Column("payload", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_external_events_referral", "external_order_events", ["referral_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_external_events_referral", table_name="external_order_events")
    op.drop_table("external_order_events")
    op.drop_index("ix_external_referrals_order", table_name="external_checkout_referrals")
    op.drop_index("ix_external_referrals_seller", table_name="external_checkout_referrals")
    op.drop_table("external_checkout_referrals")
