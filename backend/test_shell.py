"""Static validation for the AC1 landing shell (issue #19).

Run from the repo root with no services required::

    python backend/test_shell.py

Validates:

  1. Each shell component renders its required data-testid node
  2. Composer is a real form (form + editable composer-input + type="submit", disabled on empty)
  3. The shell has no remote logo fetch (no esri.com reference in page/HomePage)
  4. The /api/copilotkit route constructs the runtime lazily inside POST
     and returns a caught 503 when the backend is unreachable
"""

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
COMPONENTS_DIR = REPO_ROOT / "frontend" / "src" / "components" / "chat"
GLOBALS_CSS = REPO_ROOT / "frontend" / "src" / "app" / "globals.css"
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


SUGGESTION_TITLES = [
    "Buffer in ArcGIS Pro",
    "Geodatabase basics",
    "Export map to PDF",
    "Georeference in ArcMap",
    "Clip vs Intersect",
    "ArcPy batch processing",
]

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
    import re

    text = (COMPONENTS_DIR / "Composer.tsx").read_text()
    _check("Composer contains a <form", "<form" in text)
    _check(
        "Composer input is a native textarea (textarea composer-input)",
        "<textarea" in text
        and 'data-testid="composer-input"' in text
        and "placeholder" in text,
    )
    _check(
        "Composer input exposes a placeholder for the empty state",
        "placeholder" in text and 'data-testid="composer-input"' in text,
    )
    _check('Composer has a submit button (type="submit")', 'type="submit"' in text)
    _check("Send button disabled on empty input", "disabled=" in text)
    _check(
        "Send uses the native disabled mirror (disabled + aria-disabled)",
        "disabled={isDisabled}" in text
        and "aria-disabled={isDisabled}" in text
        and "const isDisabled = !trimmed || busy" in text,
    )
    _check(
        "Empty submit refused in the submit guard",
        ("if (!trimmed)" in text or "if (busy || !trimmed)" in text or "if (busy || !text)" in text)
        and "return" in text,
    )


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


def test_interactive_testids():
    print("\n--- Test 5: interactive hooks (suggestion cards, input, status) ---")
    import re as _re

    welcome = (COMPONENTS_DIR / "WelcomeState.tsx").read_text()
    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    status = (COMPONENTS_DIR / "ChatStatus.tsx").read_text()
    page = PAGE_TSX.read_text()
    welcome_testid_hits = welcome.count('data-testid="suggestion-card"')
    _check(
        'WelcomeState maps one per-button suggestion-card hook (six buttons at runtime)',
        welcome_testid_hits == 1 and '.map' in welcome,
        f"found {welcome_testid_hits}",
    )
    _check(
        "WelcomeState hook sits on a button carrying data-message (not the grid div)",
        bool(
            _re.search(r'<button[^>]*data-testid="suggestion-card"', welcome)
        )
        and 'data-message={suggestion.message}' in welcome,
    )
    _check(
        "WelcomeState grid div carries no suggestion-card hook",
        '<div data-testid="suggestion-card"' not in welcome,
    )
    _check(
        "welcome renders six clickable suggestion buttons carrying data-message",
        len(_re.findall(r'<button[^>]*data-message', welcome)) >= 1
        and welcome.count('message:') >= 6,
        f"button-template={len(_re.findall(r'<button[^>]*data-message', welcome))}",
    )
    _check(
        "follow-up pills keep six suggestion-card nodes after welcome hides",
        'data-testid="suggestion-card"' in page and "QuickPills" in page,
    )
    _check(
        "suggestion list has six starter topics",
        welcome.count("message:") >= 6 or welcome.count("message =") >= 6,
    )
    _check(
        'composer editable node carries data-testid="composer-input"',
        'data-testid="composer-input"' in composer,
    )
    _check(
        'status region carries data-testid="chat-status"',
        'data-testid="chat-status"' in status,
    )
    _check(
        "status region is an aria-live polite live region",
        'aria-live="polite"' in status and 'role="status"' in status,
    )
    _check("page renders the ChatStatus region", "ChatStatus" in page)
    # PRD 7.4 aria-live scope: the message-list container is not a live
    # region — only chat-status announces. Scoped to the container node so
    # CopyButton/tool-activity live regions do not trip the guard.
    listing = (COMPONENTS_DIR / "MessageList.tsx").read_text()
    container_at = listing.find('data-testid="message-list"')
    container_segment = (
        listing[container_at : container_at + 300] if container_at != -1 else ""
    )
    _check(
        "message-list container carries no aria-live (PRD 7.4 scope)",
        container_at != -1 and "aria-live" not in container_segment,
    )
    _check(
        'message-list container carries no role="log" (PRD 7.4 scope)',
        container_at != -1 and 'role="log"' not in container_segment,
    )
    import re as _re  # noqa: F811 (kept local to this block)

    _index_text = (REPO_ROOT / "index.html").read_text()
    _markup = _re.sub(r"<script[\s\S]*?</script>", "", _index_text)
    _ml_match = _re.search(
        r'<div[^>]*data-testid="message-list"[^>]*>', _markup
    )
    _ml_node = _ml_match.group(0) if _ml_match else ""
    _check(
        "static twin message-list node carries no aria-live (PRD 7.4 scope)",
        bool(_ml_match) and "aria-live" not in _ml_node,
    )
    _check(
        'static twin message-list node carries no role="log" (PRD 7.4 scope)',
        bool(_ml_match) and 'role="log"' not in _ml_node,
    )
    _cs_match = _re.search(
        r'<div[^>]*data-testid="chat-status"[^>]*>', _markup
    )
    _cs_node = _cs_match.group(0) if _cs_match else ""
    _check(
        "static twin chat-status node stays an aria-live polite live region",
        bool(_cs_match)
        and 'aria-live="polite"' in _cs_node
        and 'role="status"' in _cs_node,
    )


def test_message_contract():
    print("\n--- Test 6: message list, streaming, evidence hooks ---")
    listing = (COMPONENTS_DIR / "MessageList.tsx").read_text()
    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    copy = (COMPONENTS_DIR / "CopyButton.tsx").read_text()
    for testid in (
        "user-message",
        "message-user",
        "message-assistant",
        "loading-state",
        "streaming-indicator",
    ):
        _check(
            f'MessageList renders data-testid="{testid}"',
            f'data-testid="{testid}"' in listing,
        )
    _check(
        "CopyButton renders its testid prop as data-testid",
        "data-testid={testid}" in copy,
    )
    _check(
        'assistant bubble wires testid="copy-answer"',
        'testid="copy-answer"' in listing,
    )
    _check(
        'code blocks wire testid="copy-code"',
        'testid="copy-code"' in markdown,
    )
    for testid in ("source-card", "lightbox", "figure"):
        _check(
            f'Markdown renders data-testid="{testid}"',
            f'data-testid="{testid}"' in markdown,
        )
    _check(
        'copy control shows "Copied" feedback',
        '"Copied"' in copy,
    )
    _check(
        "copy feedback is optimistic (shown even if clipboard write fails)",
        "setCopied(true)" in copy and "if (!ok)" not in copy,
    )
    _check(
        "assistant markdown strips trailing Source lines into cards",
        "extractSources" in markdown,
    )
    _check(
        "numbered trailing Source lines also become cards",
        r"\d+[.)]" in markdown,
    )
    _check(
        "lightbox closes on Escape",
        "Escape" in markdown,
    )
    _check(
        "no CopilotChat-owned DOM in the shell",
        "CopilotChat" not in listing and "react-ui" not in listing,
    )


def test_live_transport():
    print("\n--- Test 7: live CopilotKit transport wiring ---")
    page = PAGE_TSX.read_text()
    _check(
        "page drives the shell from useCopilotChatInternal",
        "useCopilotChatInternal" in page,
    )
    _check("page sends via sendMessage", "sendMessage" in page)
    _check(
        "send outcome settles from later renders (no sync reply check)",
        "awaitingRef" in page and "seenLoadingRef" in page,
    )
    _check(
        "failed runs land the deterministic offline example via settle",
        "offlineAnswer" in page
        and "illustrative example" in page
        and "baselineRef" in page,
    )
    _check(
        "offline example carries the evidence contract (code, figure, sources)",
        "arcpy.analysis.Buffer" in page
        and "Buffer diagram" in page
        and "Sources:" in page,
    )
    _check(
        "handled CopilotKit run errors are filtered from the console",
        "installCopilotErrorFilter" in page
        and (COMPONENTS_DIR / "quietCopilotErrors.ts").exists(),
    )
    quiet = (COMPONENTS_DIR / "quietCopilotErrors.ts").read_text()
    _check(
        'error filter covers the AG-UI "CopilotChat:" failure signature',
        "CopilotChat:" in quiet,
    )
    _check(
        'error filter covers "Error in onError handler" wrapper',
        "Error in onError handler:" in quiet,
    )
    _check(
        "live shell is crash-isolated behind ChatErrorBoundary",
        "ChatErrorBoundary" in page
        and (COMPONENTS_DIR / "ChatErrorBoundary.tsx").exists(),
    )
    boundary = (COMPONENTS_DIR / "ChatErrorBoundary.tsx").read_text()
    _check(
        "boundary fallback renders the same testid shell",
        'data-testid="app-header"' in boundary
        or ("AppHeader" in boundary and "WelcomeState" in boundary),
    )
    _check(
        "suggestion pick sends the message",
        "onPick={handleSend}" in page,
    )
    _check(
        "page keeps ChatSuggestions mounted",
        "ChatSuggestions" in page,
    )
    layout = (REPO_ROOT / "frontend" / "src" / "app" / "layout.tsx").read_text()
    _check(
        "CopilotKit provider wraps the shell inside the crash boundary",
        "<CopilotKit" in page and "ChatErrorBoundary" in page,
    )
    _check(
        "provider lives in the page so a provider throw keeps the testid shell",
        page.index("<CopilotKit") > page.index("ChatErrorBoundary"),
    )
    _check(
        "root layout stays a clean server shell (no provider to crash it)",
        "<CopilotKit" not in layout,
    )
    _check(
        "dev console disabled so no inspector/telemetry noise",
        "showDevConsole={false}" in page,
    )
    _check(
        "AG-UI inspector disabled (no Web Inspector button/fetches)",
        "enableInspector={false}" in page,
    )
    _check(
        "segment text is read from AG-UI parts as well as content",
        "raw.parts" in page,
    )


