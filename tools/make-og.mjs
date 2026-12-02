/**
 * make-og.mjs — renders the link preview image, public/og.png (1200 × 630):
 *   node tools/make-og.mjs
 *
 * The site's own fonts, mark and figure, drawn by a headless browser
 * (Playwright's Chromium, or the installed Google Chrome). Re-run it if the
 * headline or the brand changes; the PNG is committed.
 */
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { BY_ID, GROUND } from "../public/js/figures/poses.js";
import { EXERCISES } from "../public/js/config.js";
import { build } from "../public/js/figures/rig.js";
import { figureMarkup, bounds } from "../public/js/figures/draw.js";
import { angleMark } from "../public/js/figures/annotate.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const FONTS = "https://og.local/fonts";               // served from public/fonts by the route below

// The squat at the bottom of a good rep, drawn in light like the site's
// figures, with its knee protractor: the angle in the box is measured from
// this pose, not typed in.
const ex = BY_ID.squat, s = build(ex.bottom), b = bounds(s, 70);
const H = 430, W = Math.round(H * b.w / b.h);
const floorUp = Math.round((b.y1 - GROUND) / b.h * H);   // px from the drawing's foot up to its floor line
const figure = `<svg viewBox="${b.x0} ${b.y0} ${b.w} ${b.h}" height="${H}" width="${W}">
  <defs><filter id="glow" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
    <feGaussianBlur in="SourceGraphic" stdDeviation="3.2" result="soft"/>
    <feMerge><feMergeNode in="soft"/><feMergeNode in="soft"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter></defs>
  <g filter="url(#glow)">${figureMarkup(s, { color: "#2ee59d", floor: { x0: b.x0 + 20, x1: b.x1 - 20 }, headFill: "#0d1326" })}</g>
  ${angleMark(s.hpN, s.kneeN, s.ankN, { r: 34 })}
</svg>`;

// The hero's grade scale: F to A, the letters where their grades begin.
const stops = [["F", 0], ["D", 60], ["C", 70], ["B", 80], ["A", 90]];

