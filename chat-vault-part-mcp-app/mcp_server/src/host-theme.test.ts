import assert from "node:assert/strict";
import { test } from "node:test";
import { installHostTheme } from "../../src/host-theme.js";
import type { App } from "@modelcontextprotocol/ext-apps";

test("host theme wins over the device and survives partial context updates", () => {
  let systemDark = true;
  let mediaChanged = () => {};
  const attrs: Record<string, string> = {};
  const style: Record<string, string> = {};
  let darkClass = false;
  const oldWindow = globalThis.window, oldDocument = globalThis.document;
  Object.defineProperty(globalThis, "window", { configurable: true, value: { matchMedia: () => ({ get matches() { return systemDark; }, addEventListener: (_: string, fn: () => void) => { mediaChanged = fn; } }) } });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { documentElement: { setAttribute: (key: string, value: string) => { attrs[key] = value; }, style, classList: { toggle: (_: string, value: boolean) => { darkClass = value; } } } } });
  const app = { getHostContext: () => undefined, onhostcontextchanged: undefined as undefined | ((ctx: { theme?: "light" | "dark" }) => void) };
  try {
    installHostTheme(app as unknown as App);
    assert.equal(attrs["data-theme"], "dark");
    systemDark = false; mediaChanged();
    assert.equal(attrs["data-theme"], "light");
    app.onhostcontextchanged!({ theme: "dark" });
    assert.equal(darkClass, true);
    mediaChanged();
    assert.equal(attrs["data-theme"], "dark");
    app.onhostcontextchanged!({});
    assert.equal(attrs["data-theme"], "dark");
    app.onhostcontextchanged!({ theme: "light" });
    systemDark = true; mediaChanged();
    assert.equal(attrs["data-theme"], "light");
    assert.equal(style.colorScheme, "light");
    assert.equal(darkClass, false);
  } finally {
    Object.defineProperty(globalThis, "window", { configurable: true, value: oldWindow });
    Object.defineProperty(globalThis, "document", { configurable: true, value: oldDocument });
  }
});