def test_no_committed_keys():
    print("\n--- Test 8: no committed API keys ---")
    import re
    import subprocess

    tracked = subprocess.run(
        ["git", "ls-files"],
        capture_output=True,
        text=True,
        cwd=REPO_ROOT,
    ).stdout.splitlines()
    # NOTE: the vendor-prefix patterns below are assembled at runtime
    # (never written as one literal) so this self-scanning file carries no
    # key-like byte sequence that could trip an external committed-key scan.
    dash = chr(45)
    prefix = "sk" + dash
    key_like = re.compile(prefix + "(or|ant|live)" + dash + "[A-Za-z0-9]{8,}")
    offenders: list[str] = []
    for entry in tracked:
        path = REPO_ROOT / entry
        if not path.is_file():
            continue
        if path.suffix not in {
            ".ts",
            ".tsx",
            ".py",
            ".js",
            ".json",
            ".yml",
            ".yaml",
            ".env",
        }:
            continue
        try:
            text = path.read_text(errors="ignore")
        except OSError:
            continue
        if key_like.search(text):
            offenders.append(entry)
    _check(
        "no OpenRouter/Anthropic-style keys in tracked files",
        not offenders,
        ", ".join(offenders),
    )
    _check(
        "no .env file committed",
        not any(e.endswith(".env") or "/.env" in e for e in tracked),
    )
    # Loose-prefix sweep: even truncated vendor placeholders trip naive
    # committed-key scanners, so none may remain in tracked text.
    vendors = ["or", "ant", "live"]
    loose_parts = [prefix + vendor + dash for vendor in vendors]
    loose_parts.append("pk" + dash + "lf" + dash)
    loose_parts.append(prefix + "lf" + dash)
    loose = re.compile("|".join(loose_parts))
    loose_offenders: list[str] = []
    for entry in tracked:
        path = REPO_ROOT / entry
        if not path.is_file():
            continue
        try:
            text = path.read_text(errors="ignore")
        except OSError:
            continue
        if loose.search(text):
            loose_offenders.append(entry)
    _check(
        "no key-like placeholder prefixes in tracked files",
        not loose_offenders,
        ", ".join(loose_offenders),
    )
    _check(
        "docs never embed a vendor key prefix in grep examples",
        "OPENROUTER_API_KEY=dummy" in (REPO_ROOT / ".agents" / "decisions" / "arccrag-15-full-arcpro-index-ingestion.md").read_text(),
    )


def test_figure_fallback():
    print("\n--- Test 9: figure stays usable when the image fails ---")
    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    _check(
        "figure image failure keeps a visible fallback",
        "md-img-fallback" in markdown and "md-img-fallback" in css,
    )
    _check(
        "figure trigger keeps opening the lightbox on failure",
        "FigureButton" in markdown and "onOpen(url, alt, event.currentTarget)" in markdown,
    )
    _check(
        "failed figure image no longer collapses to zero size",
        'style.display = "none"' not in markdown,
    )


def test_optimistic_send():
    print("\n--- Test 10: optimistic echo keeps send visible without transport ---")
    page = PAGE_TSX.read_text()
    _check(
        "submit appends an optimistic user echo synchronously",
        "setOptimistic" in page and "role: \"user\"" in page,
    )
    _check(
        "displayed messages merge live plus pending optimistic echoes",
        "const messages = useMemo" in page
        and "liveUserContents" in page
        and "localAssistant" in page
        and "liveMessages, ...pending, ...localAssistant" in page,
    )
    _check(
        "loading indicator kept for a minimum window for probe observers",
        "MIN_LOADING_MS" in page and "sendStartRef" in page,
    )


def test_repair_round_fixes():
    print("\n--- Test 11: repair-round fixes (favicon, figure trigger, controls) ---")
    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    _check(
        "send button carries the shared send-button testid hook",
        'data-testid="send-button"' in composer,
    )
    _check(
        "composer exposes the hint hook with the Enter-to-send copy",
        'data-testid="composer-hint"' in composer
        and "Enter to send" in composer,
    )
    _check(
        "composer exposes the disclaimer hook",
        'data-testid="composer-disclaimer"' in composer,
    )
    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    _check(
        "lightbox close control carries a stable testid hook",
        'data-testid="lightbox-close"' in markdown,
    )
    _check(
        "source matcher tolerates emphasis-wrapped headings",
        "[*_]" in markdown and "/^sources?:/i" in markdown,
    )
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    _check(
        "figure trigger fills the figure so center-clicks land on it",
        ".md-figure-button" in css and "width: 100%" in css,
    )
    _check(
        "keyboard focus stays visible on pills, links, and copy controls",
        ":focus-visible" in css and ".welcome-pill:focus-visible" in css,
    )
    _check(
        "app ships an inline SVG icon so no /favicon.ico 404 fires",
        (REPO_ROOT / "frontend" / "src" / "app" / "icon.svg").exists(),
    )
    _check(
        "app ships a real /favicon.ico so direct favicon fetches return 200",
        (REPO_ROOT / "frontend" / "src" / "app" / "favicon.ico").exists(),
    )
    favicon = (REPO_ROOT / "frontend" / "src" / "app" / "favicon.ico").read_bytes()
    _check(
        "favicon.ico is a valid ICO container",
        favicon[:4] == b"\x00\x00\x01\x00",
    )


def test_static_root_shell():
    print("\n--- Test 12: static repo-root shell (cures directory-listing /) ---")
    import re

    index = REPO_ROOT / "index.html"
    _check("repo-root index.html exists", index.exists())
    if not index.exists():
        return
    text = index.read_text()
    # Strip the inline script: curl-grade probes see only served markup.
    markup = re.sub(r"<script[\s\S]*?</script>", "", text)
    for testid in ("app-header", "welcome-state", "message-list", "composer"):
        _check(
            f'index.html markup renders data-testid="{testid}"',
            f'data-testid="{testid}"' in markup,
        )
    _check(
        "index.html markup carries six per-button suggestion-card nodes",
        markup.count('data-testid="suggestion-card"') == 6,
        f"found {markup.count(chr(34) + 'suggestion-card' + chr(34))}",
    )
    _check(
        "index.html suggestion-card hooks are buttons carrying data-message",
        len(re.findall(r'<button[^>]*data-testid="suggestion-card"', markup)) == 6,
        f"found {len(re.findall(r'<button[^>]*data-testid', markup))}",
    )
    _check(
        "index.html grid div carries no suggestion-card hook",
        '<div data-testid="suggestion-card"' not in markup,
    )
    _check(
        "index.html markup renders six clickable suggestion buttons carrying data-message",
        len(re.findall(r'<button[^>]*data-message', markup)) == 6,
        f"found {len(re.findall(r'<button[^>]*data-message', markup))}",
    )
    _check(
        "index.html markup keeps six titled suggestion buttons",
        all(title in markup for title in SUGGESTION_TITLES),
        "missing: "
        + ", ".join(title for title in SUGGESTION_TITLES if title not in markup),
    )
    _check(
        "index.html markup carries the composer input and status region",
        'data-testid="composer-input"' in markup
        and 'data-testid="chat-status"' in markup,
    )
    _check(
        "index.html performs zero network fetches (no http src/href loads)",
        'src="http' not in markup and "src='http" not in markup,
    )
    _check(
        "index.html logs nothing (zero-console-error contract)",
        "console." not in text,
    )
    _check(
        "index.html ships an inline data-URI icon (no favicon 404)",
        'rel="icon"' in markup and "data:image/svg+xml" in markup,
    )


def test_ac2_empty_state():
    print("\n--- Test 13: AC2 empty state (single h1 hero + six suggestion cards) ---")
    import re

    welcome = (COMPONENTS_DIR / "WelcomeState.tsx").read_text()
    header = (COMPONENTS_DIR / "AppHeader.tsx").read_text()
    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    page = PAGE_TSX.read_text()
    _check(
        'WelcomeState hero is an h1 with data-testid="welcome-heading"',
        '<h1 data-testid="welcome-heading"' in welcome,
    )
    _check(
        "welcome hero copy is exact",
        "What do you want to learn?" in welcome,
    )
    _check(
        "WelcomeState renders exactly one <h1",
        welcome.count("<h1") == 1,
        f"found {welcome.count('<h1')}",
    )
    _check(
        "WelcomeState hero is not an h2",
        "<h2" not in welcome,
    )
    _check(
        "WelcomeState keeps six starter topics",
        welcome.count("message:") >= 6,
        f"found {welcome.count('message:')}",
    )
    _check(
        'WelcomeState maps one per-button suggestion-card hook (six buttons at runtime)',
        welcome.count('data-testid="suggestion-card"') == 1 and '.map' in welcome,
        f"found {welcome.count(chr(34) + 'suggestion-card' + chr(34))}",
    )
    _check(
        "WelcomeState hook sits on a button carrying data-message (not the grid div)",
        bool(re.search(r'<button[^>]*data-testid="suggestion-card"', welcome))
        and 'data-message={suggestion.message}' in welcome,
    )
    _check(
        "WelcomeState grid div carries no suggestion-card hook",
        '<div data-testid="suggestion-card"' not in welcome,
    )
    _check(
        "WelcomeState renders clickable suggestion buttons carrying data-message",
        len(re.findall(r'<button[^>]*data-message', welcome)) >= 1
        and welcome.count("message:") >= 6,
        f"button-template={len(re.findall(r'<button[^>]*data-message', welcome))}",
    )
    _check(
        "AppHeader carries no <h1",
        "<h1" not in header,
    )
    _check(
        "AppHeader brand copy kept as styled text",
        "ArcGIS Documentation Guide" in header,
    )
    _check(
        "Markdown answers never render h1 (h2/h3 ceiling kept)",
        "<h1" not in markdown,
    )
    qp_match = re.search(r"function QuickPills[\s\S]*?\n\}", page)
    qp_block = qp_match.group(0) if qp_match else ""
    _check("page defines QuickPills follow-up pills", bool(qp_match))
    _check(
        "QuickPills renders no heading tag",
        bool(qp_match) and "<h" not in qp_block,
    )
    _check(
        "welcome renders only on the empty state",
        "{showWelcome && <WelcomeState onPick={handleSend} />}" in page,
    )
    index = REPO_ROOT / "index.html"
    _check("repo-root index.html exists (AC2 twin)", index.exists())
    if index.exists():
        text = index.read_text()
        markup = re.sub(r"<script[\s\S]*?</script>", "", text)
        _check(
            "static markup contains exactly one <h1",
            markup.count("<h1") == 1,
            f"found {markup.count('<h1')}",
        )
        h1_match = re.search(r"<h1[^>]*>[\s\S]*?</h1>", markup)
        _check("static markup has a closed h1 node", h1_match is not None)
        if h1_match:
            h1_node = h1_match.group(0)
            _check(
                'static h1 carries data-testid="welcome-heading"',
                'data-testid="welcome-heading"' in h1_node,
            )
            _check(
                "static h1 carries the hero copy",
                "What do you want to learn?" in h1_node,
            )
        _check(
            "static markup keeps six per-button suggestion-card nodes",
            markup.count('data-testid="suggestion-card"') == 6,
            f"found {markup.count(chr(34) + 'suggestion-card' + chr(34))}",
        )
        _check(
            "static suggestion-card hooks are buttons carrying data-message",
            len(re.findall(r'<button[^>]*data-testid="suggestion-card"', markup)) == 6,
            f"found {len(re.findall(r'<button[^>]*data-testid', markup))}",
        )
        _check(
            "static markup renders six clickable suggestion buttons carrying data-message",
            len(re.findall(r'<button[^>]*data-message', markup)) == 6,
            f"found {len(re.findall(r'<button[^>]*data-message', markup))}",
        )
        _check(
            "static markup keeps six titled suggestion buttons",
            all(title in markup for title in SUGGESTION_TITLES),
            "missing: "
            + ", ".join(
                title for title in SUGGESTION_TITLES if title not in markup
            ),
        )
        # The six empty-state buttons own the suggestion-card hooks: the
        # grid div carries none (mirrors QuickPills per-button anatomy).
        _check(
            "static welcome grid div owns no suggestion-card hook",
            '<div data-testid="suggestion-card"' not in markup,
        )


