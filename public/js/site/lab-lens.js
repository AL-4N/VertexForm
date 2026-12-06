/**
 * lab-lens.js — the Form Lab's lens: point at the figure and a drop of
 * liquid follows the pointer, showing what the tracker sees under it
 * instead of the coach's drawing: each joint as the numbered landmark
 * MediaPipe reports (25 for the near knee, 26 for the far one…), its
 * position in the frame as the 0 to 1 numbers the engine reads, the bones
 * as dashed links. Every number is measured from the figure on screen.
 *
 * The drop is a few circles chasing the pointer at different speeds,
 * merged by a goo filter (blur, then a hard alpha threshold), so it
 * stretches when you move fast and pulls back round when you stop; a thin
 * lime edge traces it. It's a mask over its own SVG laid on the figure, so
 * the Form Lab's drawing is untouched. Fine pointers only, not with
 * reduced motion; decorative (aria-hidden: the figure's label and the
 * readouts beside it say the same).
 */

import { reducedMotion } from "../ui/motion.js";

const NS = "http://www.w3.org/2000/svg";
// The figure's joints as MediaPipe's pose landmarks: near side = left (odd), far = right (even).
const MARKS = [
  ["shN", 11, "shoulder"], ["elbN", 13, "elbow"], ["wriN", 15, "wrist"], ["hpN", 23, "hip"], ["kneeN", 25, "knee"], ["ankN", 27, "ankle"], ["toeN", 31, "foot"],
  ["shF", 12, "shoulder"], ["elbF", 14, "elbow"], ["wriF", 16, "wrist"], ["hpF", 24, "hip"], ["kneeF", 26, "knee"], ["ankF", 28, "ankle"], ["toeF", 32, "foot"],
];
const LINKS = [["head", "neck"], ["shN", "elbN"], ["elbN", "wriN"], ["shF", "elbF"], ["elbF", "wriF"], ["neck", "hip"], ["hpN", "kneeN"], ["kneeN", "ankN"], ["ankN", "toeN"],
  ["hpF", "kneeF"], ["kneeF", "ankF"], ["ankF", "toeF"]];
// The drop: a lead circle on the pointer and three that chase it, slower and smaller.
const BLOBS = [{ r: 96, k: 26 }, { r: 64, k: 13 }, { r: 44, k: 8 }, { r: 28, k: 5 }];
const f1 = (n) => n.toFixed(1);

