"""merge app marketplace and external order heads

Revision ID: merge001
Revises: apps001, external001
Create Date: 2026-12-05
"""
from typing import Union

revision: str = "merge001"
down_revision: Union[str, tuple[str, ...], None] = ("apps001", "external001")
branch_labels: Union[str, tuple[str, ...], None] = None
depends_on: Union[str, tuple[str, ...], None] = None


def upgrade() -> None:
    pass


def downgrade() -> None:
    pass