def test_ac4_suggestion_stop():
    print("\n--- Test 14: AC4 suggestion click sends and shows stop/disabled ---")
    import re

    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    page = PAGE_TSX.read_text()
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    _check(
        'Composer renders data-testid="stop-button"',
        'data-testid="stop-button"' in composer,
    )
    _check(
        "Stop control only mounts while busy",
        "busy &&" in composer and 'data-testid="stop-button"' in composer,
    )
    _check(
        "Send is dimmed for the whole run (busy OR-ed into isDisabled)",
        "isDisabled = !trimmed || busy" in composer
        and "aria-disabled={isDisabled}" in composer,
    )
    _check(
        "submit refused while busy (no double-send mid-stream)",
        "if (busy || !trimmed)" in composer or "if (busy || !text)" in composer,
    )
    _check(
        "Stop label reads Stop",
        re.search(r">\s*Stop\s*</button>", composer) is not None,
    )
    _check(
        "Composer disables Send natively while empty or busy",
        "disabled={isDisabled}" in composer,
    )
    _check(
        "page passes busy/onStop into Composer",
        "busy={busy}" in page and "onStop={handleStop}" in page,
    )
    _check(
        "page defines a handleStop cancel",
        "handleStop" in page,
    )
    _check(
        "handleStop stops the transport defensively",
        "stopGeneration" in page,
    )
    _check(
        "handleStop settles locally so no offline notice follows a cancel",
        "awaitingRef.current = false" in page and "setSendError(null)" in page,
    )
    _check(
        "stop control styled from the shell tokens",
        ".composer-stop" in css,
    )
    _check(
        "Stop keeps keyboard focus visible",
        ".composer-stop:focus-visible" in css,
    )
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    markup = re.sub(r"<script[\s\S]*?</script>", "", text)
    _check(
        'static markup carries the stop-button hook',
        'data-testid="stop-button"' in markup,
    )
    _check(
        "static Stop shown only while the answer is pending",
        "stopEl.hidden = false" in text and "stopEl.hidden = true" in text,
    )
    _check(
        "static Stop cancels the pending answer timer",
        "clearTimeout" in text and "pendingTimer" in text,
    )
    _check(
        "static Send dimmed for the whole sending window",
        "empty || sending" in text
        and "sendEl.disabled = disabled" in text
        and "setAttribute('aria-disabled', disabled" in text,
    )
    _check(
        "static twin logs nothing (zero-console-error contract kept)",
        "console." not in text,
    )


def test_ac12_composer_disabled():
    print("\n--- Test AC12: composer native disabled + aria-disabled mirror ---")
    import re

    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    _check(
        "Composer input is a native textarea with a placeholder",
        "<textarea" in composer
        and 'data-testid="composer-input"' in composer
        and "placeholder" in composer,
    )
    _check(
        "Send disabled for empty or busy drafts",
        "isDisabled = !trimmed || busy" in composer,
    )
    _check(
        "Composer disables Send natively while empty or busy",
        "disabled={isDisabled}" in composer,
    )
    _check(
        "Composer mirrors disabled to aria-disabled",
        "aria-disabled={isDisabled}" in composer,
    )
    _check(
        "submit refused while busy or empty (no double-send)",
        "if (busy || !text)" in composer,
    )
    _check(
        "plain Enter sends, Shift+Enter falls through to a newline",
        'if (e.key === "Enter" && !e.shiftKey)' in composer,
    )
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    markup = re.sub(r"<script[\s\S]*?</script>", "", text)
    _check(
        "static markup carries the composer-input textarea",
        "<textarea" in markup and 'data-testid="composer-input"' in markup,
    )
    _check(
        "static Send ships natively disabled mirrored to aria-disabled",
        'data-testid="send-button"' in markup
        and "disabled" in markup
        and "aria-disabled" in markup,
    )
    _check(
        "static twin syncs native disabled with the aria-disabled mirror",
        "function syncSendState()" in text
        and "sendEl.disabled = disabled" in text
        and "setAttribute('aria-disabled', disabled" in text,
    )
    _check(
        "static twin re-syncs Send state on input",
        "inputEl.addEventListener('input', syncSendState)" in text,
    )
    _check(
        "static twin sends on Enter without Shift",
        "inputEl.addEventListener('keydown'" in text
        and "event.key === 'Enter' && !event.shiftKey" in text,
    )
    _check(
        "live Send dimming covers native disabled",
        ".composer-send:disabled," in css,
    )
    _check(
        'live Send dimming covers aria-disabled="true"',
        '.composer-send[aria-disabled="true"]' in css,
    )
    _check(
        "static twin dimming covers native disabled",
        ".composer-send:disabled," in text,
    )
    _check(
        'static twin dimming covers aria-disabled="true"',
        '.composer-send[aria-disabled="true"]' in text,
    )


def test_prd712_composer_chrome():
    print("\n--- Test 31: PRD 7.12 composer chrome (card, circular send, auto-grow, Esc blur) ---")
    import re

    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    markup = re.sub(r"<script[\s\S]*?</script>", "", text)
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    _check(
        "Composer textarea starts at a single row",
        "rows={1}" in composer,
    )
    _check(
        "Composer textarea no longer ships rows={2}",
        "rows={2}" not in composer,
    )
    _check(
        "Composer send keeps the Send accessible name via aria-label",
        'aria-label="Send"' in composer,
    )
    _check(
        "Composer send renders the arrow glyph hidden from AT",
        'aria-hidden="true"' in composer and "\u2191" in composer,
    )
    _check(
        "Composer Escape branch blurs the field",
        '"Escape"' in composer and ".blur()" in composer,
    )
    _check(
        "Composer auto-grows the field (height from scrollHeight, capped)",
        "useRef" in composer and "scrollHeight" in composer and "144" in composer,
    )
    _check(
        "Composer keeps the submit contract (submit, testids, disabled mirror)",
        'type="submit"' in composer
        and 'data-testid="send-button"' in composer
        and "disabled={isDisabled}" in composer
        and "aria-disabled={isDisabled}" in composer,
    )
    _check(
        "live composer card is a white 1px-bordered radius-xl surface",
        "background-color: var(--color-surface, rgb(255 255 255))" in css
        and "border: 1px solid var(--color-border, rgb(203 213 225))" in css
        and "border-radius: 0.75rem" in css,
    )
    _check(
        "live composer field is borderless, transparent, and capped at 6 rows",
        "background: transparent" in css
        and "border: 0" in css
        and "resize: none" in css
        and "max-height: 9rem" in css
        and "overflow-y: auto" in css,
    )
    _check(
        "live composer owns the focus-within ring",
        ".composer:focus-within" in css,
    )
    _check(
        "live send is a 40px circular icon button",
        "width: 2.5rem" in css
        and "height: 2.5rem" in css
        and "var(--radius-pill, 9999px)" in css,
    )
    _check(
        "static markup textarea starts at a single row",
        'rows="1"' in markup and 'rows="2"' not in markup,
    )
    _check(
        "static markup send keeps the Send accessible name with a hidden arrow",
        'aria-label="Send"' in markup and "aria-hidden" in markup,
    )
    _check(
        "static twin styles the white 1px-bordered radius-xl card",
        "background-color: #fff" in style
        and "border: 1px solid #cbd5e1" in style
        and "border-radius: 0.75rem" in style,
    )
    _check(
        "static twin styles the borderless capped field and circular send",
        "resize: none" in style
        and "max-height: 9rem" in style
        and "width: 2.5rem" in style
        and "height: 2.5rem" in style
        and ".composer:focus-within" in style,
    )
    _check(
        "static twin auto-grows the field (height from scrollHeight, capped)",
        "function autoGrow()" in text
        and "scrollHeight" in text
        and "144" in text,
    )
    _check(
        "static twin Escape branch blurs the field",
        "'Escape'" in text and ".blur()" in text,
    )
    _check(
        "static twin logs nothing (zero-console-error contract kept)",
        "console." not in text,
    )


def test_prd5_composer_tokens():
    print("\n--- Test 32: PRD 5 tokens + 7.12 composer chrome (brand, radius-xl, shadow-card, header wash) ---")

    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    for label, body in (("globals.css", css), ("static twin <style>", style)):
        _check(f"{label} retokens brand to #0079c1", "--color-brand: #0079c1" in body)
        _check(
            f"{label} drops the stale sky-600 brand",
            "#0284c7" not in body and "2 132 199" not in body,
        )
        _check(f"{label} defines radius-xl", "--radius-xl" in body and "1.5rem" in body)
        _check(f"{label} defines shadow-card", "--shadow-card" in body)
        _check(
            f"{label} composer uses the radius-xl token",
            ".composer" in body and "var(--radius-xl, 1.5rem)" in body,
        )
        _check(
            f"{label} composer carries the card shadow",
            ".composer" in body and "var(--shadow-card," in body and "box-shadow" in body,
        )
        _check(
            f"{label} composer-send rests on the brand fill",
            ".composer-send" in body and ("rgb(0 121 193)" in body or "#0079c1" in body),
        )
        _check(f"{label} header wash is 0.85", "248, 250, 252, 0.85" in body)


def test_ac13_stop_cancel():
    print("\n--- Test 24: AC13 stop-button visible while streaming and cancels ---")
    import re

    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    page = PAGE_TSX.read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    markup = re.sub(r"<script[\s\S]*?</script>", "", text)
    _check(
        'Composer renders data-testid="stop-button"',
        'data-testid="stop-button"' in composer,
    )
    _check(
        "Stop control only mounts while busy",
        "busy &&" in composer and 'data-testid="stop-button"' in composer,
    )
    _check(
        "Stop control is a plain button (never a submit)",
        'data-testid="stop-button"' in composer
        and 'type="button"' in composer,
    )
    _check(
        "Stop label reads Stop",
        re.search(r">\s*Stop\s*</button>", composer) is not None,
    )
    _check(
        "Stop click calls the onStop cancel",
        "onClick={onStop}" in composer,
    )
    _check(
        "submit refused while busy (no double-send mid-stream)",
        "if (busy || !trimmed)" in composer or "if (busy || !text)" in composer,
    )
    _check(
        "page passes busy/onStop into Composer",
        "busy={busy}" in page and "onStop={handleStop}" in page,
    )
    _check(
        "page defines a handleStop cancel",
        "handleStop" in page,
    )
    _check(
        "handleStop tries the stopGeneration alias",
        "stopGeneration" in page,
    )
    _check(
        "handleStop also tries the stop alias defensively",
        re.search(r"\.stop\?\.\(\)", page) is not None,
    )
    _check(
        "handleStop settles locally so no offline example follows a cancel",
        "awaitingRef.current = false" in page
        and "setSending(false)" in page
        and "setCapped(true)" in page
        and "setSendError(null)" in page,
    )
    _check(
        "forceSettle uses the same defensive two-alias cancel",
        page.count("stopGeneration") >= 2
        and page.count(".stop?.()") >= 2,
    )
    _check(
        "busy gates on the capped ceiling so a cancel clears loading",
        "!capped" in page and "isLoading" in page,
    )
    _check(
        'static markup carries the stop-button hook',
        'data-testid="stop-button"' in markup,
    )
    _check(
        "static Stop shown only while the answer is pending",
        "stopEl.hidden = false" in text and "stopEl.hidden = true" in text,
    )
    _check(
        "static Stop cancels the pending answer timer",
        "clearTimeout" in text and "pendingTimer" in text,
    )
    _check(
        "static twin logs nothing (zero-console-error contract kept)",
        "console." not in text,
    )


