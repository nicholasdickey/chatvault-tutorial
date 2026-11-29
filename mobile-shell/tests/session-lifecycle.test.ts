import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { webSessionLifecycleScript } from "../src/session-lifecycle.ts";
const origin = "https://app.example.com";
test("website sign-out reaches native after delayed Clerk startup, with one watcher", () => {
  const messages: string[] = [], pending: (() => void)[] = [];
  let listener: ((value: { session: unknown }) => void) | undefined;
  let attached = 0;
  const window: any = { ReactNativeWebView: { postMessage: (message: string) => messages.push(message) } };
  window.top = window;
  const context = { window, location: { origin }, setTimeout: (fn: () => void) => pending.push(fn) };
  const script = webSessionLifecycleScript(origin, "expected");
  runInNewContext(script, context);
  assert.equal(messages.length, 0);
  window.Clerk = { loaded: true, user: { id: "expected" }, session: {}, addListener: (fn: typeof listener) => { attached++; listener = fn; } };
  pending.shift()!();
  runInNewContext(script, context);
  assert.equal(attached, 1);
  listener!({ session: {} });
  assert.equal(messages.length, 0);
  listener!({ session: null });
  assert.deepEqual(JSON.parse(messages[0]), { type: "mobile-session-ended", origin });
});
test("does not attach to a different origin or user", () => {
  for (const [documentOrigin, user] of [["https://other.example.com", "expected"], [origin, "other"]]) {
    let attached = 0;
    const window: any = { Clerk: { loaded: true, user: { id: user }, session: {}, addListener: () => attached++ } };
    window.top = window;
    runInNewContext(webSessionLifecycleScript(origin, "expected"), { window, location: { origin: documentOrigin } });
    assert.equal(attached, 0);
  }
});
