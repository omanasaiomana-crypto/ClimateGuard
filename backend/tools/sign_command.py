#!/usr/bin/env python3
"""CLI utility to generate cryptographically signed device commands for ESP32 nodes (BE-05).

Uses only Python standard library (hmac, hashlib, json, argparse).
Canonical signature payload per Context §8:
    f"{command_id}|{node_id}|{action}|{plan_id}|{plan_version}"
"""
import argparse
import hashlib
import hmac
import json
import sys


def compute_signature(
    command_id: str,
    node_id: str,
    action: str,
    plan_id: int,
    plan_version: int,
    secret: str,
) -> str:
    """Compute HMAC-SHA256 signature matching backend and firmware specifications."""
    canonical = f"{command_id}|{node_id}|{action}|{plan_id}|{plan_version}"
    return hmac.new(
        key=secret.encode("utf-8"),
        msg=canonical.encode("utf-8"),
        digestmod=hashlib.sha256,
    ).hexdigest()


def main():
    parser = argparse.ArgumentParser(
        description="Generate a cryptographically signed command JSON for ClimateGuard ESP32 sensor nodes."
    )
    parser.add_argument("--node", default="node-shiradi-01", help="Target sensor node ID")
    parser.add_argument(
        "--action",
        default="ALERT_HIGH",
        choices=["ALERT_HIGH", "ALERT_CRITICAL", "RESTORE"],
        help="Command action",
    )
    parser.add_argument("--plan-id", type=int, default=1, help="Plan ID")
    parser.add_argument("--plan-version", type=int, default=1, help="Plan version")
    parser.add_argument("--command-id", default="1", help="Unique command ID")
    parser.add_argument("--secret", default="change-me", help="HMAC secret (COMMAND_HMAC_SECRET)")

    args = parser.parse_args()

    signature = compute_signature(
        command_id=args.command_id,
        node_id=args.node,
        action=args.action,
        plan_id=args.plan_id,
        plan_version=args.plan_version,
        secret=args.secret,
    )

    payload = {
        "command_id": args.command_id,
        "node_id": args.node,
        "action": args.action,
        "plan_id": args.plan_id,
        "plan_version": args.plan_version,
        "signature": signature,
    }

    print(json.dumps(payload, indent=2))


if __name__ == "__main__":
    main()
