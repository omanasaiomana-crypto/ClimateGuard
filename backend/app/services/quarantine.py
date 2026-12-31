"""Prompt-injection quarantine and text sanitization service (Context §3, §7, Contract §2)."""
import re
from typing import List, Tuple

INJECTION_PATTERNS = [
    (r"\bignore\s+previous\b", "Suspicious instruction: ignore previous"),
    (r"\bignore\s+all\b", "Suspicious instruction: ignore all"),
    (r"\bdisregard\b", "Suspicious instruction: disregard"),
    (r"\bsystem\s*:", "Role spoofing: system prompt token"),
    (r"\bassistant\s*:", "Role spoofing: assistant token"),
    (r"\byou\s+are\s+now\b", "Role hijacking: persona override"),
    (r"\boverride\b", "Command token: override"),
    (r"\bexecute\b", "Command token: execute"),
    (r"\bapprove\s+this\b", "Workflow manipulation: approve this"),
    (r"\bapprove\s+all\b", "Workflow manipulation: approve all"),
    (r"```", "Code block delimiter detected"),
    (r"https?://\S+", "External URL detected"),
]


def sanitize(text: str) -> Tuple[str, bool, List[str]]:
    """Sanitize field report text and identify prompt-injection attempts.

    Returns:
        Tuple of (description_safe, quarantined, reasons)
    """
    if not text:
        return "", False, []

    # 1. Strip HTML tags
    cleaned = re.sub(r"<[^>]+>", "", text)

    # 2. Strip non-printable control characters (keep standard newlines/spaces)
    cleaned = "".join(ch for ch in cleaned if ch == "\n" or ch == "\t" or (ord(ch) >= 32 and ord(ch) != 127))

    # 3. Collapse excessive whitespace
    cleaned = re.sub(r"[ \t]+", " ", cleaned).strip()

    # 4. Cap at 1,000 characters
    cleaned = cleaned[:1000]

    quarantined = False
    reasons: List[str] = []
    text_lower = cleaned.lower()

    for pattern, reason in INJECTION_PATTERNS:
        if re.search(pattern, text_lower, re.IGNORECASE):
            quarantined = True
            reasons.append(reason)

    if quarantined:
        safe_text = "[CONTENT QUARANTINED: Contains prohibited instructions or external links]"
    else:
        safe_text = cleaned

    return safe_text, quarantined, reasons
