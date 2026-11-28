/**
 * screen-fx.js — how a trainer screen leaves and arrives (showScreen in
 * components.js). Transforms, opacity and clip-path only, on the named
 * curves (ease.js).
 *
 *   leaving  the old screen is held where it was and sinks back while the
 *            new one opens over it, so there's never an empty frame.
 *   opening  forward: the new screen opens out of the button or card you
 *            pressed (out of the middle when nothing was), on a solid
 *            backdrop; back: it slides in from the left with a motion blur.
 *   header   the back button slides in with a motion blur, the title's
 *            letters rise from their mask, the header's buttons pop in, and
 *            the grade-scale rule draws from left to right.
 *   pieces   each screen's own parts, in order (PIECES): the skill-path
 *            cards deal in and grow their little trees, workout steps slide
 *            in one after another, settings cards rise and their rows
 *            cascade; History keeps its flip board (flair.js), the tree its
 *            3D growth.
 */

import { CURVE } from "./ease.js";
import { reducedMotion, slide } from "./motion.js";

const NS = "http://www.w3.org/2000/svg";
let leaving = null;

/** Hold the old screen in place and let it sink back under the new one. */
export function holdLeaving(current, { dir = "forward" } = {}) {
  releaseLeaving();
  if (!current || reducedMotion() || current.classList.contains("live")) return;
  const r = current.getBoundingClientRect();
  current.classList.add("leaving");
  Object.assign(current.style, { top: `${r.top}px`, left: `${r.left}px`, width: `${r.width}px` });
  const anim = current.animate(
    [{ transform: "none", opacity: 1 }, { transform: dir === "back" ? "translateX(56px) scale(.97)" : "translateY(-14px) scale(.95)", opacity: 0 }],
    { duration: 420, easing: dir === "back" ? CURVE.outCubic : CURVE.inOutCubic, fill: "forwards" });
  leaving = { el: current, anim };
  anim.finished.then(releaseLeaving, () => {});
}

/** Put a leaving screen back where it belongs (done, or the user moved on). */
export function releaseLeaving() {
  if (!leaving) return;
  const { el, anim } = leaving;
  leaving = null;
  anim.cancel();
  el.classList.remove("leaving");
  el.style.top = el.style.left = el.style.width = "";
}

/** The new screen arrives: it opens, its header assembles, its pieces come in. */
export function enterScreen(next, { dir = "forward", from = null, open: opens = true } = {}) {
  if (reducedMotion() || !next?.animate) return;
  if (!opens) { /* opened by something else (the tree zoom) */ }
  else if (dir === "back") slide(next, { from: [-64, 0], to: [0, 0], opacity: [0, 1], duration: 420, strength: 1.1 });
  else open(next, from);
  header(next, dir);
  const id = next.id.replace("screen-", "");
  (PIECES[id] ?? PIECES.default)(next, dir);
}

function open(el, rect) {
  const d = el.getBoundingClientRect();
  const midY = Math.min(d.height / 2, innerHeight / 2 - d.top);
  const from = rect?.width
    ? `inset(${Math.max(0, rect.top - d.top)}px ${Math.max(0, d.right - rect.right)}px ${Math.max(0, d.bottom - rect.bottom)}px ${Math.max(0, rect.left - d.left)}px round 14px)`
    : `circle(0px at 50% ${midY}px)`;
  const to = rect?.width ? "inset(0px 0px 0px 0px round 0px)" : `circle(${Math.hypot(d.width, d.height)}px at 50% ${midY}px)`;
  // A solid backdrop while it opens (the old screen is still under it),
  // tinted like the button it came from at first.
  el.animate([{ clipPath: from, backgroundColor: "#18223f" }, { backgroundColor: "#090d1c", offset: 0.45 }, { clipPath: to, backgroundColor: "#090d1c" }],
    { duration: 600, easing: CURVE.outQuart });
}

function header(screen, dir) {
  const head = screen.querySelector(":scope > .app-header");
  if (!head) return;
  const back = head.querySelector(":scope > .btn.ghost");
  if (back) slide(back, { from: [dir === "back" ? 24 : -32, 0], to: [0, 0], opacity: [0, 1], duration: 460, strength: 0.8 });
  const title = head.querySelector("h1:not(.brand h1)");
  if (title) riseLetters(title, 120);
  head.querySelectorAll(".sub").forEach((s) => s.animate([{ opacity: 0, transform: "translateY(8px)" }, { opacity: 1, transform: "none" }],
    { duration: 520, delay: 260, easing: CURVE.outCubic, fill: "backwards" }));
  head.querySelectorAll(".header-actions > *").forEach((b, k) => b.animate([{ opacity: 0, transform: "scale(.85)" }, { opacity: 1, transform: "none" }],
    { duration: 460, delay: 220 + k * 60, easing: CURVE.outBackSoft, fill: "backwards" }));
  head.animate([{ transform: "scaleX(0)" }, { transform: "scaleX(1)" }], { duration: 900, delay: 80, easing: CURVE.inOutCubic, pseudoElement: "::after", fill: "backwards" });
}

