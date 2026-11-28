import { readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

const assets = new URL("../assets/", import.meta.url);
const mark = await readFile(new URL("splash-mark.svg", assets), "utf8");
await sharp(Buffer.from(mark)).resize(1024, 1024).png().toFile(new URL("splash-mark.png", assets).pathname);
// Reuse the same vector glyph for the iOS wordmark and RN loading view.
const glyph = mark.slice(mark.indexOf('>') + 1, mark.lastIndexOf('</svg>'));
const lockup = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="900" viewBox="0 0 1200 900">
  <g transform="translate(190 -64) scale(1.6)">${glyph}</g>
  <text x="600" y="722" text-anchor="middle" fill="#F1F5F9" font-family="DejaVu Sans, sans-serif" font-size="128" font-weight="600" letter-spacing="-5">Chat Vault</text>
  <text x="600" y="820" text-anchor="middle" fill="#94A3B8" font-family="DejaVu Sans, sans-serif" font-size="44" font-weight="400" letter-spacing="7">BY GENISENT</text>
</svg>`;
await writeFile(new URL("splash-lockup.svg", assets), lockup);
await sharp(Buffer.from(lockup)).png().toFile(new URL("splash-lockup.png", assets).pathname);
console.log("Generated transparent native splash mark and iOS/loading lockup.");
