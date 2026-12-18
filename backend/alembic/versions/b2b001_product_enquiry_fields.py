"""B2B product terms and structured enquiry fields.

Revision ID: b2b001
Revises: rfq001
Create Date: 2026-12-05
"""

from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "b2b001"
down_revision: Union[str, None] = "rfq001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table("products") as batch:
        batch.add_column(sa.Column("gst_rate", sa.Float(), nullable=False, server_default="0"))
        batch.add_column(sa.Column("hsn_code", sa.String(length=20), nullable=False, server_default=""))
        batch.add_column(sa.Column("lead_time_days", sa.Integer(), nullable=False, server_default="0"))
        batch.add_column(sa.Column("payment_terms", sa.String(length=200), nullable=False, server_default=""))
        batch.add_column(sa.Column("sample_available", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch.add_column(sa.Column("sample_price_paise", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("warranty_policy", sa.String(length=300), nullable=False, server_default=""))
        batch.add_column(sa.Column("return_policy", sa.String(length=300), nullable=False, server_default=""))
        batch.add_column(sa.Column("delivery_cities", sa.String(length=300), nullable=False, server_default=""))
        batch.add_column(sa.Column("packaging_details", sa.String(length=300), nullable=False, server_default=""))
        batch.add_column(sa.Column("price_breaks", sa.JSON(), nullable=False, server_default="[]"))

    with op.batch_alter_table("enquiries") as batch:
        batch.add_column(sa.Column("target_price_paise", sa.Integer(), nullable=True))
        batch.add_column(sa.Column("needed_by", sa.DateTime(timezone=True), nullable=True))
        batch.add_column(sa.Column("sample_required", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch.add_column(sa.Column("gst_invoice_required", sa.Boolean(), nullable=False, server_default=sa.false()))
        batch.add_column(sa.Column("payment_terms_preference", sa.String(length=120), nullable=False, server_default=""))
        batch.add_column(sa.Column("delivery_preference", sa.String(length=120), nullable=False, server_default=""))


def downgrade() -> None:
    with op.batch_alter_table("enquiries") as batch:
        batch.drop_column("delivery_preference")
        batch.drop_column("payment_terms_preference")
        batch.drop_column("gst_invoice_required")
        batch.drop_column("sample_required")
        batch.drop_column("needed_by")
        batch.drop_column("target_price_paise")

    with op.batch_alter_table("products") as batch:
        batch.drop_column("price_breaks")
        batch.drop_column("packaging_details")
        batch.drop_column("delivery_cities")
        batch.drop_column("return_policy")
        batch.drop_column("warranty_policy")
        batch.drop_column("sample_price_paise")
        batch.drop_column("sample_available")
        batch.drop_column("payment_terms")
        batch.drop_column("lead_time_days")
        batch.drop_column("hsn_code")
        batch.drop_column("gst_rate")
