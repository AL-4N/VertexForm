/** components.js — small shared UI helpers. */

import { CURVE } from "./ease.js";
import { askPopup, growFrom } from "./popup.js";
import { gradeVar } from "../geometry.js";
import { slide, tween, EASE } from "./motion.js";
import { holdLeaving, releaseLeaving, enterScreen } from "./screen-fx.js";

export const $  = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/**
 * Switch the visible screen. The new screen slides in with a horizontal
 * motion blur: from the right going forward, from the left going back
 * (js/ui/motion.js). `focus` = a selector to focus once it's showing (else
 * its heading), for keyboard and screen-reader users.
 */
// The control that was pressed last, measured as it was pressed, so the next
// screen can grow out of it (showScreen). Older than 700 ms: not the cause.
let pressed = null;
document.addEventListener("click", (e) => {
  const t = e.target instanceof Element && e.target.closest("button, a, [role=button], .ex-card, .mode-card, .path-card, .tree-node");
  if (t) pressed = { rect: t.getBoundingClientRect(), at: performance.now() };
}, true);

export function showScreen(id, { focus = null, dir = "forward", grow = true } = {}) {
  const next = document.getElementById(`screen-${id}`);
  const current = $(".screen.active");
  releaseLeaving();
  // The old screen is held where it was and sinks back under the new one
  // (screen-fx.js), so there's never an empty frame between them.
  if (next && current && current !== next && grow) holdLeaving(current, { dir });
  $$(".screen").forEach((s) => s.classList.toggle("active", s === next));
  window.scrollTo(0, 0);
  const target = (focus && $(focus)) || next?.querySelector("h1, h2");
  if (target) {
    if (!target.matches("button, a, input, select, textarea, [tabindex]")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  }
  if (next && current && current !== next && grow) {
    // Forward: the screen opens out of the button or card you pressed (or
    // out of the middle when nothing was pressed, like results after a set).
    // Back: it slides in from the left with a motion blur. Then its header
    // assembles and its own pieces come in (screen-fx.js).
    const recent = pressed && performance.now() - pressed.at < 700 ? pressed.rect : null;
    next.classList.add("entering");
    setTimeout(() => next.classList.remove("entering"), 700);
    enterScreen(next, { dir, from: dir === "back" ? null : recent });
    pressed = null;
  }
}

/** Transient notification at the top of the window. */
export function toast(message, ms = 2800, { icon = "" } = {}) {
  const host = $("#toasts");
  if (!host) return null;
  const el = document.createElement("div");
  el.className = icon ? "toast has-icon" : "toast";
  el.innerHTML = icon;
  el.append(message);
  host.appendChild(el);
  // Pops open from a dot in the middle, drops into place, and closes back
  // into a dot when it's done.
  const shut = "inset(0 calc(50% - 6px) round 99px)", open = "inset(0 0 round 99px)";
  if (el.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    el.animate([{ clipPath: shut, transform: "translateY(-14px) scale(.9)" }, { clipPath: open, transform: "none" }],
      { duration: 460, easing: CURVE.outBackSoft });
  }
  setTimeout(() => {
    if (!el.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) { el.remove(); return; }
    el.animate([{ clipPath: open, opacity: 1 }, { clipPath: shut, opacity: 0 }], { duration: 300, easing: CURVE.inCubic, fill: "forwards" })
      .finished.then(() => el.remove());
  }, ms);
  return el;
}

/** Build the markup for a labelled progress bar. */
export function barHTML({ label, value }, cls = "bar-row") {
  const v = Math.round(value);
  return `
    <div class="${cls}">
      <div class="bar-label"><span>${label}</span><span>${v}</span></div>
      <div class="bar-track">
        <div class="bar-fill" style="width:${v}%;background:${gradeVar(v)}"></div>
      </div>
    </div>`;
}

/**
 * Show a set of bars. Rebuilds the markup only when the set of labels
 * changes; otherwise just updates numbers and widths in place, which keeps
 * the live screen cheap at 30 fps (no layout-thrashing innerHTML per frame).
 */
export function renderBars(host, bars, cls = "bar-row") {
  if (!host) return;
  const key = cls + "|" + bars.map((b) => b.label).join("|");
  if (host.dataset.bars !== key) {
    host.innerHTML = bars.map((b) => barHTML(b, cls)).join("");
    host.dataset.bars = key;
    // Results: new bars grow in one after another, their numbers counting up
    // with them. (Not the live HUD's bars: those update every rep.)
    if (cls === "res-bar" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      [...host.children].forEach((row, i) => {
        const v = Math.round(bars[i].value), fill = row.querySelector(".bar-fill"), num = row.querySelector(".bar-label span:last-child");
        const delay = 250 + i * 110;
        if (fill) fill.style.transformOrigin = "left center";            // grows by scale: no layout per frame
        fill?.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 900, delay, easing: CURVE.outCubic, fill: "backwards" });
        if (num) {
          num.textContent = "0";
          setTimeout(() => tween(0, v, (x) => { num.textContent = Math.round(x); }, { duration: 900 }), delay);
        }
      });
    }
    return;
  }
  const rows = host.children;
  bars.forEach((b, i) => {
    const v = Math.round(b.value);
    const row = rows[i];
    if (!row || row.dataset.v === String(v)) return;
    row.dataset.v = v;
    row.querySelector(".bar-label span:last-child").textContent = v;
    const fill = row.querySelector(".bar-fill");
    fill.style.width = `${v}%`;
    fill.style.background = gradeVar(v);
  });
}

