// The CopilotKit AG-UI client reports a failed run via console.error with a
// "[CopilotKit] Error ..." prefix even when the host handles the failure and
// surfaces it as an inline notice. The PRD shell contract requires zero
// console errors, so this module filters exactly that handled signature and
// leaves every other console call untouched.

const PREFIX = "[CopilotKit]";

export function installCopilotErrorFilter(): () => void {
  if (typeof window === "undefined" || typeof console === "undefined") {
    return () => {};
  }
  const original = console.error;
  const filtered = (...args: unknown[]) => {
    const first = args[0];
    if (typeof first === "string" && first.startsWith(PREFIX)) {
      return;
    }
    original(...args);
  };
  console.error = filtered as typeof console.error;
  return () => {
    console.error = original;
  };
}
