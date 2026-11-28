import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { cp, mkdtemp, readFile, writeFile, symlink, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, dirname } from "node:path";
import { fileURLToPath, URL } from "node:url";
import { spawnSync } from "node:child_process";

const project = fileURLToPath(new URL("../", import.meta.url));
const repo = dirname(project.replace(/\/$/, ""));
const require = createRequire(new URL("../package.json", import.meta.url));

describe("cloud build setup", () => {
  it("uses the exact React version required by the installed native renderer", async () => {
    const nativePackage = require.resolve("react-native/package.json");
    const renderer = await readFile(resolve(dirname(nativePackage), "Libraries/Renderer/implementations/ReactNativeRenderer-dev.js"), "utf8");
    const required = /if \("([^"]+)" !== isomorphicReactPackageVersion\)/.exec(renderer)?.[1];
    assert.ok(required, "Native renderer version check must be found");
    assert.equal(require("react/package.json").version, required);
    assert.equal(require("react-dom/package.json").version, required);
    for (const dependency of ["react-native", "@clerk/clerk-expo", "@clerk/clerk-react"]) {
      const fromDependency = createRequire(require.resolve(dependency));
      assert.equal(fromDependency("react/package.json").version, required, `${dependency} must resolve the same React version`);
    }
  });

  it("includes the snapshot/assets and excludes environment files and sibling apps", async () => {
    const easRequire = createRequire(require.resolve("eas-cli/package.json"));
    const { Ignore } = easRequire("./build/vcs/local.js");
    const ignore = await Ignore.createForCopyingAsync(repo);
    for (const path of ["mobile-shell", "mobile-shell/app.config.js", "mobile-shell/mobile-config.json", "mobile-shell/assets/install-icon.png", "mobile-shell/src/mobile-config.js"]) {
      assert.equal(ignore.ignores(path), false, `${path} must be uploaded`);
    }
    for (const path of ["mobile-shell/.env.local", "mobile-shell/.env.production", "mobile-shell/node_modules", "mobile-shell/ios", "mobile-shell/android", "chat-vault-part2", "submission-audit"]) {
      assert.equal(ignore.ignores(path), true, `${path} must be excluded`);
    }
  });

  it("loads without native TypeScript support or an environment file", async () => {
    const directory = await mkdtemp(resolve(tmpdir(), "chatvault-build-config-test-"));
    try {
      for (const name of ["app.config.js", "src/mobile-config.js", "assets/install-icon.png", "assets/adaptive-foreground.png"]) {
        await cp(resolve(project, name), resolve(directory, name), { recursive: true });
      }
      await symlink(resolve(project, "node_modules"), resolve(directory, "node_modules"), "dir");
      await writeFile(resolve(directory, "package.json"), JSON.stringify({ name: "cloud-config-test", version: "0.0.0", type: "module" }));
      const config = JSON.parse(await readFile(resolve(project, "mobile-config.example.json"), "utf8"));
      Object.assign(config, {
        appUuid: "test-app", iosBundleId: "com.example.chatvault", androidApplicationId: "com.example.chatvault",
        easProjectId: "20873229-109c-4703-b65e-b9f2759a12be", easOwner: "test-owner",
        clerkPublishableKey: `pk_test_${Buffer.from("clerk.example.com$").toString("base64").replace(/=+$/, "")}`,
      });
      await writeFile(resolve(directory, "mobile-config.json"), JSON.stringify(config));
      const env: NodeJS.ProcessEnv = { ...process.env, EXPO_NO_TELEMETRY: "1", EXPO_OFFLINE: "1" };
      delete env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
      const output = resolve(directory, "resolved-config.json");
      const code = `const load = require('node:module').createRequire(${JSON.stringify(resolve(project, "node_modules/eas-cli/package.json"))}); require('node:fs').writeFileSync(${JSON.stringify(output)}, JSON.stringify(load('@expo/config').getConfig(process.cwd()).exp));`;
      const probe = resolve(directory, "read-config.cjs");
      await writeFile(probe, code);
      const result = spawnSync(process.execPath, ["--no-experimental-strip-types", probe], { cwd: directory, env, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr);
      const actual = JSON.parse(await readFile(output, "utf8"));
      assert.equal(actual.extra.mobile.clerkPublishableKey, config.clerkPublishableKey);
      assert.equal(actual.extra.eas.projectId, config.easProjectId);
      assert.equal(actual.ios.bundleIdentifier, config.iosBundleId);
      assert.equal(actual.updates.url, `https://u.expo.dev/${config.easProjectId}`);
      assert.deepEqual(actual.runtimeVersion, { policy: "fingerprint" });
      assert.equal(actual.updates.checkAutomatically, "ON_LOAD");
      assert.equal(actual.updates.fallbackToCacheTimeout, 0);
      const mismatch = spawnSync(process.execPath, ["--no-experimental-strip-types", probe], {
        cwd: directory, env: { ...env, EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY: "pk_live_different" }, encoding: "utf8",
      });
      assert.notEqual(mismatch.status, 0, "Conflicting build/update authentication must fail before publishing");
      assert.match(mismatch.stderr, /Clerk key must match the app snapshot/);
    } finally { await rm(directory, { recursive: true, force: true }); }
  });

  it("isolates standalone staging/production updates and retains Metro preview", async () => {
    const { build } = JSON.parse(await readFile(resolve(project, "eas.json"), "utf8"));
    assert.equal(build.preview.developmentClient, true);
    assert.equal(build.preview.channel, undefined);
    assert.equal(build.staging.developmentClient, false);
    assert.equal(build.staging.distribution, "internal");
    assert.equal(build.production.developmentClient, false);
    assert.equal(build.production.distribution, "store");
    assert.equal(build.staging.channel, "staging");
    assert.equal(build.production.channel, "production");
    // Both binaries target the existing production ChatVault backend, allowing
    // a tested staging bundle to be republished unchanged to production.
    assert.equal(build.staging.environment, build.production.environment);
    assert.equal(build.staging.environment, "production");
  });
});