/**
 * Ask before doing something that can't be undone. A popup grows out of the
 * button that asked (ui/popup.js); resolves true only for the confirm button.
 * opts: { yes, danger } — button text, and red for destructive actions.
 */
export function confirmAction(message, opts = {}) {
  return askPopup(message, { yes: "Yes", ...opts });
}

/** Draw a small rep-by-rep bar chart onto a canvas. */
/**
 * p (0..1) draws the chart part-way, for the results screen's reveal: the
 * target line runs across first, then each bar grows in turn (a little past
 * its height, then settles) with its number popping on top; at the end the
 * best rep gets a bracket and "BEST". Drawn at the screen's pixel density.
 */
export function drawRepChart(canvas, scores, target, p = 1) {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  canvas.dataset.w ??= canvas.width; canvas.dataset.h ??= canvas.height;
  const w = Number(canvas.dataset.w), h = Number(canvas.dataset.h);
  const dpr = Math.min(3, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const style = getComputedStyle(document.documentElement);
  const dim = style.getPropertyValue("--text-dim").trim() || "#98a0a6";

  ctx.clearRect(0, 0, w, h);
  if (!scores.length) {
    ctx.fillStyle = dim; ctx.font = "13px sans-serif";
    ctx.fillText("No reps recorded", 12, h / 2);
    return;
  }

  const pad = 24, padR = 70;                 // room on the right for the target label
  const padT = 36;                            // headroom for numbers and the BEST bracket
  const chartH = h - padT - 12;
  const slot = (w - pad - padR) / scores.length;
  const barW = Math.min(46, slot - 8);
  const lineP = Math.min(1, p / 0.2);                       // 0–20%: the target line
  const barsP = Math.max(0, (p - 0.15) / 0.75);             // 15–90%: the bars, one after another
  const endP = Math.max(0, (p - 0.9) / 0.1);                // 90–100%: the best rep's bracket
  const back = (t) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);   // overshoot, then settle

  // Target line
  const ty = padT + chartH * (1 - target / 100);
  ctx.strokeStyle = "rgba(255,255,255,.22)";
  ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(pad, ty); ctx.lineTo(pad + (w - padR + 8 - pad) * lineP, ty); ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = dim; ctx.font = "11px sans-serif";
  ctx.textAlign = "left";
  ctx.globalAlpha = lineP;
  ctx.fillText(`target ${target}`, w - padR + 14, ty + 4);
  ctx.globalAlpha = 1;

  const best = Math.max(...scores), bestAt = scores.indexOf(best);
  const each = 1 / scores.length;
  scores.forEach((s, i) => {
    // Each bar's own share of the reveal, overlapping its neighbours a little.
    const t = Math.min(1, Math.max(0, (barsP - i * each * 0.8) / (each * 1.8)));
    if (t <= 0) return;
    const x = pad + i * slot + (slot - barW) / 2;
    const full = Math.max(3, chartH * (s / 100));
    const bh = Math.max(3, Math.min(chartH + 6, full * back(t)));
    const y = padT + chartH - bh;
    ctx.fillStyle = gradeVar(s);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, barW, bh, 4); else ctx.rect(x, y, barW, bh);
    ctx.fill();
    const nt = Math.max(0, (t - 0.55) / 0.45);               // the number pops once the bar is nearly up
    if (nt > 0) {
      ctx.save();
      ctx.globalAlpha = nt;
      ctx.translate(x + barW / 2, padT + chartH - full - 5 - (1 - nt) * 8);
      ctx.scale(0.6 + 0.4 * back(nt), 0.6 + 0.4 * back(nt));
      ctx.fillStyle = "#fff"; ctx.font = "bold 11px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(String(s), 0, 0);
      ctx.restore();
    }
  });

  // The best rep: a bracket over its bar and a small mono "BEST".
  if (endP > 0 && scores.length > 1) {
    const x = pad + bestAt * slot + (slot - barW) / 2, top = padT + chartH - Math.max(3, chartH * (best / 100)) - 22;
    ctx.save();
    ctx.globalAlpha = endP;
    ctx.strokeStyle = gradeVar(best); ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, top + 5); ctx.lineTo(x, top); ctx.lineTo(x + barW, top); ctx.lineTo(x + barW, top + 5); ctx.stroke();
    ctx.fillStyle = gradeVar(best); ctx.font = "600 9px ui-monospace, Menlo, monospace"; ctx.textAlign = "center";
    ctx.fillText("BEST", x + barW / 2, top - 4 + (1 - endP) * 6);
    ctx.restore();
  }
}
