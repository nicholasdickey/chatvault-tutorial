import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { appVariant } from "../src/app-variant.js";

describe("app variant identity", () => {
  it("isolates installed identities without changing the backend or project", () => {
    const base = { displayName: "ChatVault", iosBundleId: "com.genisent.chatvault", androidApplicationId: "com.genisent.chatvault", scheme: "chatvault-spike", easProjectId: "project", startUrl: "https://chatvault.genisent.com" };
    const before = { ...base };
    const dev = appVariant(base, "development");
    assert.equal(dev.iosBundleId, "com.genisent.chatvault.dev");
    assert.equal(dev.androidApplicationId, "com.genisent.chatvault.dev");
    assert.equal(dev.scheme, "chatvault-spike-dev");
    assert.equal(dev.easProjectId, base.easProjectId);
    assert.equal(dev.startUrl, base.startUrl);
    assert.deepEqual(base, before);
    assert.deepEqual(appVariant(base), base);
    assert.throws(() => appVariant(base, "typo"), /Unknown APP_VARIANT/);
  });
});
