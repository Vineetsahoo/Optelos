from alembic import context

from app import orm
from app.db import engine

target_metadata = orm.Base.metadata


def run_migrations_online() -> None:
    # A caller (tests, the app at start-up) may hand in an open connection; otherwise use the app's engine
    connection = context.config.attributes.get("connection")
    if connection is not None:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()
        return
    with engine.connect() as conn:
        context.configure(connection=conn, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()
        conn.commit()


run_migrations_online()
