import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import sharp from "sharp";

const script = new URL("../scripts/import-creator-config.ts", import.meta.url).pathname;
const snapshot = {
  appUuid: "app-chatvault", displayName: "ChatVault", slug: "chat-vault", scheme: "chatvault",
  iosBundleId: "com.genisent.chatvault", androidApplicationId: "com.genisent.chatvault",
  primaryOrigin: "https://www.agentsyx.com", startUrl: "https://chatvault.genisent.com",
  backgroundColor: "#0F172A", icon: "./assets/install-icon.png", adaptiveForeground: "./assets/adaptive-foreground.png",
  easProjectId: "20873229-109c-4703-b65e-b9f2759a12be", easOwner: "nicholasdickey", handshakePaths: [],
  settingsRevision: 3,
  assetSources: { icon: "https://assets.example.com/icon.png", adaptiveForeground: "https://assets.example.com/foreground.png" },
};

async function runImport(config: unknown, width = 1024) {
  const directory = await mkdtemp(resolve(tmpdir(), "chatvault-import-test-"));
  const png = await sharp({ create: { width, height: width, channels: 4, background: { r: 1, g: 2, b: 3, alpha: 0.5 } } }).png().toBuffer();
  const fixtureFile = resolve(directory, "input.json");
  const fetchMock = resolve(directory, "mock-fetch.mjs");
  await writeFile(fixtureFile, JSON.stringify(config));
  await writeFile(resolve(directory, "mobile-config.json"), "existing configuration");
  await writeFile(fetchMock, `globalThis.fetch = async (url) => {
    if (!['https://assets.example.com/icon.png', 'https://assets.example.com/foreground.png'].includes(String(url))) throw new Error('Unexpected network request');
    return new Response(Buffer.from(${JSON.stringify(png.toString("base64"))}, 'base64'));
  };`);
  const result = spawnSync(process.execPath, ["--experimental-strip-types", "--import", fetchMock, script, fixtureFile], { cwd: directory, encoding: "utf8" });
  return { result, directory, cleanup: () => rm(directory, { recursive: true, force: true }) };
}

describe("Creator configuration import", () => {
  it("turns a downloaded snapshot into the shell configuration and validated assets", async () => {
    const test = await runImport(snapshot);
    try {
      assert.equal(test.result.status, 0, test.result.stderr);
      const actual = JSON.parse(await readFile(resolve(test.directory, "mobile-config.json"), "utf8"));
      assert.equal(actual.appUuid, snapshot.appUuid);
      assert.equal(actual.settingsRevision, 3);
      assert.equal(actual.easProjectId, snapshot.easProjectId);
      const icon = await sharp(resolve(test.directory, "assets/install-icon.png")).metadata();
      assert.equal(icon.width, 1024); assert.equal(icon.hasAlpha, false);
      const foreground = await sharp(resolve(test.directory, "assets/adaptive-foreground.png")).metadata();
      assert.equal(foreground.width, 1024); assert.equal(foreground.hasAlpha, true);
    } finally { await test.cleanup(); }
  });

  it("keeps the current configuration intact if remote asset validation fails", async () => {
    const test = await runImport(snapshot, 128);
    try {
      assert.notEqual(test.result.status, 0);
      assert.equal(await readFile(resolve(test.directory, "mobile-config.json"), "utf8"), "existing configuration");
    } finally { await test.cleanup(); }
  });

  it("rejects a snapshot that substitutes filesystem destinations", async () => {
    const test = await runImport({ ...snapshot, icon: "../../outside.png" });
    try {
      assert.notEqual(test.result.status, 0);
      assert.equal(await readFile(resolve(test.directory, "mobile-config.json"), "utf8"), "existing configuration");
    } finally { await test.cleanup(); }
  });
});