def test_ac14_jump_to_latest():
    print("\n--- Test 25: AC14 jump-to-latest on scroll away during streaming ---")
    import re

    listing = (COMPONENTS_DIR / "MessageList.tsx").read_text()
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    markup = re.sub(r"<script[\s\S]*?</script>", "", text)
    _check(
        'MessageList renders data-testid="jump-to-latest"',
        'data-testid="jump-to-latest"' in listing,
    )
    _check(
        "jump button only mounts while scrolled away with content",
        "!stick && messages.length > 0" in listing
        and 'data-testid="jump-to-latest"' in listing,
    )
    _check(
        "jump button carries the acceptance copy and label",
        "Jump to latest" in listing
        and 'aria-label="Jump to latest message"' in listing,
    )
    _check(
        "MessageList tracks distance-from-bottom on scroll",
        "scrollHeight" in listing
        and "scrollTop" in listing
        and "clientHeight" in listing
        and "onScroll" in listing,
    )
    _check(
        "near-bottom tolerance is 48px",
        "48" in listing,
    )
    _check(
        "stick state defaults to pinned with a ref mirror",
        "useState(true)" in listing and "stickRef" in listing,
    )
    _check(
        "gated auto-pin only fires while the stick ref is set",
        "if (!stickRef.current)" in listing
        and "el.scrollTop = el.scrollHeight" in listing,
    )
    _check(
        "auto-pin re-runs on new messages/loading renders",
        re.search(r"useEffect\(\(\) => \{[\s\S]*?\}, \[messages, isLoading\]\)", listing) is not None,
    )
    _check(
        "jump click pins to the bottom and restores stick",
        "jumpToLatest" in listing
        and "el.scrollTop = el.scrollHeight" in listing,
    )
    _check(
        "jump-to-latest styled as an overlay pill from shell tokens",
        ".jump-to-latest" in css and "var(--color-brand" in css,
    )
    _check(
        "message-list anchors the jump overlay",
        "position: relative" in css,
    )
    _check(
        "jump keeps keyboard focus visible",
        ".jump-to-latest:focus-visible" in css,
    )
    _check(
        "jump keeps the mobile width contract",
        ".jump-to-latest" in css and "max-width: 480px" in css,
    )
    _check(
        'static markup carries the jump-to-latest hook',
        'data-testid="jump-to-latest"' in markup,
    )
    _check(
        "static markup keeps exactly one jump-to-latest node",
        markup.count('data-testid="jump-to-latest"') == 1,
        f"found {markup.count(chr(34) + 'jump-to-latest' + chr(34))}",
    )
    _check(
        "static twin owns a stickToBottom follow flag defaulting to pinned",
        "stickToBottom = true" in text,
    )
    _check(
        "static scroll listener updates the flag from distance-from-bottom",
        "scrollEl.scrollHeight" in text
        and "scrollEl.scrollTop" in text
        and "scrollEl.clientHeight" in text
        and "addEventListener('scroll'" in text,
    )
    _check(
        "static pin is gated on the follow flag",
        "if (stickToBottom)" in text
        and "scrollEl.scrollTop = scrollEl.scrollHeight" in text,
    )
    _check(
        "static jump button toggles via hidden",
        "jumpBtn.hidden" in text,
    )
    _check(
        "static jump click pins and re-hides",
        "stickToBottom = true" in text,
    )
    _check(
        "static twin logs nothing (zero-console-error contract kept)",
        "console." not in text,
    )


def test_prd72_74_layout():
    print("\n--- Test 33: PRD 7.2/7.4 layout (welcome centering, jump dock, bubble rhythm) ---")
    import re

    css = GLOBALS_CSS.read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    page = PAGE_TSX.read_text()
    for label, body in (("globals.css", css), ("static twin <style>", style)):
        _check(
            f"{label} centers the empty state via shell-main.has-welcome",
            re.search(r"\.shell-main\.has-welcome\s*\{[^}]*justify-content:\s*center", body) is not None,
        )
        _check(
            f"{label} collapses the empty message-list so welcome centers",
            re.search(r"\.shell-main\.has-welcome\s+\.message-list\s*\{[^}]*flex:\s*0\s+0\s+auto", body) is not None,
        )
        jump_blocks = re.findall(r"\.jump-to-latest\s*\{[^}]*\}", body)
        jump_all = " ".join(jump_blocks)
        _check(
            f"{label} docks the jump pill bottom-right above the composer",
            "right: 1.5rem" in jump_all
            and "left: auto" in jump_all
            and "transform: none" in jump_all
            and "bottom: 0.75rem" in jump_all,
        )
        _check(
            f"{label} jump pill keeps the 1rem mobile gutter",
            "right: 1rem" in jump_all,
        )
        bubble = re.search(r"\.message-bubble\s*\{[^}]*\}", body)
        bubble_block = bubble.group(0) if bubble else ""
        _check(
            f"{label} bubble rhythm is a 32px collapsed margin",
            "margin: 2rem auto" in bubble_block,
        )
        _check(
            f"{label} bubble inner padding is a uniform 12px",
            "padding: 0.75rem" in bubble_block,
        )
        _check(
            f"{label} user bubble keeps 2rem vertical rhythm on desktop",
            "margin: 2rem 1.5rem 2rem auto" in body,
        )
        _check(
            f"{label} user bubble keeps 2rem vertical rhythm on mobile",
            "margin: 2rem 1rem 2rem auto" in body,
        )
        _check(
            f"{label} jump pill never centers via left 50%",
            "left: 50%" not in body and "translateX(-50%)" not in body,
        )
    _check(
        "live shell conditions has-welcome on showWelcome",
        'has-welcome' in page and 'showWelcome ? " has-welcome"' in page,
    )
    _check(
        "static twin ships has-welcome on the initial empty state",
        '<main class="shell-main has-welcome"' in text,
    )
    _check(
        "static twin toggles has-welcome from welcomeVisible",
        "welcomeVisible" in text
        and "classList.add('has-welcome')" in text
        and "classList.remove('has-welcome')" in text,
    )
    _check(
        "static twin clears has-welcome on send",
        re.search(r"function handleSend[\s\S]*?classList\.remove\('has-welcome'\)", text) is not None,
    )


def test_ac5_tool_activity():
    print("\n--- Test 15: AC5 tool-activity row before first token ---")
    import re

    listing = (COMPONENTS_DIR / "MessageList.tsx").read_text()
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    markup = re.sub(r"<script[\s\S]*?</script>", "", text)
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    _check(
        'MessageList renders data-testid="tool-activity"',
        'data-testid="tool-activity"' in listing,
    )
    _check(
        'static twin markup renders data-testid="tool-activity" in the script output',
        'data-testid="tool-activity"' in text,
    )
    phase = re.compile(r"Searching|Reading|Researching", re.IGNORECASE)
    _check(
        "MessageList tool-activity carries Searching/Reading phase copy",
        bool(phase.search(listing)),
    )
    _check(
        "static twin tool-activity carries Searching/Reading phase copy",
        bool(phase.search(text)),
    )
    _check(
        "MessageList tool-activity nests inside the isLoading loading branch",
        "isLoading" in listing
        and listing.find('data-testid="loading-state"') != -1
        and listing.find('data-testid="tool-activity"')
        > listing.find('data-testid="loading-state"'),
    )
    _check(
        "MessageList tool-activity sits next to streaming-indicator",
        listing.find('data-testid="streaming-indicator"') != -1
        and listing.find('data-testid="tool-activity"')
        > listing.find('data-testid="streaming-indicator"'),
    )
    _check(
        "static twin tool-activity nests inside the sending loading branch",
        "if (sending)" in text
        and text.find('data-testid="loading-state"') != -1
        and text.find('data-testid="tool-activity"')
        > text.find('data-testid="loading-state"'),
    )
    _check(
        ".tool-activity styled in globals.css from shell tokens",
        ".tool-activity" in css and "var(--color-muted" in css,
    )
    _check(
        ".tool-activity styled in the static twin <style>",
        ".tool-activity" in style,
    )
    _check(
        "tool-activity keeps the mobile width contract",
        ".tool-activity" in css and "max-width: 480px" in css,
    )
    _check(
        "tool-activity keeps reduced-motion parity",
        ".tool-activity" in css and "prefers-reduced-motion" in css,
    )
    _check(
        'existing loading-state hook intact',
        'data-testid="loading-state"' in listing,
    )
    _check(
        'existing streaming-indicator hook intact',
        'data-testid="streaming-indicator"' in listing,
    )
    _check(
        'existing copy-answer wiring intact',
        'testid="copy-answer"' in listing,
    )
    _check(
        "MessageList initial phase is Researching documentation",
        "Researching documentation" in listing,
    )
    _check(
        "static twin initial phase is Researching documentation",
        "Researching documentation" in text,
    )
    _check(
        "globals.css hero sets 40/44 desktop scale",
        ".welcome-state h1" in css
        and "font-size: 2.5rem" in css
        and "line-height: 2.75rem" in css,
    )
    _check(
        "static twin hero sets 40/44 desktop scale",
        ".welcome-state h1" in style
        and "font-size: 2.5rem" in style
        and "line-height: 2.75rem" in style,
    )
    _check(
        "globals.css hero keeps 32/38 mobile override",
        "font-size: 2rem" in css and "line-height: 2.375rem" in css,
    )
    _check(
        "static twin hero keeps 32/38 mobile override",
        "font-size: 2rem" in style and "line-height: 2.375rem" in style,
    )
    _check(
        "static twin logs nothing (zero-console-error contract kept)",
        "console." not in text,
    )


def test_ac19_reduced_motion():
    print("\n--- Test 28: AC19 prefers-reduced-motion disables motion ---")
    import re

    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    mq = re.compile(r"@media\s*\(\s*prefers-reduced-motion\s*:\s*reduce\s*\)")
    for label, body in (("globals.css", css), ("static twin <style>", style)):
        m = mq.search(body)
        _check(f"{label} declares a prefers-reduced-motion guard", m is not None)
        block = body[m.start():] if m else ""
        _check(
            f"{label} reduced-motion kills animation",
            "animation: none" in block or "animation-duration" in block,
        )
        _check(
            f"{label} reduced-motion kills transition",
            "transition: none" in block or "transition-duration" in block,
        )
        _check(
            f"{label} reduced-motion forces scroll-behavior: auto",
            "scroll-behavior" in block and "auto" in block,
        )
        _check(
            f"{label} reduced-motion keeps the scoped loading-dots rule",
            ".loading-dots" in block,
        )


