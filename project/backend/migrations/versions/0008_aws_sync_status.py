"""aws_connections: sync status and the claim used by the scheduled sync

Revision ID: 0008
Revises: 0007
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '0008'
down_revision = '0007'
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table('aws_connections') as b:
        b.add_column(sa.Column('sync_regions', sa.String(length=200), nullable=True))
        b.add_column(sa.Column('last_sync_at', sa.DateTime(), nullable=True))
        b.add_column(sa.Column('last_sync_status', sa.String(length=16), nullable=True))
        b.add_column(sa.Column('last_sync_error', sa.String(length=300), nullable=True))
        b.add_column(sa.Column('last_sync_summary', sa.JSON().with_variant(postgresql.JSONB(), 'postgresql'), nullable=True))
        b.add_column(sa.Column('sync_claimed_at', sa.DateTime(), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('aws_connections') as b:
        for c in ('sync_claimed_at', 'last_sync_summary', 'last_sync_error', 'last_sync_status', 'last_sync_at', 'sync_regions'):
            b.drop_column(c)
