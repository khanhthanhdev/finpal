"""The terms and conclusions people read, shared with the web app: edit terms.vi.json and terms.en.json."""

import json
from pathlib import Path

TERMS = json.loads(Path(__file__).with_name("terms.vi.json").read_text(encoding="utf-8"))
# The English of the same keys: the web app's labels, and the words of an English draft.
TERMS_EN = json.loads(Path(__file__).with_name("terms.en.json").read_text(encoding="utf-8"))


def refusal(key: str, **values: object) -> str:
    """Why an event or a scenario was refused, as the audit log and the screen show it."""
    return TERMS["ly_do_tu_choi"][key].format(**values)