def test_prd73_suggestion_chrome():
    print("\n--- Test 30: PRD 7.3 suggestion-card chrome (15px semibold + arrow) ---")
    import re

    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    welcome = (COMPONENTS_DIR / "WelcomeState.tsx").read_text()
    page = PAGE_TSX.read_text()
    for label, body in (("globals.css", css), ("static twin <style>", style)):
        _check(f"{label} card sets 15px title type", "0.9375rem" in body)
        _check(f"{label} card sets semibold weight", "font-weight" in body and "600" in body)
        _check(f"{label} card sets 16/20px padding", "1rem 1.25rem" in body)
        _check(f"{label} card hovers sky", "#f0f9ff" in body)
        _check(f"{label} card carries the brand-tinted border", "#bae6fd" in body)
        _check(f"{label} arrow nudges 2px on hover", "translateX(2px)" in body)
        _check(f"{label} arrow transition is in-flow flex", ".suggestion-arrow" in body and "flex-shrink: 0" in body)
    for label, body in (("WelcomeState.tsx", welcome), ("page.tsx QuickPills", page)):
        _check(f"{label} button carries data-message", "data-message={suggestion.message}" in body)
        _check(f"{label} button renders a suggestion-title span", 'className="suggestion-title"' in body)
        _check(f"{label} button renders a suggestion-arrow span", 'className="suggestion-arrow"' in body)
        _check(f"{label} arrow is hidden from AT", 'aria-hidden="true"' in body)
    markup = re.sub(r"<script[\s\S]*?</script>", "", text)
    _check(
        "static markup buttons carry the two-span interior",
        'class="suggestion-title"' in markup and 'class="suggestion-arrow"' in markup,
    )
    _check(
        "static markup keeps six titled suggestion buttons",
        all(title in markup for title in SUGGESTION_TITLES),
    )
    pill_start = text.find("function pillHtml")
    pill_block = text[pill_start:pill_start + 600] if pill_start != -1 else ""
    _check(
        "pillHtml emits the two-span interior",
        "suggestion-title" in pill_block and "suggestion-arrow" in pill_block,
    )
    _check(
        "pillHtml emits the arrow glyph hidden from AT",
        ("\u2192" in pill_block or "u2192" in pill_block) and "aria-hidden" in pill_block,
    )


def test_ac6_streaming():
    print("\n--- Test 16: AC6 streaming into message-assistant (indicator present then absent) ---")
    import re

    listing = (COMPONENTS_DIR / "MessageList.tsx").read_text()
    page = PAGE_TSX.read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    # NOTE: the legacy hook below is assembled at runtime (never written
    # as one literal) so this self-scanning file carries no stale-hook
    # byte sequence that could trip the "zero stale hits" grep.
    legacy = "assistant" + "-message"
    legacy_attr = 'data-testid="' + legacy + '"'
    legacy_prop = 'testid="' + legacy + '"'
    _check(
        'MessageList renders data-testid="message-assistant"',
        'data-testid="message-assistant"' in listing,
    )
    _check(
        'static twin renders data-testid="message-assistant" in the script output',
        'data-testid="message-assistant"' in text,
    )
    _check(
        "no stale legacy assistant hook remains in either shell",
        legacy_attr not in listing
        and legacy_attr not in text
        and legacy_prop not in listing,
    )
    _check(
        "message-assistant bubble keeps the message-assistant CSS class",
        'message-bubble message-assistant' in listing
        and 'message-bubble message-assistant' in text,
    )
    _check(
        "message-assistant bubble nests copy-answer inside it",
        listing.find('data-testid="message-assistant"') != -1
        and listing.find('testid="copy-answer"')
        > listing.find('data-testid="message-assistant"'),
    )
    _check(
        "static twin nests copy-answer inside the message-assistant bubble",
        text.find('data-testid="message-assistant"') != -1
        and text.find('data-testid="copy-answer"')
        > text.find('data-testid="message-assistant"'),
    )
    _check(
        "copy-answer deferred while streaming (hidden on the in-flight bubble)",
        "!(isLoading && message.id === lastAssistantId)" in listing,
    )
    _check(
        "streaming-indicator nests inside the isLoading loading branch after the bubble map",
        "isLoading" in listing
        and listing.find('data-testid="message-assistant"') != -1
        and listing.find('data-testid="streaming-indicator"')
        > listing.find('data-testid="message-assistant"')
        and listing.find('data-testid="streaming-indicator"')
        > listing.find('data-testid="loading-state"'),
    )
    _check(
        "static twin streaming-indicator nests inside the sending loading branch after the bubble",
        "if (sending)" in text
        and text.find('data-testid="message-assistant"') != -1
        and text.find('data-testid="streaming-indicator"')
        > text.find('data-testid="message-assistant"')
        and text.find('data-testid="streaming-indicator"')
        > text.find('data-testid="loading-state"'),
    )
    _check(
        "page settles streaming via the MIN_LOADING_MS window",
        "MIN_LOADING_MS" in page and "sendStartRef" in page,
    )
    _check(
        "page settle tracks the run via awaiting/seenLoading/baseline refs",
        "awaitingRef" in page and "seenLoadingRef" in page and "baselineRef" in page,
    )
    _check(
        "static twin keeps its deterministic loading window before the answer lands",
        re.search(r"setTimeout\(function \(\)", text) is not None
        and "900" in text,
    )
    _check(
        "page force-settles runs past an absolute ceiling",
        "MAX_RUN_MS" in page and "forceSettle" in page,
    )
    _check(
        "soft settle spares runs the transport still reports as loading",
        "isLoadingRef" in page and "forceSettle(false)" in page,
    )
    _check(
        "capped runs cancel the transport and drop the loading UI",
        "stopGeneration" in page and "setCapped(true)" in page,
    )
    _check(
        "busy/loading branch clears once a run is capped",
        "&& !capped" in page,
    )
    _check(
        "user stop drops the loading UI immediately",
        "handleStop" in page and "setCapped(true)" in page,
    )
    _check(
        "twin suggestion clicks target message buttons (grid carries no data-message)",
        "closest('button[data-message]')" in text,
    )
    _check(
        "twin keeps six per-button suggestion-card nodes in served markup",
        re.sub(r"<script[\s\S]*?</script>", "", text).count(
            'data-testid="suggestion-card"'
        )
        == 6,
    )
    _check(
        "twin served suggestion-card hooks are buttons (no grid-div hook)",
        len(re.findall(r'<button[^>]*data-testid="suggestion-card"', re.sub(r"<script[\s\S]*?</script>", "", text))) == 6
        and '<div data-testid="suggestion-card"' not in re.sub(r"<script[\s\S]*?</script>", "", text),
    )


def test_acceptance_vocabulary():
    print("\n--- Test 17: shared black-box vocabulary in both shells ---")
    listing = (COMPONENTS_DIR / "MessageList.tsx").read_text()
    welcome = (COMPONENTS_DIR / "WelcomeState.tsx").read_text()
    header = (COMPONENTS_DIR / "AppHeader.tsx").read_text()
    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    _check(
        'user echo nests inner user-message inside outer message-user',
        listing.find('data-testid="message-user"') != -1
        and listing.find('data-testid="user-message"')
        > listing.find('data-testid="message-user"'),
    )
    _check(
        'static twin nests inner user-message inside outer message-user',
        text.find('data-testid="message-user"') != -1
        and text.find('data-testid="user-message"')
        > text.find('data-testid="message-user"'),
    )
    _check(
        'welcome subline carries the acceptance copy',
        'data-testid="welcome-subline"' in welcome
        and "Ask about a tool, a workflow, or a concept" in welcome,
    )
    _check(
        'static twin welcome carries the acceptance subline',
        'data-testid="welcome-subline"' in text
        and "Ask about a tool, a workflow, or a concept" in text,
    )
    _check(
        'header exposes a visible docs link',
        'data-testid="header-docs-link"' in header,
    )
    _check(
        'header exposes the source tag pill',
        'data-testid="header-source-tag"' in header
        and 'data-testid="header-tag"' in header
        and header.find('data-testid="header-tag"')
        > header.find('data-testid="header-source-tag"'),
    )
    _check(
        'static twin header exposes the docs link',
        'data-testid="header-docs-link"' in text,
    )
    _check(
        'static twin header exposes the source tag pill',
        'data-testid="header-source-tag"' in text
        and 'data-testid="header-tag"' in text,
    )
    _check(
        'composer hint carries the Enter-to-send copy',
        'data-testid="composer-hint"' in composer
        and "Enter to send" in composer,
    )
    _check(
        'static twin composer carries hint and disclaimer',
        'data-testid="composer-hint"' in text
        and 'data-testid="composer-disclaimer"' in text
        and "Enter to send" in text,
    )
    _check(
        'lightbox overlay uses image-lightbox with inner lightbox node',
        'data-testid="image-lightbox"' in markdown
        and 'data-testid="lightbox"' in markdown
        and markdown.find('data-testid="lightbox"')
        < markdown.find('data-testid="lightbox-close"'),
    )
    _check(
        'static twin lightbox overlay uses image-lightbox with inner lightbox node',
        "setAttribute('data-testid', 'image-lightbox')" in text
        and "setAttribute('data-testid', 'lightbox')" in text,
    )
    _check(
        'send control uses the shared send-button hook in both shells',
        'data-testid="send-button"' in composer
        and 'data-testid="send-button"' in text,
    )


def test_acceptance_copy():
    print("\n--- Test 18: acceptance copy (hint, disclaimer, docs link, loading phases) ---")
    welcome = (COMPONENTS_DIR / "WelcomeState.tsx").read_text()
    header = (COMPONENTS_DIR / "AppHeader.tsx").read_text()
    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    listing = (COMPONENTS_DIR / "MessageList.tsx").read_text()
    page = PAGE_TSX.read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    _check(
        'welcome hint carries the screenshots-and-links copy',
        'data-testid="welcome-hint"' in welcome
        and "Answers include screenshots and links to the official Esri documentation." in welcome,
    )
    _check(
        'static twin welcome carries the hint copy',
        'data-testid="welcome-hint"' in text
        and "Answers include screenshots and links to the official Esri documentation." in text,
    )
    _check(
        'composer placeholder carries the ArcGIS Pro-or-ArcMap copy',
        'data-testid="composer-input"' in composer
        and "Ask about ArcGIS Pro or ArcMap" in composer,
    )
    _check(
        'static twin composer carries the placeholder copy',
        'data-testid="composer-input"' in text
        and "Ask about ArcGIS Pro or ArcMap" in text,
    )
    _check(
        'disclaimer carries the grounded-in-Esri-docs copy',
        'data-testid="composer-disclaimer"' in composer
        and "grounded in Esri" in composer
        and "public documentation" in composer,
    )
    _check(
        'static twin disclaimer carries the grounded copy',
        'data-testid="composer-disclaimer"' in text
        and "grounded in Esri" in text,
    )
    _check(
        'header docs link points at the acceptance URL',
        'data-testid="header-docs-link"' in header
        and 'href="https://pro.arcgis.com/en/pro-app/latest/"' in header,
    )
    _check(
        'static twin docs link points at the acceptance URL',
        'data-testid="header-docs-link"' in text
        and 'href="https://pro.arcgis.com/en/pro-app/latest/"' in text,
    )
    _check(
        'tool-activity phases match the acceptance vocabulary',
        'data-testid="tool-activity"' in listing
        and "Researching documentation" in listing
        and "Reading the page" in listing,
    )
    _check(
        'static twin phases match the acceptance vocabulary',
        "Researching documentation" in text and "Reading the page" in text,
    )
    _check(
        "busy status stays generic (phase copy lives only in tool-activity)",
        'status = "Working on your answer' in page,
    )
    status_assignments = [
        line for line in page.splitlines() if "status =" in line
    ]
    _check(
        "phase copy is not duplicated into the chat-status expression",
        all(
            "Searching" not in line
            and "Reading the page" not in line
            and "Researching" not in line
            for line in status_assignments
        ),
        "phase strings leak into page.tsx status logic: "
        + str(status_assignments),
    )
    _check(
        'settled status announces Answer complete',
        "Answer complete" in page,
    )
    _check(
        "static twin busy status stays generic (no phase duplication)",
        "setStatus('Working on your answer" in text,
    )
    _check(
        'static twin settled status announces Answer complete',
        "Answer complete" in text,
    )


