"""Pytest fixtures for ClimateGuard backend test suite."""
import os
import tempfile
from typing import Generator

from fastapi.testclient import TestClient
import pytest
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.db import Base, ensure_db_schema, get_db
from app.main import app
from app.seed import seed


@pytest.fixture(scope="session")
def test_db_path():
    """Create a temporary SQLite database file for the test session."""
    fd, path = tempfile.mkstemp(suffix="_test.db")
    os.close(fd)
    yield path
    if os.path.exists(path):
        os.remove(path)


@pytest.fixture(scope="session")
def test_engine(test_db_path):
    """Create test engine with foreign keys enabled."""
    db_url = f"sqlite:///{test_db_path}"
    engine = create_engine(db_url, connect_args={"check_same_thread": False})

    @event.listens_for(engine, "connect")
    def set_sqlite_pragma(dbapi_connection, connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

    Base.metadata.create_all(bind=engine)
    ensure_db_schema(engine)
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    # Seed from real Excel dataset
    with TestingSession() as db:
        seed(db, reset=True)

    yield engine
    Base.metadata.drop_all(bind=engine)
    engine.dispose()


@pytest.fixture
def db(test_engine) -> Generator[Session, None, None]:
    """Provide a database session fixture."""
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture
def client(test_engine) -> Generator[TestClient, None, None]:
    """Provide a FastAPI test client wired to the test database."""
    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)

    def override_get_db():
        session = TestingSession()
        try:
            yield session
        finally:
            session.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()
