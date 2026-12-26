"""Keeps the backend off Pillow's ImageMath, which can kill the process.

CVE-2026-137940 (GHSA-rr9w-vmjp-9cg9): in Pillow <= 13.0.0, dividing INT32_MIN by -1 in ImageMath raises SIGFPE on
x86, which Python can't catch. No fixed release existed when this was written, so the mitigation is not using it.
Once pillow is locked to a release with the fix (python-pillow/Pillow#10641), this file can be deleted.
"""

import re
import subprocess
import sys
from pathlib import Path

SERVER = Path(__file__).parents[1]
NOT_OURS = {".venv", "tests", "__pycache__"}

RENDER_WITHOUT_IMAGEMATH = """
import sys

# None makes any import of these raise ImportError, including one from inside Pillow.
sys.modules["PIL.ImageMath"] = None
sys.modules["PIL._imagingmath"] = None

from chalicelib.og_cards.render import render_card
from chalicelib.og_cards.stats import CardStats, Stat

card = {"heading": "Red Line", "subheading": "Speed", "color": "#da291c", "lineKey": "line-red"}
stats = CardStats(stats=[Stat("20.0 mph", "average speed")], as_of="Sep 14, 2026", series=[18.0, 20.0])
for png in (render_card(card, stats), render_card(card, None)):
    assert png.startswith(b"\\x89PNG")
"""


def server_sources():
    for path in SERVER.iterdir():
        if path.name in NOT_OURS:
            continue
        yield from path.rglob("*.py") if path.is_dir() else [path] if path.suffix == ".py" else []


def test_server_code_does_not_use_imagemath():
    sources = list(server_sources())
    assert SERVER / "chalicelib" / "og_cards" / "render.py" in sources
    users = [
        str(path.relative_to(SERVER))
        for path in sources
        if re.search(r"\b(ImageMath|_imagingmath)\b", path.read_text(encoding="utf-8"))
    ]
    assert users == [], "ImageMath can crash the process, see CVE-2026-137940"


def test_cards_render_without_imagemath():
    result = subprocess.run(
        [sys.executable, "-c", RENDER_WITHOUT_IMAGEMATH], cwd=SERVER, capture_output=True, text=True, timeout=60
    )
    assert result.returncode == 0, result.stderr
