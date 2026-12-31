"""Tests for database models, Excel seed loading, and audit log integrity."""
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import AuditLog, Location, Observation, SensorNode
from app.seed import seed
from app.services.audit import verify_chain


def test_seed_counts(db: Session):
    """Verify exact counts from the Excel dataset: 30 locations, 3660 observations, 102 landslides, 3 nodes."""
    loc_count = db.scalar(select(func.count(Location.id)))
    obs_count = db.scalar(select(func.count(Observation.id)))
    landslide_days = db.scalar(select(func.sum(Observation.landslide)))
    node_count = db.scalar(select(func.count(SensorNode.id)))

    assert loc_count == 30, f"Expected 30 locations, got {loc_count}"
    assert obs_count == 3660, f"Expected 3660 observations, got {obs_count}"
    assert landslide_days == 102, f"Expected 102 landslide days, got {landslide_days}"
    assert node_count == 3, f"Expected 3 sensor nodes, got {node_count}"


def test_idempotent_reseed(db: Session):
    """Verify that a second seed execution does not add duplicate rows."""
    counts_first = {
        "locations": db.scalar(select(func.count(Location.id))),
        "observations": db.scalar(select(func.count(Observation.id))),
        "nodes": db.scalar(select(func.count(SensorNode.id))),
    }

    # Reseed without reset
    seed(db, reset=False)

    counts_second = {
        "locations": db.scalar(select(func.count(Location.id))),
        "observations": db.scalar(select(func.count(Observation.id))),
        "nodes": db.scalar(select(func.count(SensorNode.id))),
    }

    assert counts_first == counts_second, "Reseeding altered row counts"


def test_audit_verify_valid_and_tamper(db: Session):
    """Verify that an untampered audit chain is valid, and tampering detects first_bad_seq."""
    # Untampered chain check
    initial_check = verify_chain(db)
    assert initial_check["valid"] is True
    assert initial_check["checked"] >= 1
    assert initial_check["first_bad_seq"] is None

    # Tamper with an entry
    first_entry = db.scalar(select(AuditLog).order_by(AuditLog.seq.asc()).limit(1))
    assert first_entry is not None
    original_event = first_entry.event
    original_seq = first_entry.seq

    try:
        first_entry.event = "tampered_event"
        db.commit()

        tampered_check = verify_chain(db)
        assert tampered_check["valid"] is False
        assert tampered_check["first_bad_seq"] == original_seq
    finally:
        # Restore entry to keep session clean
        first_entry.event = original_event
        db.commit()

    restored_check = verify_chain(db)
    assert restored_check["valid"] is True
