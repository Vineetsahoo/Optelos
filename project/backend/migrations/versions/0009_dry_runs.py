"""dry_runs: the plan someone looked at before approving a recommendation

Revision ID: 0009
Revises: 0008
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '0009'
down_revision = '0008'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('dry_runs',
    sa.Column('id', sa.String(length=64), nullable=False),
    sa.Column('org_id', sa.String(length=64), server_default='org-demo', nullable=False),
    sa.Column('recommendation_id', sa.String(length=64), nullable=False),
    sa.Column('created_by', sa.String(length=254), nullable=False),
    sa.Column('created_at', sa.DateTime(), nullable=False),
    sa.Column('fingerprint', sa.String(length=64), nullable=False),
    sa.Column('plan', sa.JSON().with_variant(postgresql.JSONB(), 'postgresql'), nullable=False),
    sa.Column('used_at', sa.DateTime(), nullable=True),
    sa.ForeignKeyConstraint(['org_id'], ['organizations.id']),
    sa.PrimaryKeyConstraint('id')
    )
    op.create_index('ix_dry_runs_org_id', 'dry_runs', ['org_id'])
    op.create_index('ix_dry_runs_recommendation_id', 'dry_runs', ['recommendation_id'])


def downgrade() -> None:
    op.drop_index('ix_dry_runs_recommendation_id', table_name='dry_runs')
    op.drop_index('ix_dry_runs_org_id', table_name='dry_runs')
    op.drop_table('dry_runs')
