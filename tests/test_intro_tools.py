"""Check introductory practice validation against independent teacher answers."""
from pathlib import Path
import subprocess


def test_intro_tools_validation():
    result = subprocess.run(
        ["node", "--test", str(Path(__file__).with_suffix(".mjs"))],
        capture_output=True, text=True, encoding="utf-8",
    )
    assert result.returncode == 0, result.stdout + result.stderr
