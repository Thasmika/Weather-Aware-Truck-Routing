"""Entry point for Vercel's Python runtime: the Django app as a WSGI `app`."""

import sys
from pathlib import Path

# Vercel runs this file from the project root; make `config` and `trips` importable.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config.wsgi import application  # noqa: E402

app = application
