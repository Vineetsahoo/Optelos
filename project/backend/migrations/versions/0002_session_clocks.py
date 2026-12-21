"""session clocks: created_at and last_seen_at, for idle and absolute timeouts

Existing sessions are dropped (everyone signs in again once), because their start time is unknown.

Revision ID: 0002
Revises: 0001
"""
from alembic import op
import sqlalchemy as sa

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.execute("DELETE FROM sessions")
    with op.batch_alter_table('sessions') as b:
        b.add_column(sa.Column('created_at', sa.DateTime(), nullable=False))
        b.add_column(sa.Column('last_seen_at', sa.DateTime(), nullable=False))


def downgrade() -> None:
    with op.batch_alter_table('sessions') as b:
        b.drop_column('last_seen_at')
        b.drop_column('created_at')
