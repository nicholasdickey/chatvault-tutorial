import { readFile, writeFile, mkdir } from "node:fs/promises";
import sharp from "sharp";

const assets = new URL("../assets/", import.meta.url);
await mkdir(assets, { recursive: true });
const input = process.argv[2] || new URL("vault-source.svg", assets);
const original = await readFile(input, "utf8");
if (!original.includes('viewBox="0 0 1024 1024"')) throw new Error("Expected the ChatVault 1024 SVG source");
await writeFile(new URL("vault-source.svg", assets), original);
const opaque = original.replace('rx="220"', 'rx="0"');
await sharp(Buffer.from(opaque)).resize(1024, 1024).flatten({ background: "#0F172A" }).png().toFile(new URL("install-icon.png", assets).pathname);
const foreground = original.replace(/<rect x="0" y="0" width="1024" height="1024"[^>]*><\/rect>/, "");
await sharp(Buffer.from(foreground)).resize(900, 900).extend({ top: 62, bottom: 62, left: 62, right: 62, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(new URL("adaptive-foreground.png", assets).pathname);
console.log("Generated opaque install icon and padded transparent Android foreground.");