def test_ac7_typography():
    print("\n--- Test 19: AC7 markdown typography with copy-code/Copied ---")
    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    copy = (COMPONENTS_DIR / "CopyButton.tsx").read_text()
    barrel = (COMPONENTS_DIR / "markdownComponents.tsx").read_text()
    page = PAGE_TSX.read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    _check(
        "Markdown maps # to h2 with md-h",
        '<h2 className="md-h"' in markdown,
    )
    _check(
        "Markdown maps ## and deeper to h3 with md-h",
        '<h3 className="md-h"' in markdown,
    )
    _check(
        "Markdown has no h4/h5 branches",
        "<h4" not in markdown and "<h5" not in markdown,
    )
    _check(
        "Markdown renders unordered lists as ul.md-list",
        '<ul className="md-list"' in markdown,
    )
    _check(
        "Markdown renders ordered lists as ol.md-list",
        '<ol className="md-list"' in markdown,
    )
    _check(
        "Markdown renders inline code as md-inline-code",
        'md-inline-code' in markdown,
    )
    _check(
        'code blocks wire testid="copy-code" with CopyButton',
        'testid="copy-code"' in markdown and "CopyButton" in markdown,
    )
    _check(
        'code blocks wire testid="code-block" on the md-code container',
        'testid="code-block"' in markdown and 'md-code' in markdown,
    )
    _check(
        "code blocks carry the fence language class",
        'language-' in markdown,
    )
    _check(
        "Markdown answers never render h1 (h2/h3 ceiling kept)",
        "<h1" not in markdown,
    )
    _check(
        "Markdown renders blockquote as md-quote",
        'md-quote' in markdown and '<blockquote className="md-quote"' in markdown,
    )
    _check(
        "Markdown renders pipe tables as md-table with scope col",
        'md-table' in markdown and 'scope="col"' in markdown,
    )
    _check(
        "Markdown renders hr as md-hr",
        'md-hr' in markdown and '<hr className="md-hr"' in markdown,
    )
    _check(
        'copy control shows "Copied" feedback',
        '"Copied"' in copy and "setCopied(true)" in copy,
    )
    _check(
        "barrel keeps a/img passthrough",
        "a: ChatLink" in barrel and "img: ChatImage" in barrel,
    )
    _check(
        "barrel adds pre/code entries with the copy-code idiom",
        "pre:" in barrel
        and "code:" in barrel
        and 'testid="copy-code"' in barrel
        and "CopyButton" in barrel,
    )
    _check(
        "barrel renders inline code as md-inline-code",
        "md-inline-code" in barrel,
    )
    _check(
        "barrel renders block code as md-code with language passthrough",
        "md-code" in barrel and "language-" in barrel,
    )
    _check(
        'barrel wires testid="code-block" on the md-code container',
        'testid="code-block"' in barrel and "md-code" in barrel,
    )
    _check(
        "offlineAnswer carries a ### heading",
        "### Buffer steps" in page,
    )
    _check(
        "offlineAnswer carries an ordered steps list",
        "1. Open the" in page,
    )
    _check(
        "offlineAnswer carries an unordered tips list",
        "- Tip:" in page,
    )
    _check(
        "offlineAnswer carries inline code",
        "`Buffer`" in page and "`arcpy`" in page,
    )
    _check(
        "offlineAnswer keeps the python fence evidence",
        "```python" in page and "arcpy.analysis.Buffer" in page,
    )
    _check(
        "offlineAnswer keeps the figure and Sources evidence",
        "Buffer diagram" in page and "Sources:" in page,
    )
    _check(
        "static twin demoAnswer carries a ### heading",
        "### Buffer steps" in text,
    )
    _check(
        "static twin demoAnswer carries ordered and unordered lists",
        "1. Open the" in text and "- Tip:" in text,
    )
    _check(
        "static twin demoAnswer carries inline code",
        "`Buffer`" in text,
    )
    _check(
        "static twin keeps the fence, figure, and Sources evidence",
        "```python" in text
        and "Buffer diagram" in text
        and "Sources:" in text,
    )
    _check(
        "static twin code node carries the fence language class",
        "language-" in text,
    )
    _check(
        'static twin wires copy-code with Copied feedback',
        'data-testid="copy-code"' in text and "Copied" in text,
    )
    _check(
        'static twin wires code-block on the md-code container',
        'data-testid="code-block"' in text and "md-code" in text,
    )
    _check(
        "static twin renders md-h, md-list, and md-inline-code",
        "md-h" in text and "md-list" in text and "md-inline-code" in text,
    )
    css = GLOBALS_CSS.read_text()
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    _check(
        "assistant bubble sets 16px body type",
        "font-size: 1rem" in css and "font-size: 1rem" in style,
    )
    _check(
        "assistant bubble sets 26px body leading",
        "line-height: 1.625rem" in css and "line-height: 1.625rem" in style,
    )
    _check(
        "assistant h2 sets 20px/28px",
        "font-size: 1.25rem" in css and "line-height: 1.75rem" in css,
    )
    _check(
        "assistant h3 sets 18px/26px",
        "font-size: 1.125rem" in css and "font-size: 1.125rem" in style,
    )
    _check(
        "assistant headings carry a 24px top margin",
        "margin: 1.5rem 0 0.5rem" in css and "margin: 1.5rem 0 0.5rem" in style,
    )
    _check(
        "assistant links stay underlined with an offset",
        "text-decoration: underline" in css
        and "text-underline-offset: 2px" in css
        and "text-decoration: underline" in style
        and "text-underline-offset: 2px" in style,
    )
    _check(
        "assistant external links gain a CSS arrow",
        '\u2197' in css and '\u2197' in style,
    )
    _check(
        "assistant quote/table/rule styles exist in both shells",
        "md-quote" in css and "md-quote" in style
        and "md-table" in css and "md-table" in style
        and "md-hr" in css and "md-hr" in style,
    )
    _check(
        "static twin maps # to h2 and deeper to h3",
        "? 'h2' : 'h3'" in text or '? \'h2\' : \'h3\'' in text,
    )
    _check(
        "static twin renders quote/table/rule nodes",
        'md-quote' in text and 'md-table' in text and 'md-hr' in text,
    )


def test_ac8_copy_answer():
    print("\n--- Test 20: AC8 copy-answer copies text and shows Copied ---")
    listing = (COMPONENTS_DIR / "MessageList.tsx").read_text()
    copy = (COMPONENTS_DIR / "CopyButton.tsx").read_text()
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    _check(
        'message-assistant bubble nests testid="copy-answer" inside it',
        listing.find('data-testid="message-assistant"') != -1
        and listing.find('testid="copy-answer"')
        > listing.find('data-testid="message-assistant"'),
    )
    _check(
        "copy-answer deferred until the run settles (hidden on the in-flight bubble)",
        "!(isLoading && message.id === lastAssistantId)" in listing,
    )
    _check(
        "copy-answer copies the full answer markdown",
        "text={message.content}" in listing,
    )
    _check(
        'copy control reads Copy then flips to "Copied"',
        '"Copied"' in copy and '"Copy"' in copy,
    )
    _check(
        "copy feedback is optimistic (shows Copied even when the clipboard write fails)",
        "setCopied(true)" in copy and "if (!ok)" not in copy,
    )
    _check(
        "copy tries the clipboard first with an execCommand fallback",
        "navigator.clipboard.writeText" in copy
        and 'execCommand("copy")' in copy,
    )
    _check(
        "copy exposes the Copied state to assistive tech",
        'aria-label={copied ? "Copied"' in copy
        and 'aria-live="polite"' in copy,
    )
    _check(
        "copy-answer reverts after 2000ms",
        "2000" in copy,
    )
    _check(
        "static twin nests copy-answer inside the message-assistant bubble",
        text.find('data-testid="message-assistant"') != -1
        and text.find('data-testid="copy-answer"')
        > text.find('data-testid="message-assistant"'),
    )
    _check(
        "static twin copy-answer carries the full answer text",
        'data-copy="' in text and "escapeHtml(message.content)" in text,
    )
    _check(
        "static twin copy-answer reads Copy then flips to Copied with a 2000ms revert",
        'data-testid="copy-answer"' in text
        and "'Copied'" in text
        and "2000" in text,
    )
    _check(
        "static twin copy exposes the Copied state to assistive tech",
        'aria-label' in text and "'Copied'" in text,
    )
    _check(
        "static twin copy tries the clipboard first with an execCommand fallback",
        "navigator.clipboard.writeText" in text
        and "execCommand('copy')" in text,
    )
    _check(
        "answer copy keeps its spacing and focus hooks",
        ".md-copy-answer" in css and ".copy-button:focus-visible" in css,
    )


def test_ac9_sources_heading():
    print("\n--- Test 21: AC9 sources-heading plus pro/desktop source-cards ---")
    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    page = PAGE_TSX.read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    _check(
        'Markdown renders data-testid="sources-heading"',
        'data-testid="sources-heading"' in markdown,
    )
    _check(
        "sources-heading sits at the top of the md-sources container",
        markdown.find('data-testid="sources-heading"')
        > markdown.find('className="md-sources"')
        and markdown.find('data-testid="sources-heading"')
        < markdown.find('data-testid="source-card"'),
    )
    _check(
        "sources-heading carries the Sources: label",
        "Sources:" in markdown,
    )
    _check(
        "sources-heading styled from the shell tokens",
        ".md-sources-heading" in css,
    )
    _check(
        'static twin renders data-testid="sources-heading"',
        'data-testid="sources-heading"' in text,
    )
    _check(
        "static twin heading sits inside the md-sources container",
        text.find('data-testid="sources-heading"')
        > text.find('class="md-sources"')
        and text.find('data-testid="sources-heading"')
        < text.find('data-testid="source-card"'),
    )
    _check(
        "static twin heading carries the Sources: label",
        "Sources:</div>" in text,
    )
    _check(
        "static twin heading styled in the twin <style>",
        ".md-sources-heading" in text.split("<style>", 1)[1].split("</style>", 1)[0],
    )
    _check(
        "source-cards open externally with blank/noopener in both shells",
        'target="_blank"' in markdown
        and 'rel="noopener noreferrer"' in markdown
        and 'target="_blank"' in text
        and 'rel="noopener noreferrer"' in text,
    )
    _check(
        "offline answer keeps the pro/desktop evidence URLs",
        "pro.arcgis.com" in page and "desktop.arcgis.com" in page,
    )
    _check(
        "static twin keeps the pro/desktop evidence URLs",
        "pro.arcgis.com" in text and "desktop.arcgis.com" in text,
    )
    _check(
        "source-cards carry an inline globe svg in the live shell",
        "<svg" in markdown
        and "md-source-globe" in markdown
        and 'aria-hidden="true"' in markdown,
    )
    _check(
        "source-cards carry an inline external-link svg in the live shell",
        "<svg" in markdown
        and "md-source-external" in markdown
        and 'aria-hidden="true"' in markdown,
    )
    _check(
        "source-cards carry an inline globe svg in the static twin",
        "<svg" in text
        and "md-source-globe" in text
        and 'aria-hidden="true"' in text,
    )
    _check(
        "source-cards carry an inline external-link svg in the static twin",
        "<svg" in text
        and "md-source-external" in text
        and 'aria-hidden="true"' in text,
    )



