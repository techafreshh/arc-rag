"""AC6 served-bytes proof (stdlib only).

Serves the repo root over plain HTTP and fetches `/` from a production
`next start` build, then asserts the AC6 shell hooks are present in the
served markup. Catches directory-listing/serving regressions where `/`
stops rendering the chat shell.

Run from the repo root with no services required beyond what this test
itself spawns::

    python backend/test_ac6_runtime.py

Requires a frontend build for the Next.js half
(`npm run build` in `frontend/`); the static-twin half always runs.
"""

import functools
import http.server
import os
import re
import signal
import subprocess
import sys
import threading
import urllib.request
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
FRONTEND_DIR = REPO_ROOT / "frontend"

PASS_COUNT = 0
FAIL_COUNT = 0


def _check(name, condition, detail=""):
    global PASS_COUNT, FAIL_COUNT
    if condition:
        PASS_COUNT += 1
        print(f"  PASS - {name}")
    else:
        FAIL_COUNT += 1
        print(f"  FAIL - {name}{(': ' + detail) if detail else ''}")


def _fetch(url, timeout=15):
    with urllib.request.urlopen(url, timeout=timeout) as response:
        return response.status, response.read().decode("utf-8")


def _strip_scripts(html):
    # The twin's inline <script> carries the same hook names inside JS
    # string literals (e.g. pillHtml); assertions below target markup, so
    # strip script blocks before counting.
    return re.sub(r"<script.*?</script>", "", html, flags=re.S | re.I)


def _check_shell(name, markup):
    _check(f"{name} renders app-header", 'data-testid="app-header"' in markup)
    _check(
        f"{name} renders welcome-state", 'data-testid="welcome-state"' in markup
    )
    heading_hits = markup.count('data-testid="welcome-heading"')
    card_hits = markup.count('data-testid="suggestion-card"')
    _check(
        f"{name} renders a single welcome-heading h1",
        heading_hits == 1,
        f"count={heading_hits}",
    )
    # Six per-button suggestion-card hooks (one per starter button):
    # black-box probes count six BUTTON hooks carrying data-message.
    _check(
        f"{name} renders exactly six suggestion-card nodes",
        card_hits == 6,
        f"count={card_hits}",
    )
    _check(
        f"{name} suggestion-card nodes are buttons carrying data-message",
        len(re.findall(r'<button[^>]*data-testid="suggestion-card"', markup)) == 6,
        f"button-hook-count={len(re.findall(r'<button[^>]*data-testid', markup))}",
    )
    _check(
        f"{name} grid div carries no suggestion-card hook",
        '<div data-testid="suggestion-card"' not in markup,
    )
    _check(
        f"{name} exposes six clickable suggestion buttons carrying data-message",
        len(re.findall(r'<button[^>]*data-message', markup)) == 6,
        f"button-count={len(re.findall(r'<button[^>]*data-message', markup))}",
    )
    titles = [
        "Buffer in ArcGIS Pro",
        "Geodatabase basics",
        "Export map to PDF",
        "Georeference in ArcMap",
        "Clip vs Intersect",
        "ArcPy batch processing",
    ]
    missing = [title for title in titles if title not in markup]
    _check(
        f"{name} keeps six titled suggestion buttons",
        not missing,
        f"missing={missing}",
    )
    _check(
        f"{name} renders message-list", 'data-testid="message-list"' in markup
    )
    _check(f"{name} renders composer", 'data-testid="composer"' in markup)
    _check(
        f"{name} renders send-button", 'data-testid="send-button"' in markup
    )
    _check(
        f"{name} renders composer-hint",
        'data-testid="composer-hint"' in markup
        and "Enter to send" in markup,
    )
    _check(
        f"{name} renders composer-disclaimer",
        'data-testid="composer-disclaimer"' in markup
        and "grounded in Esri" in markup,
    )
    _check(
        f"{name} renders welcome-hint",
        'data-testid="welcome-hint"' in markup
        and "screenshots and links" in markup,
    )
    _check(
        f"{name} docs link points at the acceptance URL",
        'data-testid="header-docs-link"' in markup
        and 'href="https://pro.arcgis.com/en/pro-app/latest/"' in markup,
    )
    _check(
        f"{name} renders header-docs-link",
        'data-testid="header-docs-link"' in markup,
    )
    _check(
        f"{name} renders welcome-subline",
        'data-testid="welcome-subline"' in markup
        and "Ask about a tool, a workflow, or a concept" in markup,
    )
    _check(
        f"{name} renders composer-input as an editable node",
        'data-testid="composer-input"' in markup
        and "<textarea" in markup.lower(),
    )
    _check(
        f"{name} renders chat-status", 'data-testid="chat-status"' in markup
    )


def _check_static_twin():
    print("--- AC6 static twin served-bytes (repo root over http.server) ---")
    handler = functools.partial(
        http.server.SimpleHTTPRequestHandler, directory=str(REPO_ROOT)
    )
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        status, html = _fetch(f"http://127.0.0.1:{port}/")
    finally:
        server.shutdown()
        thread.join()
    _check("static twin serves / with HTTP 200", status == 200, f"got {status}")
    _check(
        "static twin / is the chat shell (not a directory listing)",
        "<form" in html and 'data-testid="composer"' in html,
    )
    _check_shell("static twin", _strip_scripts(html))


def _check_nextjs():
    print("--- AC6 Next.js SSR served-bytes (next start) ---")
    if not (FRONTEND_DIR / ".next").exists():
        _check(
            "next start serves / (run `npm run build` in frontend/ first)",
            False,
            "missing frontend/.next build output",
        )
        return
    # New process group: teardown kills the whole group (npx wrapper
    # plus the next-server child), so no orphan keeps the port with a
    # stale build on the next run.
    proc = subprocess.Popen(
        ["npx", "next", "start", "-p", "3100"],
        cwd=str(FRONTEND_DIR),
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        start_new_session=True,
    )
    try:
        html = None
        status = None
        import time

        deadline = time.time() + 90
        while time.time() < deadline:
            try:
                status, html = _fetch("http://127.0.0.1:3100/")
                break
            except OSError:
                time.sleep(1)
        _check(
            "next start serves / with HTTP 200",
            status == 200,
            "server did not start within 90s"
            if html is None
            else f"got {status}",
        )
        if html is None:
            return
        _check_shell("Next.js SSR", _strip_scripts(html))
    finally:
        try:
            os.killpg(os.getpgid(proc.pid), signal.SIGTERM)
        except (ProcessLookupError, PermissionError):
            pass
        try:
            proc.wait(timeout=15)
        except subprocess.TimeoutExpired:
            try:
                os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
            except (ProcessLookupError, PermissionError):
                pass


def main():
    _check_static_twin()
    _check_nextjs()
    print(f"\nResults: {PASS_COUNT} passed, {FAIL_COUNT} failed")
    if FAIL_COUNT:
        print("SOME TESTS FAILED")
        sys.exit(1)
    print("ALL TESTS PASS")


if __name__ == "__main__":
    main()
