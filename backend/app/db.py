"""Database engine, sessionmaker, and declarative base."""
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import get_settings

settings = get_settings()

engine = create_engine(
    settings.DATABASE_URL,
    connect_args={"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {},
)

if settings.DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def ensure_db_schema(target_engine):
    """Ensure newly added columns exist in SQLite database tables."""
    if not str(target_engine.url).startswith("sqlite"):
        return
    with target_engine.connect() as conn:
        cursor = conn.connection.cursor()
        try:
            cursor.execute("PRAGMA table_info(alerts)")
            cols = [row[1] for row in cursor.fetchall()]
            if cols:  # Table exists
                if "location_id" not in cols:
                    cursor.execute("ALTER TABLE alerts ADD COLUMN location_id INTEGER REFERENCES locations(id)")
                if "location_name" not in cols:
                    cursor.execute("ALTER TABLE alerts ADD COLUMN location_name VARCHAR(100) DEFAULT '' NOT NULL")
                if "level" not in cols:
                    cursor.execute("ALTER TABLE alerts ADD COLUMN level VARCHAR(20) DEFAULT 'Red' NOT NULL")
                if "created_at" not in cols:
                    cursor.execute("ALTER TABLE alerts ADD COLUMN created_at DATETIME")

            cursor.execute("PRAGMA table_info(device_commands)")
            cmd_cols = [row[1] for row in cursor.fetchall()]
            if cmd_cols and "delivery" not in cmd_cols:
                cursor.execute("ALTER TABLE device_commands ADD COLUMN delivery VARCHAR(20) DEFAULT 'queued' NOT NULL")
            cursor.execute("PRAGMA table_info(field_reports)")
            fr_cols = [row[1] for row in cursor.fetchall()]
            if fr_cols and "quarantine_reasons_json" not in fr_cols:
                cursor.execute("ALTER TABLE field_reports ADD COLUMN quarantine_reasons_json TEXT DEFAULT '[]' NOT NULL")

            conn.commit()
        except Exception:
            pass
        finally:
            cursor.close()


def get_db():
    """FastAPI database session dependency."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
