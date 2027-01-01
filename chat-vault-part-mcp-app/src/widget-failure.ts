import { getAppOwnsChrome } from "./host-surface.js";

// The embedded app never contacts a telemetry endpoint. Only the enclosing
// first-party host can report this fixed signal. Do not attach error details.
export function notifyFailure(reason: unknown, parent: Pick<Window, "postMessage">) {
  if (!getAppOwnsChrome()) return;
  try {
    const text = reason instanceof Error ? reason.message : String(reason);
    if (/SUBSCRIPTION_REQUIRED|subscription required|unauthorized|forbidden|sign in|aborted/i.test(text)) return;
    parent.postMessage({ type: "mcp-widget-runtime-error" }, "*");
  } catch { /* Keep existing host and error handling intact. */ }
}