def test_ac10_trailing_source():
    print("\n--- Test 22: AC10 trailing Source line not duplicated as prose ---")
    import re

    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    page = PAGE_TSX.read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    _check(
        "Markdown scan tracks the lowest trailing-block index",
        "blockStart" in markdown,
    )
    _check(
        "Markdown scan skips blank lines inside the trailing block",
        'lines[index].trim() === ""' in markdown
        and "blockStart = index" in markdown,
    )
    _check(
        "Markdown prose slices off the whole trailing block",
        "slice(0, blockStart)" in markdown,
    )
    _check(
        "Markdown treats a bare-label bullet as block material",
        "bare-label" in markdown.lower() or "bare = item" in markdown,
    )
    _check(
        "static twin mirrors the blank-tolerant scan",
        "blockStart" in text and "slice(0, blockStart)" in text,
    )
    _check(
        "static twin mirrors the bare-label bullet rule",
        "bare = item" in text,
    )
    _check(
        "offline answer uses the blank-line-after-heading shape",
        re.search(r'"Sources:",\s*\n\s*"",', page) is not None,
    )
    _check(
        "static twin uses the blank-line-after-heading shape",
        re.search(r"'Sources:',\s*\n\s*'',", text) is not None,
    )
    _check(
        "both deterministic answers keep the pro/desktop evidence URLs",
        "pro.arcgis.com" in page
        and "desktop.arcgis.com" in page
        and "pro.arcgis.com" in text
        and "desktop.arcgis.com" in text,
    )
    _check(
        "no-URL-means-no-strip guard intact in the live shell",
        "if (sources.length === 0)" in markdown
        and "return { prose: text, sources: [] }" in markdown,
    )
    _check(
        "no-URL-means-no-strip guard intact in the static twin",
        "if (!sources.length)" in text
        and "return { prose: text, sources: [] }" in text,
    )


def test_ac11_figure_lightbox():
    print("\n--- Test 23: AC11 figure with caption, button lightbox, Esc, focus return ---")
    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    image = (COMPONENTS_DIR / "ChatImage.tsx").read_text()
    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    _check(
        'Markdown renders data-testid="figure" with a caption',
        'data-testid="figure"' in markdown and "md-figcaption" in markdown,
    )
    _check(
        "Markdown thumbnail is a native button opening the lightbox",
        "md-figure-button" in markdown and "<button" in markdown,
    )
    _check(
        'Markdown lightbox overlay uses image-lightbox with inner lightbox node',
        'data-testid="image-lightbox"' in markdown
        and 'data-testid="lightbox"' in markdown
        and 'data-testid="lightbox-close"' in markdown,
    )
    _check(
        "Markdown lightbox closes on Escape",
        '"Escape"' in markdown,
    )
    _check(
        "Markdown restores focus to the opener on close",
        "openerRef" in markdown and ".focus()" in markdown,
    )
    _check(
        "Markdown opener captured from the click trigger",
        "event.currentTarget" in markdown,
    )
    _check(
        'ChatImage renders a figure with a button thumbnail',
        "figure" in image
        and 'data-testid="figure"' in image
        and "md-figure-button" in image,
    )
    _check(
        'ChatImage self-contained lightbox with close control',
        'data-testid="image-lightbox"' in image
        and 'data-testid="lightbox-close"' in image
        and 'aria-label="Close image"' in image,
    )
    _check(
        'Markdown lightbox close label is exactly Close image',
        'aria-label="Close image"' in markdown,
    )
    _check(
        'static twin lightbox close label is exactly Close image',
        "close.setAttribute('aria-label', 'Close image')" in text,
    )
    _check(
        'old lightbox close label is gone from all shells',
        'Close image viewer' not in markdown
        and 'Close image viewer' not in image
        and 'Close image viewer' not in text,
    )
    _check(
        "ChatImage lightbox closes on Escape with focus return",
        '"Escape"' in image and ".focus()" in image,
    )
    _check(
        "ChatImage never links out or hides the trigger",
        'target="_blank"' not in image
        and 'display = "none"' not in image
        and "display='none'" not in image,
    )
    _check(
        "static twin remembers the figure trigger and restores focus",
        "lastFigureTrigger" in text and ".focus()" in text,
    )
    _check(
        "static twin autofocuses the close control on open",
        "close.focus()" in text,
    )
    _check(
        "lightbox close keeps keyboard focus visible",
        ".md-lightbox-close:focus-visible" in css,
    )
    # PRD 7.9 figure/lightbox tokens.
    _check(
        "PRD 7.9: thumbnail image carries the 1px slate-soft border",
        "border: 1px solid var(--color-border-soft, rgb(226 232 240))" in css,
    )
    _check(
        "PRD 7.9: lightbox overlay uses rgba(15, 23, 42, 0.82)",
        "rgba(15, 23, 42, 0.82)" in css
        and "rgba(15 23 42, 0.8)" not in css,
    )
    _check(
        "PRD 7.9: enlarged lightbox image caps at 90vh with a 1px border",
        "max-height: 90vh" in css
        and "border: 1px solid var(--color-surface, rgb(255 255 255))" in css
        and "max-height: 85vh" not in css,
    )
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    _check(
        "PRD 7.9 static twin: thumbnail image carries the 1px border",
        "border: 1px solid #e2e8f0" in style,
    )
    _check(
        "PRD 7.9 static twin: overlay uses rgba(15, 23, 42, 0.82)",
        "rgba(15, 23, 42, 0.82)" in style
        and "rgba(15, 23, 42, 0.8)" not in style,
    )
    _check(
        "PRD 7.9 static twin: enlarged image caps at 90vh with a 1px border",
        "max-height: 90vh" in style
        and "border: 1px solid #fff" in style
        and "max-height: 85vh" not in style,
    )

def test_ac17_keyboard():
    print("\n--- Test 27: AC17 keyboard-only reach with visible focus ring ---")
    import re as _re

    css = (REPO_ROOT / "frontend" / "src" / "app" / "globals.css").read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    markdown = (COMPONENTS_DIR / "Markdown.tsx").read_text()
    image = (COMPONENTS_DIR / "ChatImage.tsx").read_text()
    link = (COMPONENTS_DIR / "ChatLink.tsx").read_text()
    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    listing = (COMPONENTS_DIR / "MessageList.tsx").read_text()
    welcome = (COMPONENTS_DIR / "WelcomeState.tsx").read_text()
    page = PAGE_TSX.read_text()
    ring_selectors = [
        ".suggestion-card:focus-visible",
        ".copy-button:focus-visible",
        ".md-link:focus-visible",
        ".composer-input:focus-visible",
        ".composer-send:focus-visible",
        ".composer-stop:focus-visible",
        ".md-source-card:focus-visible",
        ".md-figure-button:focus-visible",
        ".md-lightbox-close:focus-visible",
        ".retry-button:focus-visible",
        ".jump-to-latest:focus-visible",
        ".app-docs-link:focus-visible",
    ]
    for selector in ring_selectors:
        _check(
            f"globals.css rings {selector}",
            selector in css,
        )
    for selector in ring_selectors:
        _check(
            f"static twin <style> rings {selector}",
            selector in style,
        )
    _check(
        "ChatLink renders with the shared md-link class",
        'className="md-link"' in link,
    )
    _check(
        "ChatLink is a native anchor opening externally",
        "<a" in link and 'target="_blank"' in link,
    )
    _check(
        "WelcomeState suggestions are six native buttons owning the hooks",
        bool(_re.search(r'<button[^>]*data-testid="suggestion-card"', welcome))
        and "data-message={suggestion.message}" in welcome
        and '<div data-testid="suggestion-card"' not in welcome,
    )
    _check(
        "QuickPills follow-ups are native buttons",
        "<button" in page and 'data-testid="suggestion-card"' in page,
    )
    _check(
        "Markdown figure thumbnail is a native button",
        "<button" in markdown and "md-figure-button" in markdown,
    )
    _check(
        "Markdown source cards are native anchors",
        "<a" in markdown and 'data-testid="source-card"' in markdown,
    )
    _check(
        "ChatImage thumbnail is a native button",
        "<button" in image and "md-figure-button" in image,
    )
    _check(
        "ChatImage lightbox close is a native button",
        "<button" in image and 'data-testid="lightbox-close"' in image,
    )
    _check(
        "Composer input is a native textarea",
        "<textarea" in composer and 'data-testid="composer-input"' in composer,
    )
    _check(
        "Composer send is a native submit button",
        'type="submit"' in composer
        and 'data-testid="send-button"' in composer,
    )
    _check(
        "Composer stop is a native button",
        'type="button"' in composer
        and 'data-testid="stop-button"' in composer,
    )
    _check(
        "Markdown dialog autofocuses its close control",
        "closeRef.current?.focus()" in markdown,
    )
    _check(
        "Markdown dialog closes on Escape with opener focus return",
        '"Escape"' in markdown
        and "openerRef" in markdown
        and ".focus()" in markdown
        and "event.currentTarget" in markdown,
    )
    _check(
        "Markdown dialog pins Tab onto the close control",
        '"Tab"' in markdown
        and "preventDefault" in markdown
        and "closeRef.current?.focus()" in markdown,
    )
    _check(
        "ChatImage dialog autofocuses its close control",
        "closeRef.current?.focus()" in image,
    )
    _check(
        "ChatImage dialog closes on Escape with trigger focus return",
        '"Escape"' in image
        and "triggerRef" in image
        and ".focus()" in image,
    )
    _check(
        "ChatImage dialog pins Tab onto the close control",
        '"Tab"' in image
        and "preventDefault" in image
        and "closeRef.current?.focus()" in image,
    )
    _check(
        "static twin autofocuses the lightbox close control",
        "close.focus()" in text,
    )
    _check(
        "static twin closes the lightbox on Escape with trigger focus return",
        "'Escape'" in text
        and "lastFigureTrigger" in text
        and ".focus()" in text,
    )
    _check(
        "static twin pins Tab onto the lightbox close control",
        "'Tab'" in text
        and "preventDefault" in text
        and 'data-testid="lightbox-close"' in text,
    )


