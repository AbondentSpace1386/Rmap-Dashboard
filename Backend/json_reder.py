import json
from collections import deque

MAX_ROWS = 50_000  # only the newest lines are sent to the dashboard


def sheet_for(row):
    """Sort a message into the same groups as the Excel sheets."""
    topic = str(row.get("topic") or "").upper()
    category = str(row.get("category") or "").upper()

    if category == "ALARM" or topic.endswith("/ALARM"):
        return "Alarms"
    if category in ("LOGIN", "LOGOUT") or topic.endswith(("/LOGIN", "/LOGOUT")):
        return "Authentication"
    if topic.endswith("/DEVINFO/HEARTBEAT"):
        return "Heartbeat"
    if topic.endswith("/DEVINFO/BASE"):
        return "Device Information"
    if topic.startswith("/TX/") and topic.endswith("/CONFIG"):
        return "Configuration"
    return "Other Messages"


def as_text(value):
    """The frontend expects nested data as JSON text, as it was in Excel."""
    if isinstance(value, (dict, list)):
        return json.dumps(value)
    return value


def unwrap(message):
    """Open the nested "payload" layers until the router's own message is found."""
    node = message
    while isinstance(node, dict):
        if str(node.get("topic") or "").startswith(("/TX/", "/RX/")):
            return node
        inner = node.get("payload")
        if isinstance(inner, str):
            try:
                inner = json.loads(inner)
            except ValueError:
                return None
        node = inner
    return None


def flatten(message):
    router_message = unwrap(message)
    if router_message is None:
        return None

    topic = router_message["topic"]
    parts = topic.split("/")  # ['', 'TX', router_id, ..., type]
    body = as_text(router_message.get("payload"))
    if isinstance(body, str) and not body.strip("\x00 "):
        body = None  # heartbeats carry only an empty byte

    row = {
        "received_at": message.get("received_at"),
        "router_id": parts[2] if len(parts) > 2 else router_message.get("clientid"),
        "topic": topic,
        "category": parts[-1],
        "exchange": message.get("exchange"),
        "payload_raw": body,
    }
    try:
        payload = json.loads(body or "")
    except ValueError:
        return row  # plain text such as "login"
    if isinstance(payload, dict):
        for key, value in payload.items():
            row[f"payload.{key}"] = as_text(value)
    return row


def read_rows(path):
    """Yield (group_name, row_dict) for each line of a .jsonl file."""
    with open(path, encoding="utf-8") as file:
        lines = deque(file, maxlen=MAX_ROWS)

    for line in lines:
        try:
            message = json.loads(line)
        except ValueError:
            continue  # blank, broken or half-written line
        row = flatten(message) if isinstance(message, dict) else None
        if row:
            yield sheet_for(row), row