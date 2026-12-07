import pathlib
import subprocess


def test_ip_routing_workshop():
    root = pathlib.Path(__file__).resolve().parents[1]
    subprocess.run(["node", "--test", "tests/test_ip_routing_workshop.mjs"], cwd=root, check=True)
