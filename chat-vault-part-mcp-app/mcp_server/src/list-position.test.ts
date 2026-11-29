import { test } from "node:test";
import assert from "node:assert/strict";
import { LIST_NAVIGATION_KEY, supportsListNavigation } from "../../src/chat-vault/list-position.js";
test("parent scroll requests are enabled only by the explicit supported capability", () => {
  assert.equal(supportsListNavigation({ [LIST_NAVIGATION_KEY]: { version: 1 } }), true);
  for (const value of [undefined, {}, { platform: "mobile" }, { hostInfo: { name: "Agentsyx" } }, { [LIST_NAVIGATION_KEY]: { version: 2 } }]) assert.equal(supportsListNavigation(value), false);
});
