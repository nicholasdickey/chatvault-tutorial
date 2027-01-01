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
    for (const path of ["mobile-shell/.env.local", "mobile-shell/.env.production", "mobile-shell/.checkpoints", "mobile-shell/.checkpoints/private.tar.gz", "mobile-shell/node_modules", "mobile-shell/ios", "mobile-shell/android", "chat-vault-part2", "submission-audit"]) {
      assert.equal(ignore.ignores(path), true, `${path} must be excluded`);
    }
  });

  it("uses transparent splash art rather than an opaque app-icon tile", async () => {
    const sharp = require("sharp");
    for (const [asset, width, height] of [["splash-mark.png", 1024, 1024], ["splash-lockup.png", 1200, 900]] as const) {
      const file = resolve(project, "assets", asset);
      const metadata = await sharp(file).metadata();
      assert.equal(metadata.width, width);
      assert.equal(metadata.height, height);
      const corner = await sharp(file).ensureAlpha().extract({ left: 0, top: 0, width: 1, height: 1 }).raw().toBuffer();
      assert.equal(corner[3], 0, `${asset} must not have an opaque square background`);
    }
  });

  it("loads without native TypeScript support or an environment file", async () => {
    const directory = await mkdtemp(resolve(tmpdir(), "chatvault-build-config-test-"));
    try {
      for (const name of ["app.config.js", "src/mobile-config.js", "src/app-variant.js", "assets/install-icon.png", "assets/adaptive-foreground.png", "assets/splash-mark.png", "assets/splash-lockup.png"]) {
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
      const env: NodeJS.ProcessEnv = { ...process.env, APP_VARIANT: "production", EXPO_NO_TELEMETRY: "1", EXPO_OFFLINE: "1" };
      delete env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;
      delete env.EXPO_PUBLIC_SENTRY_DSN;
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
      const sentry = (cfg: typeof actual) => cfg.plugins.find((p: unknown[]) => p[0] === "@sentry/react-native/expo");
      assert.equal(sentry(actual), undefined);
      const monitored = spawnSync(process.execPath, ["--no-experimental-strip-types", probe], {
        cwd: directory, encoding: "utf8",
        env: { ...env, EXPO_PUBLIC_SENTRY_DSN: "https://public@example.invalid/1",
          SENTRY_ORG: "example", SENTRY_PROJECT: "mobile", SENTRY_AUTH_TOKEN: "build-secret-fixture" },
      });
      assert.equal(monitored.status, 0, monitored.stderr);
      const resolved = await readFile(output, "utf8");
      assert.ok(!resolved.includes("build-secret-fixture"));
      assert.deepEqual(sentry(JSON.parse(resolved))[1].experimental_android, {
        enableAndroidGradlePlugin: true, uploadNativeSymbols: true, autoUploadNativeSymbols: true,
        includeNativeSources: false, includeSourceContext: false,
      });
      const development = spawnSync(process.execPath, ["--no-experimental-strip-types", probe], {
        cwd: directory, env: { ...env, APP_VARIANT: "development" }, encoding: "utf8",
      });
      assert.equal(development.status, 0, development.stderr);
      const dev = JSON.parse(await readFile(output, "utf8"));
      assert.equal(dev.ios.bundleIdentifier, `${config.iosBundleId}.dev`);
      assert.equal(dev.android.package, `${config.androidApplicationId}.dev`);
      assert.equal(dev.scheme, `${config.scheme}-dev`);
      assert.equal(dev.extra.mobile.scheme, dev.scheme);
      assert.equal(dev.extra.mobile.iosBundleId, dev.ios.bundleIdentifier);
      assert.equal(dev.extra.mobile.displayName, `Dev · ${config.displayName}`);
      assert.equal(dev.extra.eas.projectId, actual.extra.eas.projectId);
      assert.deepEqual(actual.plugins.find((p: unknown[]) => p[0] === "expo-dev-client"), ["expo-dev-client", { addGeneratedScheme: false }]);
      assert.deepEqual(dev.plugins.find((p: unknown[]) => p[0] === "expo-dev-client"), ["expo-dev-client", { addGeneratedScheme: true }]);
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
    assert.equal(build.preview.env.APP_VARIANT, "development");
    assert.equal(build.development.extends, "preview");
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
    assert.equal(build.staging.env.APP_VARIANT, "production");
    assert.equal(build.production.env.APP_VARIANT, "production");
  });
});
