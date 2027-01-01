import { test } from "node:test";
import assert from "node:assert/strict";
import { APP_SURFACE_KEY, updateHostSurface } from "../../src/host-surface.js";
import { notifyFailure } from "../../src/widget-failure.js";

test("only first-party hosts receive a fixed failure signal", () => {
  const messages: unknown[] = [];
  const parent = { postMessage: (message: unknown) => { messages.push(message); } };
  const error = new Error("private content");
  notifyFailure(error, parent);
  for (const kind of ["chatgpt", "claude", "web-app", "native-app"]) {
    updateHostSurface({ [APP_SURFACE_KEY]: { version: 1, kind } });
    notifyFailure(error, parent);
    notifyFailure(new Error("Subscription required. Redirecting to subscription page..."), parent);
  }
  assert.deepEqual(messages, Array(2).fill({ type: "mcp-widget-runtime-error" }));
});
