/**
 * motion-nav.js — in-page links (header nav, "See how it works") glide to
 * their section with a vertical motion blur that follows the scroll speed.
 *
 * The blur is the #motion-blur SVG filter in index.html, applied only while
 * a glide runs, and only to the sections actually on screen (filtering the
 * whole page would make the browser blur thousands of off-screen pixels
 * every frame). The sticky header stays sharp. Reduced-motion users get the
 * browser's normal jump.
 *
 * Scrolling by hand (wheel, trackpad, touch, keys) blurs too, but only past
 * a speed threshold, so normal reading stays sharp and fast flicks streak.
 */

import { smooth } from "./smooth.js";
import { onScroll } from "./scroll-progress.js";

const DURATION = 750;     // ms for a full glide
const BLUR_PER_SPEED = 4.5; // px of blur per (px/ms) of scroll speed
const MAX_BLUR = 14;      // px, vertical blur cap
// Hand scrolling: no blur below SCROLL_FLOOR px/ms (reading speed), then
// SCROLL_GAIN px of blur per px/ms above it, up to SCROLL_MAX.
const SCROLL_FLOOR = 1.2;
const SCROLL_GAIN = 2.6;
const SCROLL_MAX = 9;

// Ease in and out (cubic), so the blur builds, peaks mid-flight, and clears.
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Arriving from another page with #section (the footer's links, the
 * library's "How it works"): the browser jumps before the story (which
 * waits for its 3D clips) and the skill paths have grown to their full
 * height, so it lands thousands of pixels short. Land again each time the
 * page's layout changes in the first few seconds (scroll-progress.js
 * measures it again), unless you've started scrolling yourself. Reloads
 * and back/forward keep the browser's own restored position.
 */
export function landOnHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  // An anchor inside a section (#progress, the old training section, is now
  // a column of the coaching scene) lands on its section, like the section's own.
  const target = id && document.getElementById(id)?.closest("main section");
  if (!target) return;
  const nav = performance.getEntriesByType?.("navigation")[0];
  if (nav && nav.type !== "navigate") return;
  let moved = false;
  for (const type of ["wheel", "touchstart", "keydown", "mousedown"]) {
    addEventListener(type, () => { moved = true; }, { once: true, passive: true });
  }
  const land = () => {
    if (moved) return;
    const lenis = smooth();
    // Both leave the page's scroll-padding-top (the header) above it.
    // Lenis caps scrolling at the page height it last measured: refresh it first.
    if (lenis) { lenis.resize(); lenis.scrollTo(target, { immediate: true, force: true }); }
    else target.scrollIntoView({ block: "start", behavior: "instant" });
  };
  const until = performance.now() + 6000;
  let version = -1;
  const stop = onScroll((s) => {
    if (moved || performance.now() > until) { stop(); return; }
    if (s.version !== version) { version = s.version; land(); }
  });
}

export function mountMotionNav() {
  const main = document.querySelector("main");
  const blur = document.querySelector("#motion-blur feGaussianBlur");
  if (!main || !blur) return;
  const sections = [...main.children];

  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  let frame = 0;
  const blurred = new Set();

  const setBlur = (px) => {
    blur.setAttribute("stdDeviation", `0 ${px.toFixed(1)}`);
    const on = px > 0.3;
    const h = innerHeight;
    for (const el of sections) {
      const r = on ? el.getBoundingClientRect() : null;
      const visible = on && r.bottom > -40 && r.top < h + 40;
      if (visible && !blurred.has(el)) { el.style.filter = "url(#motion-blur)"; blurred.add(el); }
      else if (!visible && blurred.has(el)) { el.style.filter = ""; blurred.delete(el); }
    }
  };

  const stop = () => {
    if (!frame) return;
    cancelAnimationFrame(frame);
    frame = 0;
    setBlur(0);
    announce(null);
  };

  /** Tell the nav highlight (nav-spy.js) where we're heading, or that we've arrived. */
  const announce = (hash) => {
    if (hash) document.documentElement.dataset.gliding = hash;
    else delete document.documentElement.dataset.gliding;
    document.dispatchEvent(new Event("vf:glide"));
  };

  function glide(target) {
    stop();
    announce(`#${target.id}`);
    // Smooth scrolling on (smooth.js): Lenis does the glide, and the hand-
    // scrolling blur below follows its speed.
    const lenis = smooth();
    if (lenis) {
      // Lenis already leaves the page's scroll-padding-top above the target.
      lenis.scrollTo(target, { duration: DURATION / 1000 * 1.4, easing: ease, onComplete: () => {
        announce(null);
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      } });
      return;
    }
    const pad = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
    const maxY = document.documentElement.scrollHeight - innerHeight;
    const from = scrollY;
    const to = Math.min(maxY, Math.max(0, target.getBoundingClientRect().top + from - pad));
    if (Math.abs(to - from) < 2) return;

    const start = performance.now();
    let lastY = from, lastT = start;

    const step = (now) => {
      const t = Math.min(1, (now - start) / DURATION);
      const y = from + (to - from) * ease(t);
      // "instant" overrides the stylesheet's scroll-behavior: smooth.
      scrollTo({ top: y, behavior: "instant" });

      const speed = Math.abs(y - lastY) / Math.max(1, now - lastT); // px/ms
      setBlur(Math.min(MAX_BLUR, speed * BLUR_PER_SPEED));
      lastY = y; lastT = now;

      if (t < 1) frame = requestAnimationFrame(step);
      else {
        frame = 0;
        setBlur(0);
        announce(null);
        // Match a normal anchor jump: keyboard focus continues from the section.
        if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
        target.focus({ preventScroll: true });
      }
    };
    frame = requestAnimationFrame(step);
  }

  document.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = e.target.closest('a[href^="#"]');
    if (!link || reduce.matches) return;
    const target = document.getElementById(decodeURIComponent(link.hash.slice(1)))?.closest("main section");
    if (!target) return; // e.g. the skip link stays native
    e.preventDefault();
    history.pushState(null, "", link.hash);
    glide(target);
  });

  // The user takes over mid-glide: hand scrolling back and drop the blur.
  for (const type of ["wheel", "touchstart", "keydown", "mousedown"]) {
    addEventListener(type, stop, { passive: true });
  }

  /* ── Hand scrolling ─────────────────────────────────── */
  let lastY = scrollY, lastT = performance.now(), target = 0, shown = 0, loop = 0;

  // Ease the blur toward the scroll speed; it fades out once scrolling stops.
  const settle = () => {
    loop = 0;
    if (frame) return;                         // a glide owns the blur
    if (performance.now() - lastT > 60) target = 0;
    shown += (target - shown) * 0.35;
    if (shown < 0.3 && target === 0) { shown = 0; setBlur(0); return; }
    setBlur(shown);
    loop = requestAnimationFrame(settle);
  };

  addEventListener("scroll", () => {
    // Smooth scrolling (Lenis) already makes fast scrolls glide, and blurring
    // whole sections every frame on top of it made scrolling stutter. Return
    // before reading scrollY: in a scroll event that read forces a full style
    // and layout pass (scroll-progress.js has the measurement).
    if (smooth()) return;
    const now = performance.now();
    const dt = Math.max(1, now - lastT);
    const speed = Math.abs(scrollY - lastY) / dt;     // px/ms
    lastY = scrollY; lastT = now;
    if (frame || reduce.matches) return;
    target = Math.min(SCROLL_MAX, Math.max(0, speed - SCROLL_FLOOR) * SCROLL_GAIN);
    if (!loop && (target > 0 || shown > 0)) loop = requestAnimationFrame(settle);
  }, { passive: true });
}
