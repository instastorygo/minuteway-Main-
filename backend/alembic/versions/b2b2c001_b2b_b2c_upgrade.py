"""B2B/B2C discovery, enquiry lifecycle and integration upgrade

Revision ID: b2b2c001
Revises: 9a33459ecf72
Create Date: 2026-12-05
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "b2b2c001"
down_revision: Union[str, None] = "9a33459ecf72"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("sellers") as batch:
        batch.add_column(sa.Column("plan", sa.String(20), nullable=False, server_default=sa.text("'free'")))
        batch.add_column(sa.Column("is_sponsored", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch.add_column(sa.Column("sponsored_until", sa.DateTime(timezone=True), nullable=True))

    with op.batch_alter_table("products") as batch:
        batch.add_column(sa.Column("is_sponsored", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch.add_column(sa.Column("sponsored_until", sa.DateTime(timezone=True), nullable=True))

    with op.batch_alter_table("enquiries") as batch:
        batch.add_column(sa.Column("enquiry_type", sa.String(30), nullable=False, server_default=sa.text("'product'")))
        batch.add_column(sa.Column("buyer_type", sa.String(20), nullable=False, server_default=sa.text("'individual'")))
        batch.add_column(sa.Column("requirements", sa.Text(), nullable=False, server_default=sa.text("''")))
        batch.add_column(sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("contacted_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("quoted_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("converted_at", sa.DateTime(timezone=True), nullable=True))

    with op.batch_alter_table("integration_connections") as batch:
        batch.add_column(sa.Column("sync_status", sa.String(20), nullable=False, server_default=sa.text("'idle'")))
        batch.add_column(sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("last_error", sa.String(400), nullable=False, server_default=sa.text("''")))

    op.create_table(
        "enquiry_events",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("enquiry_id", sa.String(36), nullable=False),
        sa.Column("actor_user_id", sa.String(36), nullable=True),
        sa.Column("actor_role", sa.String(20), nullable=False),
        sa.Column("event_type", sa.String(40), nullable=False),
        sa.Column("from_status", sa.String(30), nullable=False),
        sa.Column("to_status", sa.String(30), nullable=False),
        sa.Column("note", sa.Text(), nullable=False),
        sa.Column("meta", sa.JSON(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["enquiry_id"], ["enquiries.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["actor_user_id"], ["users.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_enquiry_events_enquiry", "enquiry_events", ["enquiry_id", "created_at"])

    op.create_table(
        "whatsapp_connections",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("seller_id", sa.String(36), nullable=False),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("mode", sa.String(20), nullable=False),
        sa.Column("status", sa.String(30), nullable=False),
        sa.Column("provider_waba_id", sa.String(80), nullable=False),
        sa.Column("connected_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_verified_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["seller_id"], ["sellers.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("seller_id"),
    )

    op.create_table(
        "integration_product_maps",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("integration_id", sa.String(36), nullable=True),
        sa.Column("seller_id", sa.String(36), nullable=False),
        sa.Column("product_id", sa.String(36), nullable=False),
        sa.Column("external_id", sa.String(160), nullable=False),
        sa.Column("external_sku", sa.String(80), nullable=False),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("meta", sa.JSON(), nullable=False),
        sa.ForeignKeyConstraint(["integration_id"], ["integration_connections.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["seller_id"], ["sellers.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["product_id"], ["products.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("seller_id", "external_id", name="uq_integration_product_external"),
    )
    op.create_index("ix_integration_maps_seller", "integration_product_maps", ["seller_id"])

    op.create_table(
        "integration_leads",
        sa.Column("id", sa.String(36), nullable=False),
        sa.Column("integration_id", sa.String(36), nullable=True),
        sa.Column("seller_id", sa.String(36), nullable=False),
        sa.Column("external_id", sa.String(160), nullable=False),
        sa.Column("name", sa.String(120), nullable=False),
        sa.Column("email", sa.String(255), nullable=False),
        sa.Column("phone", sa.String(20), nullable=False),
        sa.Column("company", sa.String(160), nullable=False),
        sa.Column("message", sa.Text(), nullable=False),
        sa.Column("product_name", sa.String(180), nullable=False),
        sa.Column("product_external_id", sa.String(160), nullable=False),
        sa.Column("status", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["integration_id"], ["integration_connections.id"], ondelete="SET NULL"),
        sa.ForeignKeyConstraint(["seller_id"], ["sellers.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("seller_id", "external_id", name="uq_integration_lead_external"),
    )
    op.create_index("ix_integration_leads_seller", "integration_leads", ["seller_id", "created_at"])

    op.execute("UPDATE sellers SET seller_type='retail_shop' WHERE seller_type='retailer'")
    op.execute("UPDATE sellers SET seller_type='wholesale_supplier' WHERE seller_type='wholesaler'")
    op.execute("UPDATE sellers SET seller_type='service_provider' WHERE seller_type='service'")
    op.execute("UPDATE enquiries SET status='contacted' WHERE status='responded'")
    op.execute("UPDATE enquiries SET status='quotation_sent' WHERE status='quoted'")


def downgrade() -> None:
    op.execute("UPDATE enquiries SET status='responded' WHERE status='contacted'")
    op.execute("UPDATE enquiries SET status='quoted' WHERE status='quotation_sent'")
    op.drop_index("ix_integration_leads_seller", table_name="integration_leads")
    op.drop_table("integration_leads")
    op.drop_index("ix_integration_maps_seller", table_name="integration_product_maps")
    op.drop_table("integration_product_maps")
    op.drop_table("whatsapp_connections")
    op.drop_index("ix_enquiry_events_enquiry", table_name="enquiry_events")
    op.drop_table("enquiry_events")
    with op.batch_alter_table("integration_connections") as batch:
        batch.drop_column("last_error")
        batch.drop_column("last_synced_at")
        batch.drop_column("sync_status")
    with op.batch_alter_table("enquiries") as batch:
        batch.drop_column("converted_at")
        batch.drop_column("quoted_at")
        batch.drop_column("contacted_at")
        batch.drop_column("delivered_at")
        batch.drop_column("requirements")
        batch.drop_column("buyer_type")
        batch.drop_column("enquiry_type")
    with op.batch_alter_table("products") as batch:
        batch.drop_column("sponsored_until")
        batch.drop_column("is_sponsored")
    with op.batch_alter_table("sellers") as batch:
        batch.drop_column("sponsored_until")
        batch.drop_column("is_sponsored")
        batch.drop_column("plan")