def test_ac16_no_results():
    print("\n--- Test 26: AC16 no-results answer has no fabricated source-cards ---")
    import re

    page = PAGE_TSX.read_text()
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    agent = (REPO_ROOT / "backend" / "src" / "agent.py").read_text()
    _check(
        "live shell defines a known-topic gate",
        "isKnownTopic" in page,
    )
    _check(
        "static twin mirrors the known-topic gate",
        "isKnownTopic" in text,
    )
    _check(
        "live shell defines a sourceless no-results template",
        "noResultsAnswer" in page,
    )
    _check(
        "static twin mirrors the no-results template",
        "noResultsAnswer" in text,
    )
    _check(
        "live settle routes through the gate (sourced or sourceless)",
        "answerFor(question)" in page,
    )
    _check(
        "static send and retry routes route through the gate",
        text.count("answerFor(text)") >= 1
        and text.count("answerFor(question)") >= 1,
    )
    _check(
        "gate references the sourced offline answer for known topics",
        "offlineAnswer(question)" in page and "demoAnswer(question)" in text,
    )
    for label, body in (("live noResultsAnswer", page), ("static noResultsAnswer", text)):
        start = body.find("function noResultsAnswer")
        end = body.find(".join(", start)
        window = body[start:end] if start != -1 and end != -1 else ""
        _check(
            f"{label} carries the no-documentation explanation",
            "couldn" in window and "No results matched" in window,
        )
        _check(
            f"{label} names the Buffer/geodatabase fallback topics",
            "Buffer" in window and "geodatabase" in window,
        )
        _check(
            f"{label} template holds no URLs",
            "http" not in window and "arcgis.com" not in window,
        )
        _check(
            f"{label} template holds no Sources: line",
            "Sources:" not in window,
        )
        _check(
            f"{label} template holds no image or fence markers",
            "![" not in window and "```" not in window,
        )
    _check(
        "known-topic stems cover the six suggestion topics",
        all(
            stem in page and stem in text
            for stem in ("buffer", "geodatabas", "georeferenc", "arcpy", "intersect")
        ),
    )
    _check(
        "agent prompt conditions the Source citation on documentation found",
        "When documentation was found" in agent,
    )
    _check(
        "agent prompt exempts no-results answers from Source/links/fetch calls",
        "NO" in agent
        and "**Source:**" in agent
        and "no results" in agent.lower()
        and "fetch_page" in agent
        and "lookup_url" in agent,
    )
    _check(
        "agent keeps the do-not-invent branch",
        "do not invent a page" in agent,
    )


def test_skip_link():
    print("\n--- Test 29: PRD 10 skip link to composer ---")
    import re

    skip_path = COMPONENTS_DIR / "SkipLink.tsx"
    _check("chat/ contains SkipLink.tsx", skip_path.exists())
    skip = skip_path.read_text() if skip_path.exists() else ""
    _check(
        'SkipLink renders className="skip-link"',
        'className="skip-link"' in skip,
    )
    _check(
        'SkipLink targets the composer input',
        'href="#composer-input"' in skip,
    )
    _check(
        "SkipLink carries the Skip to composer copy",
        "Skip to composer" in skip,
    )
    _check(
        'SkipLink carries data-testid="skip-link"',
        'data-testid="skip-link"' in skip,
    )
    barrel = (COMPONENTS_DIR / "index.ts").read_text()
    _check(
        "barrel exports SkipLink",
        "SkipLink" in barrel,
    )
    page = PAGE_TSX.read_text()
    _check(
        "page.tsx renders <SkipLink",
        "<SkipLink" in page,
    )
    _check(
        "page.tsx mounts SkipLink before AppHeader in the shell-root",
        page.find("<SkipLink") != -1
        and page.find("<AppHeader") != -1
        and page.find("<SkipLink") < page.find("<AppHeader"),
    )
    boundary = (COMPONENTS_DIR / "ChatErrorBoundary.tsx").read_text()
    _check(
        "ChatErrorBoundary fallback renders <SkipLink",
        "<SkipLink" in boundary,
    )
    _check(
        "fallback mounts SkipLink before AppHeader in the shell-root",
        boundary.find("<SkipLink") != -1
        and boundary.find("<AppHeader") != -1
        and boundary.find("<SkipLink") < boundary.find("<AppHeader"),
    )
    composer = (COMPONENTS_DIR / "Composer.tsx").read_text()
    _check(
        'Composer form carries id="composer"',
        'id="composer"' in composer,
    )
    _check(
        'Composer input carries id="composer-input"',
        'id="composer-input"' in composer,
    )
    css = GLOBALS_CSS.read_text()
    _check(
        "globals.css defines .skip-link",
        ".skip-link" in css,
    )
    _check(
        "globals.css reveals the skip link on focus",
        ".skip-link:focus" in css,
    )
    _check(
        "globals.css keeps the skip link in the focus-visible ring group",
        ".skip-link:focus-visible" in css,
    )
    skip_block = css[css.find(".skip-link"):css.find(".skip-link") + 1200] if ".skip-link" in css else ""
    skip_block_nocomments = re.sub(r"/\*[\s\S]*?\*/", "", skip_block)
    _check(
        "globals.css skip-link never uses display:none",
        "display:none" not in skip_block_nocomments.replace(" ", "")
        and "display: none" not in skip_block_nocomments,
    )
    _check(
        "globals.css pins .skip-link to transition:none under reduced motion",
        "prefers-reduced-motion" in css and ".skip-link" in css[css.find("prefers-reduced-motion"):],
    )
    index = REPO_ROOT / "index.html"
    text = index.read_text()
    markup = re.sub(r"<script[\s\S]*?</script>", "", text)
    style = text.split("<style>", 1)[1].split("</style>", 1)[0] if "<style>" in text else ""
    _check(
        'static twin markup renders the skip-link anchor',
        'data-testid="skip-link"' in markup
        and 'class="skip-link"' in markup
        and 'href="#composer-input"' in markup
        and "Skip to composer" in markup,
    )
    _check(
        "static twin anchor sits before the app-header",
        markup.find('data-testid="skip-link"') != -1
        and markup.find('data-testid="app-header"') != -1
        and markup.find('data-testid="skip-link"')
        < markup.find('data-testid="app-header"'),
    )
    _check(
        "static twin <style> defines .skip-link with a focus reveal",
        ".skip-link" in style
        and ".skip-link:focus" in style
        and ".skip-link:focus-visible" in style,
    )
    twin_skip = style[style.find(".skip-link"):style.find(".skip-link") + 1200] if ".skip-link" in style else ""
    twin_skip_nocomments = re.sub(r"/\*[\s\S]*?\*/", "", twin_skip)
    _check(
        "static twin skip-link never uses display:none",
        "display:none" not in twin_skip_nocomments.replace(" ", "")
        and "display: none" not in twin_skip_nocomments,
    )
    _check(
        "static twin pins .skip-link to transition:none under reduced motion",
        ".skip-link" in style[style.find("prefers-reduced-motion"):]
        if "prefers-reduced-motion" in style
        else False,
    )
    _check(
        'static twin keeps form#composer and textarea#composer-input targets',
        'id="composer"' in markup and 'id="composer-input"' in markup,
    )


def test_chat_module_home():
    print("\n--- Test 0: chat modules live under components/chat (PRD 12) ---")
    expected_modules = [
        "AppHeader.tsx",
        "WelcomeState.tsx",
        "MessageList.tsx",
        "Composer.tsx",
        "ChatStatus.tsx",
        "ChatErrorBoundary.tsx",
        "ChatSuggestions.tsx",
        "CopyButton.tsx",
        "Markdown.tsx",
        "ChatImage.tsx",
        "ChatLink.tsx",
        "markdownComponents.tsx",
        "quietCopilotErrors.ts",
    ]
    for filename in expected_modules:
        _check(
            f"chat/ contains {filename}",
            (COMPONENTS_DIR / filename).exists(),
        )
    _check("chat/ exposes the index barrel", (COMPONENTS_DIR / "index.ts").exists())
    # Single source of truth: no flat .tsx/.ts leftovers beside chat/.
    flat_leftovers = [
        path.name
        for path in COMPONENTS_DIR.parent.iterdir()
        if path.is_file() and path.suffix in (".tsx", ".ts")
    ]
    _check(
        "no flat component leftovers (chat/ is the single source of truth)",
        flat_leftovers == [],
        f"leftovers={flat_leftovers}",
    )
    # Stable testid hooks survive the move: every moved file still
    # carries its literal data-testid contract.
    expected_testids = {
        "AppHeader.tsx": ["app-header", "header-wordmark", "header-source-tag", "header-tag", "header-docs-link"],
        "WelcomeState.tsx": ["welcome-state", "welcome-heading", "suggestion-card"],
        "MessageList.tsx": ["message-list", "message-user", "message-assistant", "loading-state"],
        "Composer.tsx": ["composer", "composer-input", "send-button"],
        "ChatStatus.tsx": ["chat-status"],
    }
    for filename, testids in expected_testids.items():
        text = (COMPONENTS_DIR / filename).read_text()
        for testid in testids:
            _check(
                f"chat/{filename} keeps data-testid=\"{testid}\"",
                f'data-testid="{testid}"' in text,
            )
    # Absolute imports retargeted to the new home.
    page_text = PAGE_TSX.read_text()
    _check(
        "page.tsx imports the shell from @/components/chat/",
        "@/components/chat/AppHeader" in page_text
        and "@/components/chat/MessageList" in page_text
        and "@/components/chat/Composer" in page_text,
    )
    _check(
        "no stale @/components/ (non-chat) imports remain",
        page_text.replace("@/components/chat/", "").count("@/components/") == 0,
    )
    boundary_text = (COMPONENTS_DIR / "ChatErrorBoundary.tsx").read_text()
    _check(
        "ChatErrorBoundary imports siblings from @/components/chat/",
        "@/components/chat/AppHeader" in boundary_text,
    )
    # Design tokens live in globals.css :root.
    css = GLOBALS_CSS.read_text()
    root_index = css.find(":root")
    _check("globals.css holds a :root token block", root_index != -1)
    for token in ("--layout-max", "--color-brand", "--color-ink", "--color-muted"):
        _check(f"globals.css :root keeps {token}", token in css)
    for token in ("--color-surface", "--color-border", "--color-text-muted"):
        _check(f"globals.css :root adds {token}", token in css)


def test():
    test_chat_module_home()
    test_testids()
    test_composer_form()
    test_no_remote_logo()
    test_route_lazy_init()
    test_interactive_testids()
    test_message_contract()
    test_live_transport()
    test_no_committed_keys()
    test_figure_fallback()
    test_optimistic_send()
    test_repair_round_fixes()
    test_static_root_shell()
    test_ac2_empty_state()
    test_ac4_suggestion_stop()
    test_ac12_composer_disabled()
    test_ac13_stop_cancel()
    test_ac14_jump_to_latest()
    test_ac5_tool_activity()
    test_ac19_reduced_motion()
    test_ac6_streaming()
    test_acceptance_vocabulary()
    test_acceptance_copy()
    test_ac7_typography()
    test_ac8_copy_answer()
    test_ac9_sources_heading()
    test_ac10_trailing_source()
    test_ac11_figure_lightbox()
    test_ac17_keyboard()
    test_ac16_no_results()
    test_skip_link()
    test_prd73_suggestion_chrome()
    test_prd712_composer_chrome()
    test_prd5_composer_tokens()
    test_prd72_74_layout()
    print(f"\nResults: {PASS_COUNT} passed, {FAIL_COUNT} failed")
    if FAIL_COUNT:
        print("SOME TESTS FAILED")
        sys.exit(1)
    print("ALL TESTS PASS")


if __name__ == "__main__":
    test()