const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
@font-face { font-family: Unbounded; font-weight: 500; src: url("${FONTS}/unbounded-latin-500-normal.woff2"); }
@font-face { font-family: Unbounded; font-weight: 700; src: url("${FONTS}/unbounded-latin-700-normal.woff2"); }
@font-face { font-family: Unbounded; font-weight: 800; src: url("${FONTS}/unbounded-latin-800-normal.woff2"); }
* { margin: 0; box-sizing: border-box; }
body { width: 1200px; height: 630px; background: #090d1c; color: #eef1fb; overflow: hidden; position: relative; }
.mono { font: 600 13px ui-monospace, "SF Mono", Menlo, monospace; letter-spacing: .14em; text-transform: uppercase; color: #a6aecb; }
.grid { position: absolute; inset: 0; background-image: linear-gradient(rgba(238,241,251,.045) 1px, transparent 1px), linear-gradient(90deg, rgba(238,241,251,.045) 1px, transparent 1px); background-size: 24px 24px; }
.cone { position: absolute; right: 70px; top: -40px; width: 460px; height: 640px; background: radial-gradient(50% 60% at 50% 55%, rgba(46,229,157,.16), transparent 70%), linear-gradient(180deg, rgba(46,229,157,.10), transparent 75%); clip-path: polygon(38% 0, 62% 0, 100% 100%, 0 100%); filter: blur(18px); }
.vignette { position: absolute; inset: 0; background: radial-gradient(120% 90% at 55% 45%, transparent 55%, rgba(4,6,14,.75)); }
.logo { position: absolute; left: 72px; top: 60px; display: flex; align-items: center; gap: 12px; font-family: Unbounded; font-weight: 700; font-size: 28px; letter-spacing: -.02em; }
.logo em { font-style: normal; background: linear-gradient(100deg, #ffbe3d, #c6ef4e 45%, #2ee59d); -webkit-background-clip: text; color: transparent; }
.spec { position: absolute; right: 72px; top: 64px; text-align: right; line-height: 1.75; }
.tag { position: absolute; left: 72px; top: 128px; display: flex; align-items: center; gap: 10px; }
.tag::before { content: ""; width: 18px; height: 1.5px; background: #c6ef4e; }
h1 { position: absolute; left: 68px; bottom: 112px; font-family: Unbounded; font-weight: 500; letter-spacing: -.045em; line-height: .95; }
h1 span { display: block; font-size: 46px; }
h1 b { display: block; font-weight: 800; font-size: 118px; letter-spacing: -.055em; line-height: .92; margin: 6px 0 4px; }
h1 .dim { color: #a6aecb; }
.fig { position: absolute; right: 92px; bottom: 96px; }
.cap { position: absolute; right: 92px; bottom: ${96 + floorUp - 30}px; width: ${W}px; text-align: center; font-size: 11px; color: #808aac; }
.scale { position: absolute; left: 72px; right: 72px; bottom: 44px; height: 4px; border-radius: 4px; background: linear-gradient(90deg, #ff4d6d 0%, #ff7a45 55%, #ffbe3d 70%, #c6ef4e 85%, #2ee59d 100%); }
.scale i { position: absolute; top: 9px; transform: translateX(-50%); font-style: normal; font-size: 11px; color: #808aac; }
.scale i::before { content: ""; position: absolute; left: 50%; top: -11px; width: 1px; height: 8px; background: #2e3a63; }
.vf-dim path { fill: none; stroke: #eef1fb; stroke-linecap: round; }
.vf-dim-arc { stroke-width: 1.6; opacity: .9; } .vf-dim-tick { stroke-width: 1.2; opacity: .7; } .vf-dim-lead { stroke-width: 1; opacity: .7; }
.vf-dim rect { fill: #090d1c; stroke: #eef1fb; stroke-width: 1; opacity: .95; }
.vf-dim text { font: 600 15px ui-monospace, "SF Mono", Menlo, monospace; fill: #eef1fb; font-variant-numeric: tabular-nums; }
</style></head><body>
<div class="grid"></div><div class="cone"></div>
<div class="fig">${figure}</div>
<div class="vignette"></div>
<div class="logo"><svg width="36" height="36" viewBox="0 0 32 32"><defs><linearGradient id="g" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#ff4d6d"/><stop offset=".45" stop-color="#ffbe3d"/><stop offset=".75" stop-color="#c6ef4e"/><stop offset="1" stop-color="#2ee59d"/></linearGradient></defs><path d="M5 26 H28 M5 26 L19 5" fill="none" stroke="url(#g)" stroke-width="3.2" stroke-linecap="round"/><path d="M14.5 26 A9.5 9.5 0 0 0 10.3 18.1" fill="none" stroke="url(#g)" stroke-width="2.2" stroke-linecap="round"/><circle cx="5" cy="26" r="3.6" fill="#eef1fb"/></svg><span>Vertex<em>Form</em></span></div>
<div class="spec mono">${EXERCISES.length} exercises · scored 0 to 100<br>The video never leaves your device</div>
<div class="tag mono">Form coach · runs in your browser</div>
<h1><span>Your webcam grades</span><b>every rep</b><span class="dim">from 0 to 100.</span></h1>
<div class="cap mono">Fig 01 · Squat · good form</div>
<div class="scale mono">${stops.map(([k, v]) => `<i style="left:${v}%">${k}</i>`).join("")}</div>
</body></html>`;

let browser;
try { browser = await chromium.launch(); } catch { browser = await chromium.launch({ channel: "chrome" }); }
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.route("https://og.local/**", (r) => {
  const u = new URL(r.request().url());
  if (u.pathname === "/") return r.fulfill({ contentType: "text/html; charset=utf-8", body: html });
  return r.fulfill({ contentType: "font/woff2", body: fs.readFileSync(path.join(ROOT, "public", u.pathname)) });
});
await page.goto("https://og.local/", { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(ROOT, "public", "og.png") });
await browser.close();
console.log("og.png written");
