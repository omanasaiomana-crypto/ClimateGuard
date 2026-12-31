"""HMAC-SHA256 command signing and verification (Context §8, Contract §5, BE-07)."""
import hashlib
import hmac
import logging
from typing import Optional

from app.config import get_settings

logger = logging.getLogger(__name__)


def build_command_message(
    command_id: str,
    node_id: str,
    action: str,
    plan_id: int,
    plan_version: int,
) -> str:
    """Canonical command message format: command_id|node_id|action|plan_id|plan_version."""
    return f"{command_id}|{node_id}|{action}|{plan_id}|{plan_version}"


def sign_command(
    command_id: str,
    node_id: str,
    action: str,
    plan_id: int,
    plan_version: int,
    secret: Optional[str] = None,
) -> str:
    """Generate HMAC-SHA256 hex digest signature for a device command."""
    if secret is None:
        secret = get_settings().COMMAND_HMAC_SECRET or "change-me"

    message = build_command_message(
        command_id=command_id,
        node_id=node_id,
        action=action,
        plan_id=plan_id,
        plan_version=plan_version,
    )

    signature = hmac.new(
        key=secret.encode("utf-8"),
        msg=message.encode("utf-8"),
        digestmod=hashlib.sha256,
    ).hexdigest()

    return signature


def verify_signature(
    signature: str,
    command_id: str,
    node_id: str,
    action: str,
    plan_id: int,
    plan_version: int,
    secret: Optional[str] = None,
) -> bool:
    """Verify HMAC-SHA256 signature using constant-time comparison."""
    expected = sign_command(
        command_id=command_id,
        node_id=node_id,
        action=action,
        plan_id=plan_id,
        plan_version=plan_version,
        secret=secret,
    )
    return hmac.compare_digest(signature, expected)
