import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { surfaceScript } from "../src/surface.ts";
test("native publishes explicit iOS/Android surface only to the configured top-level app", () => {
  for (const os of ["ios", "android"]) {
    const events: string[] = [];
    const window: any = { dispatchEvent: (event: { type: string }) => events.push(event.type) };
    window.top = window;
    const context = { window, location: { origin: "https://app.example.com" }, Event: class { type: string; constructor(type: string) { this.type = type; } } };
    runInNewContext(surfaceScript(os, context.location.origin), context);
    assert.equal(window.__agentsyxSurface.kind, "native-app");
    assert.equal(window.__agentsyxSurface.os, os);
    assert.deepEqual(events, ["agentsyx:surface-changed"]);
    delete window.__agentsyxSurface;
    context.location.origin = "https://untrusted.example.com";
    runInNewContext(surfaceScript(os, "https://app.example.com"), context);
    assert.equal(window.__agentsyxSurface, undefined);
  }
});
