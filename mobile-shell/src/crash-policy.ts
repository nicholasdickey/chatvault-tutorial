// Do not attach navigation state, WebView URLs, provider responses or chat content.
export const failures = ["webview.load", "webview.http", "webview.terminated", "handoff.failed"] as const;
export type Failure = typeof failures[number];

export function redactCrash(event: {
  message?: string; user?: unknown; request?: unknown; breadcrumbs?: unknown;
  extra?: unknown; transaction?: unknown; contexts?: unknown; tags?: Record<string, unknown>;
  exception?: { values?: { value?: string; stacktrace?: { frames?: {
    filename?: string; abs_path?: string; vars?: unknown;
  }[] } }[] };
}) {
  delete event.user;
  delete event.request;
  delete event.breadcrumbs;
  delete event.extra;
  delete event.transaction;
  delete event.contexts;
  delete event.message;
  const operation = failures.find(name => name === event.tags?.operation);
  event.tags = { surface: "mobile", operation: operation ?? "runtime" };
  for (const exception of event.exception?.values ?? []) {
    exception.value = operation ?? "Mobile runtime exception";
    for (const frame of exception.stacktrace?.frames ?? []) {
      delete frame.vars;
      if (frame.filename) frame.filename = frame.filename.split(/[?#]/)[0];
      if (frame.abs_path) frame.abs_path = frame.abs_path.split(/[?#]/)[0];
    }
  }
}
