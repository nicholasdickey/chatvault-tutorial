import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { navigationDecision, parseBridgeMessage, parseHandoff } from "../src/policy.ts";
import { validateMobileConfig } from "../src/config.ts";

const config = validateMobileConfig({
  appUuid: "app-chatvault", displayName: "ChatVault", slug: "chatvault-spike", scheme: "chatvault-spike",
  iosBundleId: "com.example.chatvault", androidApplicationId: "com.example.chatvault",
  primaryOrigin: "https://www.agentsyx.com", startUrl: "https://chatvault.genisent.com",
  backgroundColor: "#0F172A", icon: "./icon.png", adaptiveForeground: "./foreground.png",
  easProjectId: "project", easOwner: "owner", handshakePaths: [],
});
const handoff = {
  handoffId: "a".repeat(64), ticket: "secret", expiresAt: Date.now() + 60000,
  handoffUrl: `${config.primaryOrigin}/mobile/handoff`, completionUrl: `${config.startUrl}/mobile/complete`,
};

describe("native navigation and bridge policy", () => {
  it("allows only exact handoff routes until the server confirms identity", () => {
    assert.equal(navigationDecision(handoff.handoffUrl, "handoff", config), "allow");
    assert.equal(navigationDecision(handoff.completionUrl, "handoff", config), "allow");
    for (const url of [config.startUrl, `${config.primaryOrigin}/sign-in`, "https://accounts.google.com", "https://attacker.example", "javascript:alert(1)", `${config.startUrl}.attacker.example/mobile/complete`]) {
      assert.equal(navigationDecision(url, "handoff", config), "block");
    }
  });
  it("permits the observed satellite Clerk handshake without broadening other hosts or paths", () => {
    const origin = "https://clerk.chatvault.genisent.com";
    const path = "/v1/client/handshake";
    const configured = validateMobileConfig({ ...config, handshakePaths: [{ origin, path }, { origin: "https://clerk.agentsyx.com", path }] });
    assert.equal(navigationDecision(`https://clerk.agentsyx.com${path}`, "handoff", configured), "allow");
    assert.equal(navigationDecision("https://clerk.agentsyx.com/other", "handoff", configured), "block");
    for (const host of [origin, "https://clerk.agentsyx.com"]) {
      assert.equal(navigationDecision(`${host}${path}?redacted=value`, "content", configured), "allow");
      assert.equal(navigationDecision(`${host}/other`, "content", configured), "external");
    }
    assert.equal(navigationDecision(`https://clerk.attacker.example${path}`, "content", configured), "external");
    assert.equal(navigationDecision(`${origin}${path}?__clerk_handshake=redacted`, "handoff", configured), "allow");
    assert.equal(navigationDecision(`${origin}/other`, "handoff", configured), "block");
    assert.equal(navigationDecision(`https://clerk.attacker.example${path}`, "handoff", configured), "block");
    assert.throws(() => validateMobileConfig({ ...config, handshakePaths: [{ origin, path: "/other" }] }));
    assert.throws(() => validateMobileConfig({ ...config, handshakePaths: [{ origin: "https://clerk.attacker.example", path }] }));
  });
  it("opens external content links only after successful handoff", () => {
    assert.equal(navigationDecision(`${config.startUrl}/support`, "content", config), "allow");
    assert.equal(navigationDecision("https://example.com", "content", config), "external");
    assert.equal(navigationDecision("file:///etc/passwd", "content", config), "block");
    assert.equal(navigationDecision("https://user:password@example.com", "content", config), "block");
  });
  it("requires native document URL and payload origin to agree", () => {
    const ready = JSON.stringify({ type: "handoff-ready", stage: "handoff", origin: config.primaryOrigin });
    assert.ok(parseBridgeMessage(ready, handoff.handoffUrl, handoff, config));
    assert.equal(parseBridgeMessage(ready, config.startUrl, handoff, config), null);
    assert.equal(parseBridgeMessage(ready, "https://attacker.example/mobile/handoff", handoff, config), null);
  });
  it("rejects wrong IDs and forged completion from widget documents", () => {
    const complete = { type: "handoff-complete", origin: config.startUrl, handoffId: handoff.handoffId, userId: "user_a", startUrl: config.startUrl };
    assert.ok(parseBridgeMessage(JSON.stringify(complete), handoff.completionUrl, handoff, config));
    assert.equal(parseBridgeMessage(JSON.stringify(complete), config.startUrl, handoff, config), null);
    assert.equal(parseBridgeMessage(JSON.stringify({ ...complete, handoffId: "b".repeat(64) }), handoff.completionUrl, handoff, config), null);
  });
  it("rejects server responses that substitute credential destinations", () => {
    assert.ok(parseHandoff(handoff, config));
    assert.throws(() => parseHandoff({ ...handoff, handoffUrl: "https://attacker.example" }, config));
    assert.throws(() => parseHandoff({ ...handoff, expiresAt: 0 }, config));
  });
  it("refuses placeholder identities and wildcard handshake exceptions", () => {
    assert.throws(() => validateMobileConfig({ ...config, appUuid: "REPLACE_WITH_UUID" }));
    assert.throws(() => validateMobileConfig({ ...config, handshakePaths: [{ origin: config.primaryOrigin, path: "/*" }] }));
  });
});
