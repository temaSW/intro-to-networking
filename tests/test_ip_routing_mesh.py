from pathlib import Path
import subprocess


def test_ip_routing_mesh():
    subprocess.run(["node", "--test", "tests/test_ip_routing_mesh.mjs"], cwd=Path(__file__).resolve().parents[1], check=True)
