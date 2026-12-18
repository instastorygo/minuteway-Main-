"""storefront accounts and default selling

Revision ID: site004
Revises: site003
Create Date: 2026-12-08
"""
from typing import Union

from alembic import op

revision: str = "site004"
down_revision: Union[str, None] = "site003"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute(
        "UPDATE seller_websites "
        "SET accept_orders = true, require_login = true "
        "WHERE mode = 'minuteway'"
    )


def downgrade() -> None:
    pass
