"""Cryptographic signature compatibility test between tools/sign_command.py and app/services/signer.py (BE-05)."""
import hashlib
import hmac
import pytest

from app.services.signer import sign_command, verify_signature
from tools.sign_command import compute_signature


def test_signature_tool_compatibility_with_signer_service():
    """Verify that tools/sign_command.py produces the exact same signature as app/services/signer.py."""
    test_cases = [
        ("1", "node-shiradi-01", "ALERT_HIGH", 1, 1, "change-me"),
        ("2", "node-charmadi-01", "ALERT_CRITICAL", 2, 3, "custom-secret-key-123"),
        ("3", "node-sakleshpur-01", "RESTORE", 1, 2, "another-secret-test"),
    ]

    for cmd_id, node_id, action, plan_id, plan_version, secret in test_cases:
        sig_tool = compute_signature(
            command_id=cmd_id,
            node_id=node_id,
            action=action,
            plan_id=plan_id,
            plan_version=plan_version,
            secret=secret,
        )
        sig_service = sign_command(
            command_id=cmd_id,
            node_id=node_id,
            action=action,
            plan_id=plan_id,
            plan_version=plan_version,
            secret=secret,
        )
        # Direct raw HMAC calculation per Context §8
        raw_msg = f"{cmd_id}|{node_id}|{action}|{plan_id}|{plan_version}"
        raw_sig = hmac.new(
            key=secret.encode("utf-8"),
            msg=raw_msg.encode("utf-8"),
            digestmod=hashlib.sha256,
        ).hexdigest()

        assert sig_tool == sig_service, f"Tool signature differs from service signature for {cmd_id}"
        assert sig_tool == raw_sig, f"Tool signature differs from raw HMAC for {cmd_id}"
        assert verify_signature(
            signature=sig_tool,
            command_id=cmd_id,
            node_id=node_id,
            action=action,
            plan_id=plan_id,
            plan_version=plan_version,
            secret=secret,
        ) is True


def test_tampered_signature_rejection():
    """Verify that any modification to payload or signature fails verification."""
    sig = compute_signature("1", "node-shiradi-01", "ALERT_HIGH", 1, 1, "change-me")

    # Wrong action
    assert verify_signature(sig, "1", "node-shiradi-01", "ALERT_CRITICAL", 1, 1, "change-me") is False

    # Wrong node
    assert verify_signature(sig, "1", "node-charmadi-01", "ALERT_HIGH", 1, 1, "change-me") is False

    # Tampered signature character
    tampered_sig = "a" + sig[1:] if sig[0] != "a" else "b" + sig[1:]
    assert verify_signature(tampered_sig, "1", "node-shiradi-01", "ALERT_HIGH", 1, 1, "change-me") is False

    # Wrong secret
    assert verify_signature(sig, "1", "node-shiradi-01", "ALERT_HIGH", 1, 1, "wrong-secret") is False
