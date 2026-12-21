"""login_counters: rate-limit counters shared by every server process

Revision ID: 0004
Revises: 0003
"""
from alembic import op
import sqlalchemy as sa

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('login_counters',
    sa.Column('key', sa.String(length=64), nullable=False),
    sa.Column('window_start', sa.DateTime(), nullable=False),
    sa.Column('count', sa.Integer(), nullable=False),
    sa.PrimaryKeyConstraint('key')
    )
    op.create_index(op.f('ix_login_counters_window_start'), 'login_counters', ['window_start'], unique=False)


def downgrade() -> None:
    op.drop_index(op.f('ix_login_counters_window_start'), table_name='login_counters')
    op.drop_table('login_counters')
