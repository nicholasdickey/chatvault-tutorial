import { test } from "node:test";
import assert from "node:assert/strict";
import { APP_SURFACE_KEY, appOwnsChrome, getAppOwnsChrome, subscribeHostSurface, updateHostSurface } from "../../src/host-surface.js";

test("only explicit supported app surfaces remove widget chrome", () => {
  for (const kind of ["web-app", "native-app"]) {
    assert.equal(appOwnsChrome({ [APP_SURFACE_KEY]: { version: 1, kind } }), true);
  }
  for (const context of [undefined, {}, { platform: "mobile" }, { hostInfo: { name: "Agentsyx" } }, { [APP_SURFACE_KEY]: { version: 2, kind: "web-app" } }, { [APP_SURFACE_KEY]: { version: 1, kind: "chatgpt" } }]) {
    assert.equal(appOwnsChrome(context), false);
  }
});
test("surface notifications update UI and partial theme updates retain surface", () => {
  let changes = 0;
  const unsubscribe = subscribeHostSurface(() => changes++);
  try {
    updateHostSurface({ [APP_SURFACE_KEY]: { version: 1, kind: "native-app", os: "ios" } });
    assert.equal(getAppOwnsChrome(), true);
    updateHostSurface({ theme: "dark" });
    assert.equal(getAppOwnsChrome(), true);
    assert.equal(changes, 1);
    updateHostSurface({ [APP_SURFACE_KEY]: null });
    assert.equal(getAppOwnsChrome(), false);
    assert.equal(changes, 2);
  } finally { unsubscribe(); }
});
