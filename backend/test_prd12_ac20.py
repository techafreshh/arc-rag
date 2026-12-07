"""Static regression test for PRD 12/Non-Goals + AC20 (issue #128).

Run from the repo root with no services required::

    python backend/test_prd12_ac20.py

Proves the scoped revert of commit f466849 so code, docs, and the health
example agree with the PRD again:

  1. backend/src/agent.py and backend/src/main.py pin the default model to
     anthropic/claude-3.5-sonnet (env-overridable) and carry no deepseek string
  2. agent.py uses the plain two-line langfuse auth_check form (no try/except)
  3. backend/Dockerfile uses the pip install block (no uv export)
  4. frontend/Dockerfile healthchecks localhost (no 127.0.0.1)
  5. frontend/src/app/api/copilotkit/route.ts is unchanged (lazy POST + 503)
"""

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
AGENT_PY = REPO_ROOT / "backend" / "src" / "agent.py"
MAIN_PY = REPO_ROOT / "backend" / "src" / "main.py"
BACKEND_DOCKERFILE = REPO_ROOT / "backend" / "Dockerfile"
FRONTEND_DOCKERFILE = REPO_ROOT / "frontend" / "Dockerfile"
ROUTE_TS = REPO_ROOT / "frontend" / "src" / "app" / "api" / "copilotkit" / "route.ts"

PIN = "anthropic/claude-3.5-sonnet"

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


def test_model_defaults():
    print("--- Test 1: PRD-pinned default model ---")
    for path in (AGENT_PY, MAIN_PY):
        assert path.exists(), f"missing: {path}"
        text = path.read_text()
        _check(
            f"{path.name} defaults to {PIN}",
            f'os.getenv("OPENROUTER_MODEL", "{PIN}")' in text,
        )
        _check(
            f"{path.name} carries no deepseek string",
            "deepseek" not in text,
            "found deepseek",
        )


def test_langfuse_plain_check():
    print("\n--- Test 2: plain Langfuse auth_check (no try/except) ---")
    text = AGENT_PY.read_text()
    _check(
        "agent.py uses the plain auth_check form",
        "if not langfuse.auth_check():" in text,
    )
    _check(
        "agent.py has no try/except wrapper",
        "except Exception as exc" not in text,
        "found except wrapper",
    )


def test_backend_dockerfile():
    print("\n--- Test 3: backend/Dockerfile pip block ---")
    text = BACKEND_DOCKERFILE.read_text()
    _check(
        "backend Dockerfile pins pydantic-ai[ag-ui,openrouter]",
        "pydantic-ai[ag-ui,openrouter]" in text,
    )
    _check(
        "backend Dockerfile has no uv export",
        "uv export" not in text,
        "found uv export",
    )


def test_frontend_dockerfile():
    print("\n--- Test 4: frontend/Dockerfile localhost healthcheck ---")
    text = FRONTEND_DOCKERFILE.read_text()
    _check(
        "frontend healthcheck targets localhost",
        "http://localhost:3000/" in text,
    )
    _check(
        "frontend healthcheck has no 127.0.0.1",
        "127.0.0.1" not in text,
        "found 127.0.0.1",
    )


def test_route_untouched():
    print("\n--- Test 5: /api/copilotkit route unchanged ---")
    assert ROUTE_TS.exists(), f"missing: {ROUTE_TS}"
    text = ROUTE_TS.read_text()
    _check("route defines POST handler", "export const POST" in text)
    _check("route dispatches via handleRequest", "handleRequest" in text)
    _check(
        "route returns caught 503 backend-unavailable JSON",
        "status: 503" in text and "backend unavailable" in text,
    )


def main():
    test_model_defaults()
    test_langfuse_plain_check()
    test_backend_dockerfile()
    test_frontend_dockerfile()
    test_route_untouched()
    print(f"\nResults: {PASS_COUNT} passed, {FAIL_COUNT} failed")
    if FAIL_COUNT:
        print("SOME TESTS FAILED")
        sys.exit(1)
    print("ALL TESTS PASS")


if __name__ == "__main__":
    main()
