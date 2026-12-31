"""Common Alerting Protocol (CAP 1.2) XML generation (Context §8, Contract §3, BE-07)."""
from datetime import datetime, timezone
import xml.etree.ElementTree as ET

from app.models import Alert, Location

LANG_MAP = {
    "en": "en-IN",
    "kn": "kn-IN",
    "hi": "hi-IN",
}

URGENCY_MAP = {
    "Red": "Immediate",
    "Orange": "Expected",
    "Yellow": "Future",
    "Green": "Future",
}

SEVERITY_MAP = {
    "Red": "Severe",
    "Orange": "Moderate",
    "Yellow": "Minor",
    "Green": "Minor",
}

CERTAINTY_MAP = {
    "Red": "Likely",
    "Orange": "Possible",
    "Yellow": "Possible",
    "Green": "Unlikely",
}


def generate_cap_xml(
    alert: Alert,
    location: Location,
    plan_version: int,
    instruction: str = "Evacuate high-hazard areas and follow DDMA advisories.",
) -> str:
    """Generate CAP 1.2 XML string.

    Status is strictly 'Exercise' per prototype safety rules.
    """
    ns = "urn:oasis:names:tc:emergency:cap:1.2"
    ET.register_namespace("", ns)

    root = ET.Element(f"{{{ns}}}alert")

    ident = ET.SubElement(root, f"{{{ns}}}identifier")
    ident.text = f"climateguard-{alert.id}-v{plan_version}"

    sender = ET.SubElement(root, f"{{{ns}}}sender")
    sender.text = "climateguard.prototype"

    sent = ET.SubElement(root, f"{{{ns}}}sent")
    sent_dt = alert.created_at or datetime.now(timezone.utc)
    if sent_dt.tzinfo is None:
        sent_dt = sent_dt.replace(tzinfo=timezone.utc)
    sent.text = sent_dt.strftime("%Y-%m-%dT%H:%M:%S+00:00")

    status = ET.SubElement(root, f"{{{ns}}}status")
    status.text = "Exercise"  # Prototype safety rule: always Exercise

    msg_type = ET.SubElement(root, f"{{{ns}}}msgType")
    msg_type.text = "Alert"

    scope = ET.SubElement(root, f"{{{ns}}}scope")
    scope.text = "Public"

    info = ET.SubElement(root, f"{{{ns}}}info")

    lang = ET.SubElement(info, f"{{{ns}}}language")
    lang.text = LANG_MAP.get(alert.language, "en-IN")

    cat = ET.SubElement(info, f"{{{ns}}}category")
    cat.text = "Geo"

    event = ET.SubElement(info, f"{{{ns}}}event")
    event.text = "Landslide risk"

    urgency = ET.SubElement(info, f"{{{ns}}}urgency")
    urgency.text = URGENCY_MAP.get(alert.level, "Future")

    severity = ET.SubElement(info, f"{{{ns}}}severity")
    severity.text = SEVERITY_MAP.get(alert.level, "Minor")

    certainty = ET.SubElement(info, f"{{{ns}}}certainty")
    certainty.text = CERTAINTY_MAP.get(alert.level, "Possible")

    headline = ET.SubElement(info, f"{{{ns}}}headline")
    headline.text = f"Landslide Early Warning: {alert.level} Level for {location.name}"

    desc = ET.SubElement(info, f"{{{ns}}}description")
    desc.text = alert.text

    inst = ET.SubElement(info, f"{{{ns}}}instruction")
    inst.text = instruction

    area = ET.SubElement(info, f"{{{ns}}}area")
    area_desc = ET.SubElement(area, f"{{{ns}}}areaDesc")
    area_desc.text = f"{location.name}, {location.district}, Karnataka"

    circle = ET.SubElement(area, f"{{{ns}}}circle")
    circle.text = f"{location.lat:.4f},{location.lon:.4f} 5"

    xml_bytes = ET.tostring(root, encoding="utf-8", xml_declaration=True)
    return xml_bytes.decode("utf-8")
