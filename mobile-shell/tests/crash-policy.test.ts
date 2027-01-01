import { test } from "node:test";
import assert from "node:assert/strict";
import { redactCrash } from "../src/crash-policy.ts";

test("crash reports retain source coordinates without session or message data", () => {
  const event = {
    user: { email: "secret" }, request: "secret", contexts: { app: "secret" },
    tags: { operation: "webview.load", ticket: "secret" }, message: "secret",
    extra: "secret", transaction: "secret", breadcrumbs: ["secret"],
    exception: { values: [{ value: "secret", stacktrace: { frames: [
      { filename: "app.js?ticket=secret", abs_path: "app.js#secret", vars: { code: "secret" }, lineno: 4 },
    ] } }] },
  };
  redactCrash(event);
  assert(!JSON.stringify(event).includes("secret"));
  assert.equal(event.exception.values[0].stacktrace.frames[0].lineno, 4);
  assert.equal(event.exception.values[0].value, "webview.load");
});
