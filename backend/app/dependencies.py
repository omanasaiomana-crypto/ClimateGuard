"""FastAPI dependencies for auth roles and query parameter validation."""
from datetime import datetime
from typing import Optional

from fastapi import Header, HTTPException, Query

from app.config import get_settings

VALID_ROLES = {"Operator", "Approver", "Field Reporter"}
DATE_MIN = "2024-06-01"
DATE_MAX = "2024-09-30"


def get_role(x_role: Optional[str] = Header(None, alias="X-Role")) -> str:
    """Validate and return X-Role header value."""
    if not x_role:
        return "Operator"
    if x_role not in VALID_ROLES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid X-Role '{x_role}'. Allowed roles: {', '.join(sorted(VALID_ROLES))}",
        )
    return x_role


def validate_as_of(as_of: Optional[str] = Query(None, description="Simulation date YYYY-MM-DD")) -> str:
    """Validate as_of date query parameter within 2024-06-01 .. 2024-09-30."""
    settings = get_settings()
    target_date = as_of if as_of is not None else settings.DEMO_AS_OF

    try:
        parsed = datetime.strptime(target_date, "%Y-%m-%d")
        formatted = parsed.strftime("%Y-%m-%d")
        if formatted != target_date:
            raise ValueError()
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail=f"as_of '{target_date}' is not a valid date format (expected YYYY-MM-DD)",
        )

    if not (DATE_MIN <= target_date <= DATE_MAX):
        raise HTTPException(
            status_code=400,
            detail=f"as_of '{target_date}' is outside valid range ({DATE_MIN} to {DATE_MAX})",
        )

    return target_date
