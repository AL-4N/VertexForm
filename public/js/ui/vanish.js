/**
 * vanish.js — how things leave a trainer screen when you keep them or lose
 * them, each tied to what happened:
 *
 *   disintegrate  deleted for good: a line sweeps across the thing and it
 *                 comes apart into points behind it, which drift off and
 *                 fade. A skeleton (a rep's replay) breaks into points along
 *                 its own bones, in its own grade colour, the body turning
 *                 back into tracking data; anything else into dust in its
 *                 text and line colours. Only for deletions that can't be
 *                 undone (a replay, a routine).
 *   genie         kept: a rep's replay pours into the thumbnail it's kept
 *                 as: first it bends into a funnel (its far edge keeps its
 *                 size, its near edge pinches to the thumbnail's), then it
 *                 slides down the funnel slice by slice, the nearest first,
 *                 each slice as wide as the funnel where it is.
 *
 * Both draw on a canvas laid over the page for under a second, then remove
 * it; the page itself only gets a clip-path (disintegrate) or nothing.
 * Reduced motion: they resolve at once and nothing moves.
 */

import { CURVE, ease } from "./ease.js";
import { reducedMotion } from "./motion.js";

const ok = () => !reducedMotion() && !!document.body.animate;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** A fixed canvas over a page rectangle (CSS px), sharp on any screen. */
function overlay(r) {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const c = document.createElement("canvas");
  c.setAttribute("aria-hidden", "true");
  c.width = Math.ceil(r.width * dpr); c.height = Math.ceil(r.height * dpr);
  Object.assign(c.style, { position: "fixed", left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px`, pointerEvents: "none", zIndex: "90" });
  document.body.append(c);
  const ctx = c.getContext("2d");
  ctx.scale(dpr, dpr);
  ctx.translate(-r.left, -r.top);           // draw in page (viewport) coordinates
  return { c, ctx };
}

/** Points along an SVG's strokes, in screen coordinates, with their colour and opacity. */
function strokePoints(svg, step = 3) {
  const out = [];
  for (const el of svg.querySelectorAll("polyline, line, circle, path")) {
    const cs = getComputedStyle(el);
    const colour = cs.stroke && cs.stroke !== "none" ? cs.stroke : cs.fill;
    if (!colour || colour === "none" || !el.getTotalLength) continue;
    const m = el.getScreenCTM();
    if (!m) continue;
    let alpha = 1;
    for (let n = el; n && n !== svg; n = n.parentNode) alpha *= Number(getComputedStyle(n).opacity) || 1;
    const len = el.getTotalLength(), w = parseFloat(cs.strokeWidth) || 2;
    for (let s = 0; s <= len; s += step) {
      const p = el.getPointAtLength(s);
      // Spread across the stroke's width, so a thick bone breaks into a band of points.
      for (let k = 0; k < Math.max(1, Math.round(w / 3)); k++) {
        const j = (Math.random() - 0.5) * w;
        out.push({ x: m.a * (p.x + j) + m.c * (p.y + j) + m.e, y: m.b * (p.x + j) + m.d * (p.y + j) + m.f, colour, alpha });
      }
    }
  }
  return out;
}

/** Dust for an element that isn't a drawing: a sparse grid in its own colours. */
function dustPoints(el, r) {
  const cs = getComputedStyle(el);
  const colours = [cs.color, cs.borderTopColor, getComputedStyle(document.documentElement).getPropertyValue("--text-dim").trim() || cs.color];
  const out = [];
  for (let y = r.top + 2; y < r.bottom - 2; y += 4) {
    for (let x = r.left + 2; x < r.right - 2; x += 4) {
      if (Math.random() < 0.55) continue;
      out.push({ x: x + Math.random() * 3, y: y + Math.random() * 3, colour: colours[(Math.random() * colours.length) | 0], alpha: 0.35 + Math.random() * 0.5 });
    }
  }
  return out;
}

/**
 * Delete for good: the element is cut away from left to right while it
 * breaks into points behind the cut. Resolves when the cut has crossed (the
 * element is fully hidden; the points finish drifting by themselves), so the
 * caller can remove or redraw it. `restore(el)` clears the cut afterwards.
 */
export function disintegrate(el, { duration = 1000 } = {}) {
  if (!ok() || !el) return Promise.resolve();
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return Promise.resolve();
  const svg = el.tagName.toLowerCase() === "svg" ? el : null;
  const pts = (svg ? strokePoints(svg) : dustPoints(el, r)).slice(0, 4000);
  const pad = 120;
  const box = { left: r.left - pad * 0.3, top: r.top - pad, width: r.width + pad * 1.3, height: r.height + pad * 1.4 };
  box.right = box.left + box.width; box.bottom = box.top + box.height;
  const { c, ctx } = overlay(box);
  const sweep = duration * 0.55;
  for (const p of pts) {
    p.at = ((p.x - r.left) / r.width) * sweep;               // released as the cut passes it
    p.vx = 30 + Math.random() * 70; p.vy = -(20 + Math.random() * 60);
    p.life = 420 + Math.random() * 420; p.size = svg ? 1.4 + Math.random() * 1.6 : 1 + Math.random() * 1.2;
    p.wob = Math.random() * Math.PI * 2;
  }
  const cut = el.animate([{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 0 100%)" }], { duration: sweep, easing: "linear", fill: "forwards" });
  const t0 = performance.now();
  const frame = (now) => {
    const t = now - t0;
    ctx.clearRect(box.left, box.top, box.width, box.height);
    let alive = false;
    for (const p of pts) {
      const a = t - p.at;
      if (a < 0) { alive = true; continue; }
      const k = a / p.life;
      if (k >= 1) continue;
      alive = true;
      const s = a / 1000;
      const x = p.x + p.vx * s + Math.sin(p.wob + s * 7) * 6 * s, y = p.y + p.vy * s - 40 * s * s;
      ctx.globalAlpha = p.alpha * (1 - ease.inQuad(k));
      ctx.fillStyle = p.colour;
      ctx.fillRect(x, y, p.size, p.size);
    }
    // The cut itself: a thin lime line riding the edge while it crosses.
    if (t < sweep) {
      const x = r.left + (t / sweep) * r.width;
      ctx.globalAlpha = 0.85; ctx.fillStyle = "#c6ef4e";
      ctx.fillRect(x - 0.75, r.top, 1.5, r.height);
    }
    if (alive && t < duration * 2) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
  return cut.finished.then(() => undefined, () => undefined);
}

/** Undo a disintegrate's cut on an element that's staying (redrawn with new content): it fades back in. */
export function restore(el) {
  if (!el) return;
  el.getAnimations().forEach((a) => a.cancel());
  if (ok()) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: CURVE.outCubic });
}

/**
 * A picture of an SVG as it stands (its own colours read from the page),
 * on its panel's background: for genie. Resolves to a canvas, or null.
 */
export async function snapshot(svg, bg) {
  if (!ok() || !svg) return null;
  const r = svg.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const copy = svg.cloneNode(true);
  const src = [svg, ...svg.querySelectorAll("*")], dst = [copy, ...copy.querySelectorAll("*")];
  src.forEach((n, i) => {
    const cs = getComputedStyle(n);
    for (const k of ["stroke", "fill", "stroke-width", "opacity", "stroke-dasharray", "stroke-linecap", "font-family", "font-size", "font-weight"]) dst[i].style.setProperty(k, cs.getPropertyValue(k));
  });
  copy.setAttribute("width", r.width); copy.setAttribute("height", r.height);
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const dpr = Math.min(2, devicePixelRatio || 1);
    const c = document.createElement("canvas");
    c.width = Math.ceil(r.width * dpr); c.height = Math.ceil(r.height * dpr);
    const ctx = c.getContext("2d");
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, c.width, c.height); }
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return { canvas: c, rect: { x: r.left, y: r.top, w: r.width, h: r.height } };
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

/**
 * Keep: a snapshot (from snapshot()) pours into the target element, the
 * slices nearest it first: they narrow toward its width and slide in,
 * accelerating, the rest following through the funnel. The target is
 * hidden until it lands, then settles in.
 */
export function genie(shot, target, { duration = 820, source = null } = {}) {
  if (!ok() || !shot || !target) return Promise.resolve();
  const t = target.getBoundingClientRect();
  const src = shot.rect, tgt = { x: t.left, y: t.top, w: t.width, h: t.height };
  const horizontal = Math.abs(tgt.x + tgt.w / 2 - (src.x + src.w / 2)) > Math.abs(tgt.y + tgt.h / 2 - (src.y + src.h / 2));
  const toward = horizontal ? Math.sign(tgt.x - src.x) || 1 : Math.sign(tgt.y - src.y) || 1;
  const left = Math.min(src.x, tgt.x) - 4, top = Math.min(src.y, tgt.y) - 4;
  const box = { left, top, width: Math.max(src.x + src.w, tgt.x + tgt.w) - left + 8, height: Math.max(src.y + src.h, tgt.y + tgt.h) - top + 8 };
  const { c, ctx } = overlay(box);
  const img = shot.canvas, N = 64;
  target.style.opacity = "0";
  // The thing being kept leaves its place while it pours (it comes back after: it's still on screen).
  if (source) source.style.opacity = "0";
  const t0 = performance.now();
  return new Promise((done) => {
    const frame = (now) => {
      const T = clamp((now - t0) / duration);
      const E = ease.inOutSine(T);
      ctx.clearRect(box.left, box.top, box.width, box.height);
      // The funnel: along the way from the source's far edge to the target's
      // near edge, how far (0 to 1, smoothed) a point is; it forms over the
      // first 40% of the time.
      const form = ease.outCubic(clamp(E / 0.4));
      const start = horizontal ? (toward > 0 ? src.x : src.x + src.w) : (toward > 0 ? src.y : src.y + src.h);
      const end = horizontal ? (toward > 0 ? tgt.x : tgt.x + tgt.w) : (toward > 0 ? tgt.y : tgt.y + tgt.h);
      const funnel = (m) => { const f = clamp((m - start) / (end - start)); return f * f * (3 - 2 * f) * form; };
      for (let i = 0; i < N; i++) {
        const v = i / N;
        const lead = toward > 0 ? v + 0.5 / N : 1 - v - 0.5 / N;      // the slices nearest the target go first
        const travel = ease.inCubic(clamp(((E - 0.18) / 0.82) * 1.6 - (1 - lead) * 0.6));
        if (horizontal) {
          const x = lerp(src.x + v * src.w, tgt.x + v * tgt.w, travel), w = lerp(src.w, tgt.w, travel) / N;
          const k = funnel(x + w / 2);
          const y0 = lerp(src.y, tgt.y, k), y1 = lerp(src.y + src.h, tgt.y + tgt.h, k);
          ctx.drawImage(img, v * img.width, 0, img.width / N, img.height, x, y0, w + 0.7, y1 - y0);
        } else {
          const y = lerp(src.y + v * src.h, tgt.y + v * tgt.h, travel), h = lerp(src.h, tgt.h, travel) / N;
          const k = funnel(y + h / 2);
          const x0 = lerp(src.x, tgt.x, k), x1 = lerp(src.x + src.w, tgt.x + tgt.w, k);
          ctx.drawImage(img, 0, v * img.height, img.width, img.height / N, x0, y, x1 - x0, h + 0.7);
        }
      }
      if (T < 1) { requestAnimationFrame(frame); return; }
      c.remove();
      target.style.opacity = "";
      if (source) { source.style.opacity = ""; source.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: CURVE.outCubic }); }
      target.animate([{ transform: "scale(1.12)", filter: "brightness(1.6)" }, { transform: "none", filter: "none" }], { duration: 420, easing: CURVE.outBackSoft });
      done();
    };
    requestAnimationFrame(frame);
  });
}
