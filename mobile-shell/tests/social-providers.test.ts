import { describe, it, mock } from "node:test";
import assert from "node:assert/strict";
import { loadSocialProviders, runSocialSignIn, socialEnvironmentUrl, socialProvidersFromEnvironment } from "../src/social-providers.ts";
const item = (name: string, extra = {}) => ({ name, enabled: true, authenticatable: true, ...extra });
const key = `pk_live_${Buffer.from("clerk.example.com$").toString("base64url")}`;

describe("native social login", () => {
  it("discovers enabled providers without a Google/Microsoft-only list", () => {
    assert.deepEqual(socialProvidersFromEnvironment({ user_settings: { social: {
      oauth_google: item("Google"), oauth_microsoft: item("Microsoft"), oauth_apple: item("Apple"), oauth_custom_example: item("Example"),
      oauth_disabled: item("Disabled", { enabled: false }), oauth_link: item("Link", { authenticatable: false }),
      oauth_hidden: item("Hidden", { not_selectable: true }), oauth_deprecated: item("Old", { deprecated: true }),
      saml: item("Not social"), oauth_invalid: null,
    } } }), [
      { strategy: "oauth_google", name: "Google" }, { strategy: "oauth_microsoft", name: "Microsoft" },
      { strategy: "oauth_apple", name: "Apple" }, { strategy: "oauth_custom_example", name: "Example" },
    ]);
    assert.deepEqual(socialProvidersFromEnvironment({ user_settings: { social: {} } }), []);
    assert.throws(() => socialProvidersFromEnvironment({}));
  });
  it("projects HTTPS provider artwork and ignores unsafe or malformed URLs", () => {
    const providers = socialProvidersFromEnvironment({ user_settings: { social: {
      oauth_google: item("Google", { logo_url: "https://img.clerk.com/static/google.png" }),
      oauth_microsoft: item("Microsoft", { logo_url: "javascript:alert(1)" }),
      oauth_apple: item("Apple", { logo_url: "https://user:secret@example.com/icon.png" }),
      oauth_example: item("Example", { logo_url: "not a url" }),
    } } });
    assert.equal(providers[0].logoUrl, "https://img.clerk.com/static/google.png");
    assert.ok(providers.slice(1).every(provider => provider.logoUrl === undefined));
  });
  it("uses the configured public Clerk instance with an abortable request and no credentials", async () => {
    assert.equal(socialEnvironmentUrl(key), "https://clerk.example.com/v1/environment");
    assert.throws(() => socialEnvironmentUrl("bad-key"));
    const controller = new AbortController();
    const fetcher = mock.method(globalThis, "fetch", async (url: RequestInfo | URL, options?: RequestInit) => {
      assert.equal(url, "https://clerk.example.com/v1/environment");
      assert.equal(options?.signal, controller.signal);
      assert.equal(options?.cache, "no-store");
      assert.equal(options?.headers, undefined);
      return { ok: true, json: async () => ({ user_settings: { social: { oauth_microsoft: item("Microsoft") } } }) } as Response;
    });
    try { assert.deepEqual(await loadSocialProviders(key, controller.signal), [{ strategy: "oauth_microsoft", name: "Microsoft" }]); }
    finally { fetcher.mock.restore(); }
  });
  it("rejects metadata errors instead of guessing Google is enabled", async () => {
    const fetcher = mock.method(globalThis, "fetch", async () => ({ ok: false } as Response));
    try { await assert.rejects(loadSocialProviders(key), /unavailable/); }
    finally { fetcher.mock.restore(); }
  });
  for (const strategy of ["oauth_google", "oauth_microsoft", "oauth_apple"] as const) {
    it(`preserves ${strategy} and the app callback, then activates the returned session`, async () => {
      const order: string[] = [];
      const outcome = await runSocialSignIn(strategy, "chatvault-spike-dev://oauth-callback", async params => {
        assert.deepEqual(params, { strategy, redirectUrl: "chatvault-spike-dev://oauth-callback" });
        order.push("provider");
        return { createdSessionId: "test-session", setActive: async params => { assert.deepEqual(params, { session: "test-session" }); order.push("activate"); } };
      }, () => order.push("activating"));
      assert.equal(outcome, "complete"); assert.deepEqual(order, ["provider", "activating", "activate"]);
    });
  }
  for (const type of ["cancel", "dismiss"]) {
    it(`does not activate a ${type} result`, async () => {
      const activate = mock.fn(async () => {});
      assert.equal(await runSocialSignIn("oauth_microsoft", "chatvault://oauth-callback", async () => ({ createdSessionId: "ignored", authSessionResult: { type }, setActive: activate }), () => assert.fail("must not activate")), "cancelled");
      assert.equal(activate.mock.callCount(), 0);
    });
  }
  it("does not activate incomplete sign-up and propagates activation failure", async () => {
    assert.equal(await runSocialSignIn("oauth_microsoft", "chatvault://oauth-callback", async () => ({ createdSessionId: null }), () => assert.fail()), "incomplete");
    await assert.rejects(runSocialSignIn("oauth_microsoft", "chatvault://oauth-callback", async () => ({ createdSessionId: "test", setActive: async () => { throw new Error("activation failed"); } }), () => {}), /activation failed/);
  });
});