export function mountLabLens(stage, svg) {
  if (!stage || !svg || reducedMotion() || !matchMedia("(hover: hover) and (pointer: fine)").matches) return null;
  const lens = document.createElementNS(NS, "svg");
  lens.setAttribute("class", "lab-lens");
  lens.setAttribute("aria-hidden", "true");
  lens.innerHTML = `
    <defs>
      <filter id="lens-goo" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
        <feGaussianBlur stdDeviation="9"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11"/>
      </filter>
      <filter id="lens-edge" x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
        <feGaussianBlur stdDeviation="9"/><feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 26 -11" result="g"/>
        <feMorphology in="g" operator="erode" radius="1.4" result="e"/>
        <feComposite in="g" in2="e" operator="out" result="ring"/>
        <feFlood flood-color="#c6ef4e" flood-opacity=".8"/><feComposite in2="ring" operator="in"/>
      </filter>
      <pattern id="lens-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#c6ef4e" stroke-opacity=".1"/></pattern>
      <mask id="lens-mask" maskUnits="userSpaceOnUse" x="-200" y="-200" width="1000" height="900"><g filter="url(#lens-goo)" class="lens-drops"></g></mask>
    </defs>
    <g mask="url(#lens-mask)">
      <rect class="lens-bg" x="-200" y="-200" width="1000" height="900" fill="#060a17" fill-opacity=".9"/>
      <rect x="-200" y="-200" width="1000" height="900" fill="url(#lens-grid)"/>
      <g class="lens-view"></g>
    </g>
    <g filter="url(#lens-edge)" class="lens-drops"></g>
    <text class="lens-tag" text-anchor="middle">TRACKER VIEW</text>`;
  svg.after(lens);
  const drops = [...lens.querySelectorAll(".lens-drops")];
  const circles = drops.map((g) => BLOBS.map(() => { const c = document.createElementNS(NS, "circle"); c.setAttribute("fill", "#fff"); c.setAttribute("r", "0"); g.append(c); return c; }));
  const viewG = lens.querySelector(".lens-view"), tag = lens.querySelector(".lens-tag");

  let view = { x: 0, y: 20, w: 600, h: 470 }, box = null, raf = 0, last = 0, inside = false, open = 0;
  const target = { x: 300, y: 250 };
  const at = BLOBS.map(() => ({ x: 300, y: 250 }));

  // The lens sits exactly over the figure's own box (measured on resize, not per frame).
  const place = () => {
    lens.style.left = `${svg.offsetLeft}px`; lens.style.top = `${svg.offsetTop}px`;
    lens.style.width = `${svg.offsetWidth}px`; lens.style.height = `${svg.offsetHeight}px`;
    box = null;
  };
  place();
  new ResizeObserver(place).observe(svg);

  /** Screen point → the figure's coordinates (viewBox, centred and fitted like the figure). */
  const toView = (e) => {
    box ??= svg.getBoundingClientRect();
    const k = Math.min(box.width / view.w, box.height / view.h);
    const ox = box.left + (box.width - view.w * k) / 2, oy = box.top + (box.height - view.h * k) / 2;
    return { x: view.x + (e.clientX - ox) / k, y: view.y + (e.clientY - oy) / k };
  };
  stage.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
    box = null;
    Object.assign(target, toView(e));
    if (open < 0.05) at.forEach((p) => Object.assign(p, target));   // a fresh drop starts where you came in
    inside = true; wake();
  });
  stage.addEventListener("pointermove", (e) => { if (inside) { Object.assign(target, toView(e)); wake(); } }, { passive: true });
  stage.addEventListener("pointerleave", () => { inside = false; wake(); });
  addEventListener("scroll", () => { box = null; }, { passive: true });

  const wake = () => { if (!raf) raf = requestAnimationFrame(frame); };
  function frame(now) {
    raf = 0;
    const dt = last ? Math.min(0.05, (now - last) / 1000) : 1 / 60;
    last = now;
    open += ((inside ? 1 : 0) - open) * (1 - Math.exp(-dt * (inside ? 9 : 6)));
    if (!inside && open < 0.01) open = 0;
    let moving = false;
    BLOBS.forEach((b, i) => {
      const p = at[i], k = 1 - Math.exp(-dt * b.k);
      p.x += (target.x - p.x) * k; p.y += (target.y - p.y) * k;
      if (Math.abs(target.x - p.x) + Math.abs(target.y - p.y) > 0.3) moving = true;
      for (const set of circles) {
        set[i].setAttribute("cx", f1(p.x)); set[i].setAttribute("cy", f1(p.y));
        set[i].setAttribute("r", f1(b.r * open));
      }
    });
    tag.setAttribute("x", f1(at[0].x)); tag.setAttribute("y", f1(at[0].y - BLOBS[0].r * open - 10));
    tag.style.opacity = open.toFixed(2);
    if (moving || (inside ? open < 0.995 : open > 0)) raf = requestAnimationFrame(frame);
    else last = 0;
  }

  return {
    /** Redraw the tracker's view of a pose (the Form Lab calls this on every render). */
    update(s, v) {
      view = v;
      box = null;
      lens.setAttribute("viewBox", `${v.x} ${v.y} ${v.w} ${v.h}`);
      const nx = (p) => ((p[0] - v.x) / v.w).toFixed(2).replace(/^0/, ""), ny = (p) => ((p[1] - v.y) / v.h).toFixed(2).replace(/^0/, "");
      let out = LINKS.filter(([a, b]) => s[a] && s[b]).map(([a, b]) =>
        `<line x1="${f1(s[a][0])}" y1="${f1(s[a][1])}" x2="${f1(s[b][0])}" y2="${f1(s[b][1])}" class="lens-link"/>`).join("");
      if (s.head) out += `<circle cx="${f1(s.head[0])}" cy="${f1(s.head[1])}" r="19" class="lens-face"/><text x="${f1(s.head[0] + 26)}" y="${f1(s.head[1] + 4)}" class="lens-n">0-10 face</text>`;
      const placed = [];
      for (const [key, n, name] of MARKS) {
        const p = s[key];
        if (!p) continue;
        const far = key.endsWith("F");
        // A far joint hidden behind its near twin (side-on, they coincide) is drawn but not labelled.
        const twin = far ? s[key.slice(0, -1) + "N"] : null;
        const hidden = twin && Math.hypot(p[0] - twin[0], p[1] - twin[1]) < 24;
        out += `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="4.5" class="lens-pt${far ? " far" : ""}"/>`;
        if (hidden || placed.some(([x, y]) => Math.abs(x - p[0]) < 70 && Math.abs(y - p[1]) < 22)) continue;
        placed.push(p);
        const right = p[0] < v.x + v.w * 0.7;
        const x = p[0] + (right ? 10 : -10), anchor = right ? "start" : "end";
        out += `<text x="${f1(x)}" y="${f1(p[1] - 3)}" text-anchor="${anchor}" class="lens-n${far ? " far" : ""}">${n} ${name}</text>`
          + `<text x="${f1(x)}" y="${f1(p[1] + 10)}" text-anchor="${anchor}" class="lens-xy">${nx(p)}, ${ny(p)}</text>`;
      }
      viewG.innerHTML = out;
    },
  };
}
