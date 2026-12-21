from pathlib import Path
import subprocess


def test_network_instruments():
    subprocess.run(["node", "--test", "tests/test_network_instruments.mjs"],
                   cwd=Path(__file__).resolve().parents[1], check=True)
