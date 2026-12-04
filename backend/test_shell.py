"""Static validation for the AC1 landing shell (issue #19).

Run from the repo root with no services required::

    python backend/test_shell.py

Validates:

  1. Each shell component renders its required data-testid node
  2. Composer is a real form (form + textarea + type="submit", disabled on empty)
  3. The shell has no remote logo fetch (no esri.com reference in page/HomePage)
  4. The /api/copilotkit route constructs the runtime lazily inside POST
     and returns a caught 503 when the backend is unreachable
"""

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
COMPONENTS_DIR = REPO_ROOT / "frontend" / "src" / "components"
PAGE_TSX = REPO_ROOT / "frontend" / "src" / "app" / "page.tsx"
ROUTE_TS = REPO_ROOT / "frontend" / "src" / "app" / "api" / "copilotkit" / "route.ts"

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


def test_testids():
    print("--- Test 1: data-testid hooks in the right components ---")
    expected = {
        "AppHeader.tsx": "app-header",
        "WelcomeState.tsx": "welcome-state",
        "MessageList.tsx": "message-list",
        "Composer.tsx": "composer",
    }
    for filename, testid in expected.items():
        path = COMPONENTS_DIR / filename
        assert path.exists(), f"missing: {path}"
        text = path.read_text()
        _check(
            f"{filename} renders data-testid=\"{testid}\"",
            f'data-testid="{testid}"' in text,
            f"{testid!r} not found in {filename}",
        )


def test_composer_form():
    print("\n--- Test 2: Composer is a real form ---")
    text = (COMPONENTS_DIR / "Composer.tsx").read_text()
    _check("Composer contains a <form", "<form" in text)
    _check("Composer contains a <textarea", "<textarea" in text)
    _check('Composer has a submit button (type="submit")', 'type="submit"' in text)
    _check("Send button disabled on empty input", "disabled=" in text)


def test_no_remote_logo():
    print("\n--- Test 3: no remote logo in the shell ---")
    page_text = PAGE_TSX.read_text()
    header_text = (COMPONENTS_DIR / "AppHeader.tsx").read_text()
    _check(
        "page.tsx no longer references https://www.esri.com",
        "https://www.esri.com" not in page_text,
    )
    _check("page.tsx has no esri.com reference at all", "esri.com" not in page_text)
    _check("AppHeader has no esri.com reference", "esri.com" not in header_text)
    _check(
        "AppHeader renders an inline mark (no remote <img>)",
        "<svg" in header_text,
    )


def test_route_lazy_init():
    print("\n--- Test 4: lazy 503-guarded runtime init ---")
    text = ROUTE_TS.read_text()
    post_index = text.find("export const POST")
    _check("route defines POST handler", post_index != -1)
    if post_index == -1:
        return
    body = text[post_index:]
    _check("CopilotRuntime constructed inside POST", "new CopilotRuntime" in body)
    _check("HttpAgent constructed inside POST", "new HttpAgent" in body)
    _check("POST catches backend failure (try/catch)", "try" in body and "catch" in body)
    _check(
        "POST returns 503 backend-unavailable JSON",
        "503" in body and "backend unavailable" in body,
    )
    head = text[:post_index]
    _check(
        "no runtime constructed at module scope",
        "new CopilotRuntime" not in head and "new HttpAgent" not in head,
    )


def test():
    test_testids()
    test_composer_form()
    test_no_remote_logo()
    test_route_lazy_init()
    print(f"\nResults: {PASS_COUNT} passed, {FAIL_COUNT} failed")
    if FAIL_COUNT:
        print("SOME TESTS FAILED")
        sys.exit(1)
    print("ALL TESTS PASS")


if __name__ == "__main__":
    test()
