/**
 * make-favicon.mjs — renders public/favicon.ico (16, 32 and 48 px) from
 * public/favicon.svg:
 *   node tools/make-favicon.mjs
 *
 * Browsers that take SVG icons use favicon.svg; this is for the ones that
 * don't, and for anything that asks for /favicon.ico by name (which would
 * otherwise get the 404 page). An ICO here is a small header and directory
 * followed by PNG images, drawn by a headless browser like make-og.mjs.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const svg = fs.readFileSync(path.join(ROOT, "public", "favicon.svg"), "utf8");
const SIZES = [16, 32, 48];

let browser;
try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ channel: "chrome" }); }
const page = await browser.newPage({ deviceScaleFactor: 1 });
const pngs = [];
for (const n of SIZES) {
  await page.setViewportSize({ width: n, height: n });
  await page.setContent(`<!DOCTYPE html><style>*{margin:0}body{background:transparent}img{display:block;width:${n}px;height:${n}px}</style>
    <img src="data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}">`);
  await page.waitForFunction(() => document.images[0].complete);
  pngs.push(await page.screenshot({ omitBackground: true }));
}
await browser.close();

const head = Buffer.alloc(6 + 16 * pngs.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
let offset = head.length;
pngs.forEach((png, i) => {
  const e = 6 + 16 * i, n = SIZES[i];
  head.writeUInt8(n, e); head.writeUInt8(n, e + 1);        // width, height (0 would mean 256)
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6); // planes, bits per pixel
  head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(offset, e + 12);
  offset += png.length;
});
fs.writeFileSync(path.join(ROOT, "public", "favicon.ico"), Buffer.concat([head, ...pngs]));
console.log(`favicon.ico written (${SIZES.join(", ")} px, ${offset} bytes)`);