/** A heading's letters rise one after another from their word's mask. */
export function riseLetters(h, delay = 0) {
  const text = h.textContent;
  if (!text.trim()) return;
  if (h.dataset.split !== text) {
    h.setAttribute("aria-label", text);
    let i = 0;
    h.innerHTML = text.split(" ").map((w) => `<span class="hw" aria-hidden="true">${[...w].map((c) => `<span class="hc" style="--i:${i++}">${c}</span>`).join("")}</span>`).join(" ");
    h.dataset.split = h.textContent;
  }
  const chars = h.querySelectorAll(".hc"), each = Math.min(28, 520 / Math.max(1, chars.length));
  chars.forEach((c, k) => c.animate([{ transform: "translateY(110%) rotate(6deg)" }, { transform: "none" }],
    { duration: 760, delay: delay + k * each, easing: CURVE.outExpo, fill: "backwards" }));
}

const rise = (els, { delay = 120, each = 70, y = 24, duration = 560, easing = CURVE.outQuart } = {}) =>
  [...els].forEach((el, k) => el.animate([{ opacity: 0, transform: `translateY(${y}px)` }, { opacity: 1, transform: "none" }],
    { duration, delay: delay + k * each, easing, fill: "backwards" }));

const PIECES = {
  // The path cards deal in like plates laid on the board, and each grows its tree.
  skills(s) {
    s.querySelectorAll(".skills-intro").forEach((p) => rise([p], { delay: 160, y: 10 }));
    s.querySelectorAll(".path-card").forEach((card, k) => {
      card.animate([{ opacity: 0, transform: "perspective(900px) translateY(48px) rotateX(-16deg) scale(.96)" }, { opacity: 1, transform: "none" }],
        { duration: 720, delay: 180 + k * 75, easing: CURVE.outQuart, fill: "backwards" });
      growMiniTree(card.querySelector(".mini-tree"), 380 + k * 75);
    });
  },
  // The steps slide in one after another, like cards being laid in a row.
  workouts(s) {
    rise(s.querySelectorAll(".workouts-wrap > .card"), { delay: 140, each: 110 });
    s.querySelectorAll(".step-list > li").forEach((li, k) =>
      setTimeout(() => slide(li, { from: [-40, 0], to: [0, 0], opacity: [0, 1], duration: 420, strength: 0.7 }), 320 + k * 70));
    rise(s.querySelectorAll(".routine-list > *"), { delay: 240, each: 70, y: 14 });
  },
  // Each settings card rises; its rows cascade in after it.
  settings(s) {
    s.querySelectorAll(".settings-wrap > .card").forEach((card, k) => {
      rise([card], { delay: 140 + k * 110 });
      card.querySelectorAll(".opt-row, .label").forEach((row, j) => row.animate([{ opacity: 0, transform: "translateX(-14px)" }, { opacity: 1, transform: "none" }],
        { duration: 440, delay: 260 + k * 110 + j * 32, easing: CURVE.outCubic, fill: "backwards" }));
    });
  },
  stats() { /* the flip board (flair.js) brings in History's cards */ },
  skilltree(s) {
    s.querySelectorAll(".tree-detail").forEach((d) => d.animate([{ opacity: 0, transform: "translateX(36px)" }, { opacity: 1, transform: "none" }],
      { duration: 620, delay: 240, easing: CURVE.outQuart, fill: "backwards" }));
  },
  default(s) { rise([...s.children].filter((c) => !c.classList.contains("app-header")).slice(0, 8), { delay: 140, each: 50, y: 20, duration: 460 }); },
};

/** A path card's little tree grows: the wood draws up from the ground, then its flowers and buds pop open. */
export function growMiniTree(svg, delay = 0) {
  if (!svg || reducedMotion()) return;
  const H = svg.viewBox.baseVal?.height || 200;
  svg.querySelectorAll(".mt-wood").forEach((w) => {
    let y = H;
    try { const bb = w.getBBox(); y = bb.y + bb.height; } catch { /* not laid out */ }
    const dashed = w.classList.contains("planned");
    if (!dashed) w.setAttribute("pathLength", "1");
    w.animate(dashed ? [{ opacity: 0 }, { opacity: 1 }] : [{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }],
      { duration: 480, delay: delay + (1 - y / H) * 420, easing: CURVE.outQuart, fill: "backwards" });
  });
  svg.querySelectorAll(":scope > g").forEach((top) => {
    // Wrapped once, so the pop scales round the mark without losing its place.
    let g = top, mark = top.firstElementChild;
    if (!top.classList.contains("mt-pop")) {
      mark = top;
      g = document.createElementNS(NS, "g");
      g.setAttribute("class", "mt-pop");
      top.before(g); g.append(top);
    }
    const y = Number(/translate\(([\d.]+) ([\d.]+)\)/.exec(mark.getAttribute("transform") ?? "")?.[2] ?? H);
    g.animate([{ transform: "scale(0) rotate(-40deg)", opacity: 0 }, { transform: "scale(1.25) rotate(6deg)", opacity: 1, offset: 0.7 }, { transform: "none", opacity: 1 }],
      { duration: 460, delay: delay + 260 + (1 - y / H) * 480, easing: CURVE.outQuart, fill: "backwards" });
  });
}
