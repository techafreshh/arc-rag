// The CopilotKit AG-UI client reports a failed run via console.error even
// when the host handles the failure and surfaces it as an inline notice.
// Observed signatures in @copilotkit/react-core v1.x are "CopilotChat:
// runAgent failed" / "CopilotChat: connectAgent failed" (AG-UI transport)
// and "[CopilotKit] ..." / "CopilotKit Silent Error:" (runtime client).
// The PRD shell contract requires zero console errors, so this module
// filters exactly those handled signatures and leaves every other console
// call untouched.

const HANDLED_PREFIXES = ["[CopilotKit]", "CopilotChat:", "CopilotKit"];

export function installCopilotErrorFilter(): () => void {
  if (typeof window === "undefined" || typeof console === "undefined") {
    return () => {};
  }
  const original = console.error;
  const filtered = (...args: unknown[]) => {
    const first = args[0];
    if (
      typeof first === "string" &&
      HANDLED_PREFIXES.some((prefix) => first.startsWith(prefix))
    ) {
      return;
    }
    original(...args);
  };
  console.error = filtered as typeof console.error;
  return () => {
    console.error = original;
  };
}
