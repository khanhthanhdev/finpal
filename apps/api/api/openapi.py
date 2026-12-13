"""Usage: python -m api.openapi PATH   writes the API's OpenAPI document, the input of the web client."""

import json
import sys
from pathlib import Path

from .main import app

Path(sys.argv[1]).write_text(json.dumps(app.openapi(), ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
