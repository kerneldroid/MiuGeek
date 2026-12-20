"""Compatibility entry point: build the Android standalone page from the MV3 sources."""
from pathlib import Path
import subprocess, sys
if __name__ == "__main__":
    subprocess.run(["node", str(Path(__file__).with_name("mobile.mjs")), *sys.argv[1:]], check=True)
