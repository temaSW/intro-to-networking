"""Check progressive static route tasks and whole-change verification."""
from pathlib import Path
import subprocess


def test_ip_route_story():
    result = subprocess.run(
        ["node", "--test", str(Path(__file__).with_suffix(".mjs"))],
        capture_output=True, text=True, encoding="utf-8",
    )
    assert result.returncode == 0, result.stdout + result.stderr
