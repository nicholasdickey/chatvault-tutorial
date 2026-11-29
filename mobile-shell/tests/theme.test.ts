import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import { systemThemeScript, webThemeMessage } from "../src/theme.ts";

test("native theme reaches only the configured top-level Web App", () => {
  const events: string[] = [];
  const window: any = { dispatchEvent: (event: { type: string }) => events.push(event.type) };
  window.top = window;
  const context = { window, location: { origin: "https://app.example.com" }, Event: class { type: string; constructor(type: string) { this.type = type; } } };
  runInNewContext(systemThemeScript("dark", context.location.origin), context);
  assert.equal(window.__agentsyxSystemTheme, "dark");
  assert.deepEqual(events, ["agentsyx:system-theme"]);
  context.location.origin = "https://untrusted.example.com";
  runInNewContext(systemThemeScript("light", "https://app.example.com"), context);
  assert.equal(window.__agentsyxSystemTheme, "dark");
  context.location.origin = "https://app.example.com";
  window.top = {};
  runInNewContext(systemThemeScript("light", context.location.origin), context);
  assert.equal(window.__agentsyxSystemTheme, "dark");
});
test("effective Web App theme can update shell appearance without accepting other messages", () => {
  const origin = "https://app.example.com";
  const message = JSON.stringify({ type: "mobile-theme-changed", origin, theme: "light" });
  assert.equal(webThemeMessage(message, origin + "/", origin), "light");
  assert.equal(webThemeMessage(message, "https://untrusted.example.com", origin), null);
  assert.equal(webThemeMessage(message.replace('"light"', '"invalid"'), origin, origin), null);
  assert.equal(webThemeMessage(message.replace('mobile-theme-changed', 'handoff-complete'), origin, origin), null);
});
