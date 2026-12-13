"""app marketplace, extensions and trust ledger

Revision ID: apps001
Revises: site004
Create Date: 2026-12-05
"""
from typing import Union

import sqlalchemy as sa
from alembic import op

revision: str = "apps001"
down_revision: Union[str, None] = "site004"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("apps", sa.Column("app_type", sa.String(30), nullable=False, server_default="integration"))
    op.add_column("apps", sa.Column("pricing_model", sa.String(20), nullable=False, server_default="free"))
    op.add_column("apps", sa.Column("price_paise", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("apps", sa.Column("currency", sa.String(3), nullable=False, server_default="INR"))
    op.add_column("apps", sa.Column("trial_days", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("apps", sa.Column("version", sa.String(20), nullable=False, server_default="1.0.0"))
    op.add_column("apps", sa.Column("config_schema", sa.JSON(), nullable=False, server_default=sa.text("'{}'")))
    op.add_column("apps", sa.Column("default_config", sa.JSON(), nullable=False, server_default=sa.text("'{}'")))
    op.add_column("apps", sa.Column("extension_slots", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))
    op.add_column("apps", sa.Column("compatibility", sa.JSON(), nullable=False, server_default=sa.text("'{}'")))
    op.add_column("apps", sa.Column("benefits", sa.JSON(), nullable=False, server_default=sa.text("'[]'")))
    op.add_column("apps", sa.Column("permissions_explained", sa.JSON(), nullable=False, server_default=sa.text("'{}'")))
    op.add_column("apps", sa.Column("docs_url", sa.String(300), nullable=False, server_default=""))
    op.add_column("apps", sa.Column("support_email", sa.String(255), nullable=False, server_default=""))
    op.add_column("apps", sa.Column("is_builtin", sa.Boolean(), nullable=False, server_default=sa.false()))

    op.add_column("app_installations", sa.Column("enabled", sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column("app_installations", sa.Column("config", sa.JSON(), nullable=False, server_default=sa.text("'{}'")))
    op.add_column("app_installations", sa.Column("installed_version", sa.String(20), nullable=False, server_default=""))
    op.add_column("app_installations", sa.Column("subscription_status", sa.String(20), nullable=False, server_default="active"))
    op.add_column("app_installations", sa.Column("trial_ends_at", sa.DateTime(timezone=True)))
    op.add_column("app_installations", sa.Column("last_error", sa.Text(), nullable=False, server_default=""))
    op.add_column("app_installations", sa.Column("last_error_at", sa.DateTime(timezone=True)))
    op.add_column("app_installations", sa.Column("last_event_at", sa.DateTime(timezone=True)))
    op.add_column("app_installations", sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()))

    op.add_column("orders", sa.Column("app_fee_paise", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("orders", sa.Column("app_extensions", sa.JSON(), nullable=False, server_default=sa.text("'{}'")))
    op.add_column("orders", sa.Column("verification_code", sa.String(12), nullable=False, server_default=""))
    op.add_column("orders", sa.Column("verification_status", sa.String(20), nullable=False, server_default="not_required"))

    op.create_table(
        "app_events",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("app_id", sa.String(36), sa.ForeignKey("apps.id", ondelete="CASCADE"), nullable=False),
        sa.Column("seller_id", sa.String(36), sa.ForeignKey("sellers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("installation_id", sa.String(36), sa.ForeignKey("app_installations.id", ondelete="SET NULL")),
        sa.Column("event_type", sa.String(40), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="ok"),
        sa.Column("message", sa.Text(), nullable=False, server_default=""),
        sa.Column("payload", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_app_events_seller", "app_events", ["seller_id", "created_at"])

    op.create_table(
        "seller_app_profiles",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("seller_id", sa.String(36), sa.ForeignKey("sellers.id", ondelete="CASCADE"), unique=True, nullable=False),
        sa.Column("business_category", sa.String(120), nullable=False, server_default=""),
        sa.Column("target_segments", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
        sa.Column("sales_channels", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
        sa.Column("goals", sa.JSON(), nullable=False, server_default=sa.text("'[]'")),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )

    op.create_table(
        "trust_records",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("public_id", sa.String(48), unique=True, nullable=False, index=True),
        sa.Column("seller_id", sa.String(36), sa.ForeignKey("sellers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("subject_type", sa.String(30), nullable=False),
        sa.Column("subject_id", sa.String(64), nullable=False),
        sa.Column("event_type", sa.String(60), nullable=False),
        sa.Column("status", sa.String(20), nullable=False, server_default="pending"),
        sa.Column("title", sa.String(160), nullable=False, server_default=""),
        sa.Column("summary", sa.Text(), nullable=False, server_default=""),
        sa.Column("evidence", sa.JSON(), nullable=False, server_default=sa.text("'{}'")),
        sa.Column("payload_hash", sa.String(64), nullable=False, server_default=""),
        sa.Column("created_by", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("verified_at", sa.DateTime(timezone=True)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )
    op.create_index("ix_trust_subject", "trust_records", ["subject_type", "subject_id", "created_at"])
    op.create_index("ix_trust_seller", "trust_records", ["seller_id", "created_at"])

    op.create_table(
        "warranty_registrations",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("public_id", sa.String(48), unique=True, nullable=False, index=True),
        sa.Column("seller_id", sa.String(36), sa.ForeignKey("sellers.id", ondelete="CASCADE"), nullable=False),
        sa.Column("order_id", sa.String(36), sa.ForeignKey("orders.id", ondelete="CASCADE"), nullable=False),
        sa.Column("order_item_id", sa.String(36), sa.ForeignKey("order_items.id", ondelete="SET NULL")),
        sa.Column("product_id", sa.String(36), sa.ForeignKey("products.id", ondelete="SET NULL")),
        sa.Column("customer_user_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("serial_number", sa.String(120), nullable=False, server_default=""),
        sa.Column("status", sa.String(20), nullable=False, server_default="active"),
        sa.Column("purchased_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("expires_at", sa.DateTime(timezone=True)),
        sa.Column("notes", sa.Text(), nullable=False, server_default=""),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.UniqueConstraint("order_item_id", name="uq_warranty_order_item"),
    )
    op.create_index("ix_warranty_order", "warranty_registrations", ["order_id"])
    op.create_index("ix_warranty_seller", "warranty_registrations", ["seller_id", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_warranty_seller", table_name="warranty_registrations")
    op.drop_index("ix_warranty_order", table_name="warranty_registrations")
    op.drop_table("warranty_registrations")
    op.drop_index("ix_trust_seller", table_name="trust_records")
    op.drop_index("ix_trust_subject", table_name="trust_records")
    op.drop_table("trust_records")
    op.drop_table("seller_app_profiles")
    op.drop_index("ix_app_events_seller", table_name="app_events")
    op.drop_table("app_events")
    for column in (
        "verification_status", "verification_code", "app_extensions", "app_fee_paise",
    ):
        op.drop_column("orders", column)
    for column in (
        "updated_at", "last_event_at", "last_error_at", "last_error", "trial_ends_at",
        "subscription_status", "installed_version", "config", "enabled",
    ):
        op.drop_column("app_installations", column)
    for column in (
        "is_builtin", "support_email", "docs_url", "permissions_explained", "benefits",
        "compatibility", "extension_slots", "default_config", "config_schema", "version",
        "trial_days", "currency", "price_paise", "pricing_model", "app_type",
    ):
        op.drop_column("apps", column)
