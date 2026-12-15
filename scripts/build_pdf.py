#!/usr/bin/env python3
"""Build Sensora-GreenX-deck.pdf: one page per slide, every reveal shown, videos replaced by posters.

Usage (from the project folder):  python3 scripts/build_pdf.py
Needs Python 3 (standard library only) and Google Chrome or Chromium.
Set the CHROME environment variable if the browser is not found automatically.
"""
import functools
import http.server
import os
import shutil
import socketserver
import subprocess
import sys
import tempfile
import threading
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "Sensora-GreenX-deck.pdf"
CANDIDATES = ["google-chrome", "google-chrome-stable", "chromium", "chromium-browser", "chrome",
              "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
              r"C:\Program Files\Google\Chrome\Application\chrome.exe"]


def find_chrome():
    env = os.environ.get("CHROME")
    if env:
        return env
    for c in CANDIDATES:
        p = shutil.which(c) or (c if os.path.exists(c) else None)
        if p:
            return p
    sys.exit("Chrome not found. Install Google Chrome or set CHROME=/path/to/chrome")


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    chrome = find_chrome()
    handler = functools.partial(Quiet, directory=str(ROOT))
    with socketserver.TCPServer(("127.0.0.1", 0), handler) as httpd:
        port = httpd.server_address[1]
        threading.Thread(target=httpd.serve_forever, daemon=True).start()
        url = f"http://127.0.0.1:{port}/index.html?print#slide-01"
        with tempfile.TemporaryDirectory() as profile:
            cmd = [chrome, "--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
                   f"--user-data-dir={profile}", "--hide-scrollbars", "--run-all-compositor-stages-before-draw",
                   "--virtual-time-budget=20000", "--no-pdf-header-footer",
                   f"--print-to-pdf={OUT}", url]
            r = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
        httpd.shutdown()
    if r.returncode != 0 or not OUT.exists():
        sys.exit("PDF failed:\n" + r.stderr[-2000:])
    print(f"Wrote {OUT.name} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
