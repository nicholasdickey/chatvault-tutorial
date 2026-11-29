import { readFile, mkdir, writeFile, rename, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import sharp from "sharp";
import { validateMobileConfig } from "../src/config.ts";

const filename = process.argv[2];
if (!filename) throw new Error("Usage: npm run configure -- /path/to/downloaded/mobile-config.json");
const raw = await readFile(filename, "utf8");
const snapshot = JSON.parse(raw);
const config = validateMobileConfig(snapshot);
if (config.icon !== "./assets/install-icon.png" || config.adaptiveForeground !== "./assets/adaptive-foreground.png") {
  throw new Error("Build configuration must use the shell's expected local asset paths");
}
if (!snapshot.assetSources || typeof snapshot.assetSources.icon !== "string" || typeof snapshot.assetSources.adaptiveForeground !== "string") {
  throw new Error("Download a configuration with icon source URLs from Agentsyx Creator");
}

async function downloadPng(source: string) {
  const url = new URL(source);
  if (url.protocol !== "https:" || url.username || url.password || url.hash) throw new Error("Image sources must be HTTPS URLs without credentials");
  const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(15000) });
  if (!response.ok || !response.body) throw new Error("Unable to download a configured mobile image");
  const reader = response.body.getReader();
  let size = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 5 * 1024 * 1024) { await reader.cancel(); throw new Error("Mobile images must be at most 5 MB"); }
    chunks.push(value);
  }
  const png = Buffer.concat(chunks);
  const metadata = await sharp(png, { limitInputPixels: 1024 * 1024 }).metadata();
  if (metadata.format !== "png" || metadata.width !== 1024 || metadata.height !== 1024 || (metadata.pages ?? 1) !== 1) {
    throw new Error("Mobile images must be static 1024 × 1024 PNGs");
  }
  return png;
}

// Validate both remote files before replacing any part of the current snapshot.
const [icon, foreground] = await Promise.all([
  downloadPng(snapshot.assetSources.icon), downloadPng(snapshot.assetSources.adaptiveForeground),
]);
if ((await sharp(foreground).stats()).isOpaque) throw new Error("Android foreground must include transparency");
const opaqueIcon = await sharp(icon).flatten({ background: config.backgroundColor }).png().toBuffer();
const iconFile = resolve(config.icon);
const foregroundFile = resolve(config.adaptiveForeground);
await mkdir(dirname(iconFile), { recursive: true });
const files = [[iconFile, opaqueIcon], [foregroundFile, foreground], [resolve("mobile-config.json"), raw]] as const;
try {
  for (const [path, content] of files) await writeFile(`${path}.tmp`, content);
  for (const [path] of files) await rename(`${path}.tmp`, path);
} finally {
  for (const [path] of files) await rm(`${path}.tmp`, { force: true });
}
console.log(`Imported ${config.displayName} mobile configuration (revision ${snapshot.settingsRevision ?? "unknown"}).`);
console.log("No build, deployment, or store submission was started.");
