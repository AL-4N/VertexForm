/**
 * scroll-fx.js — what happens as you scroll the homepage (GSAP ScrollTrigger
 * and SplitText, vendor/gsap).
 *
 *   Headings   split into lines and letters; the letters rise out of their
 *              line's mask one after another, the first time the heading
 *              comes on screen (the hero's on load). Screen readers get the
 *              heading as one label.
 *   Leads      each section's opening paragraph starts dim and lights up
 *              word by word, at reading pace, as the section lands (with
 *              scenes.js the section is held still while it arrives, so a
 *              scroll-scrubbed light would finish before you could see it).
 *   Cards      each group (exercise cards, steps, modes, cues, panels…)
 *              rises in one after another as it enters.
 *   Hero       as you scroll away, the copy drifts up faster than the page
 *              and the 3D scene sinks and fades: depth, not a hard cut.
 *
 * Nothing is hidden unless GSAP loaded and motion is allowed; with reduced
 * motion the page is simply there.
 */

import { reducedMotion } from "../ui/motion.js";
import { gradeColor } from "../grade.js";
import { scenesOn } from "./scenes.js";
import { CURVE } from "../ui/ease.js";
import { seen, seenBatch } from "./seen.js";
import { onScroll, track } from "./scroll-progress.js";

export function mountScrollFx() {
  const { gsap, ScrollTrigger, SplitText } = window;
  if (!gsap || !ScrollTrigger || reducedMotion()) return;
  gsap.registerPlugin(ScrollTrigger, ...(SplitText ? [SplitText] : []));

  /* ── Headings ───────────────────────────────────────── */
  // Split only once the web fonts are in (lines measured in the fallback
  // font come out wrong); the hero headline waits hidden, at most a second.
  if (SplitText) {
    const heads = [document.querySelector(".hero h1"), ...document.querySelectorAll("main section .section-head h2, .cta-band h2")].filter(Boolean);
    document.documentElement.classList.add("split-wait");
    const fonts = Promise.race([document.fonts?.ready ?? Promise.resolve(), new Promise((r) => setTimeout(r, 1000))]);
    fonts.then(() => { document.documentElement.classList.remove("split-wait"); heads.forEach(split); leads.forEach(light); });
  }
  // With scenes, a heading or lead waits until its scene has landed.
  const scenes = scenesOn();
  const leads = SplitText ? gsap.utils.toArray("main section .section-head p, .cta-band .wrap > p") : [];
  // These reveals start by adding a class (CSS transitions, css/site.css),
  // not by GSAP tweens: a tween starting mid-scroll reads the element's
  // style first, and with the scene transitions writing styles in the same
  // frame every read forced the whole page to recompute (fast scrolling
  // started a dozen at once and stuttered). A class change only writes.
  // (Nothing here uses ScrollTrigger any more: its per-frame reads forced
  // the page to recompute styles while scrolling. seen.js watches with an
  // IntersectionObserver; scrubbed effects read scroll-progress.js.)
  const once = (el, start, fn) => {
    if (el.dataset.fxTrig) return;
    el.dataset.fxTrig = "1";
    seen(el, parseFloat(/top (\d+)%/.exec(start)?.[1] ?? 85) / 100, fn);
  };
  // Lit as you read: every word dim, then each one comes up to full in
  // turn, like a reading line moving through it.
  function light(p) {
    SplitText.create(p, {
      type: "words", wordsClass: "lit-w", autoSplit: true,
      onSplit: (self) => {
        p.style.setProperty("--each", `${Math.min(0.06, 2.2 / Math.max(1, self.words.length)).toFixed(3)}s`);
        self.words.forEach((w, i) => w.style.setProperty("--i", String(i)));
        p.classList.add("lit-ready");
        if (!scenes) once(p, "top 85%", () => p.classList.add("lit"));   // with scenes, the scene's data-scene lights it (css/site.css)
      },
    });
  }
  function split(h, k) {
    SplitText.create(h, {
      type: "lines,words,chars", mask: "lines", autoSplit: true, linesClass: "split-line", charsClass: "split-ch",
      onSplit: (self) => {
        // Letter by letter out of the line's mask: a clean rise (expo-out),
        // no blur, a slight tip back that settles as each letter lands.
        h.style.setProperty("--each", `${Math.min(0.024, 0.9 / Math.max(1, self.chars.length)).toFixed(4)}s`);
        self.chars.forEach((c, i) => c.style.setProperty("--i", String(i)));
        h.classList.add("rise-ready");
        // With scenes, the scene's data-scene brings the letters in and out (css/site.css).
        if (k !== 0) { if (!scenes) once(h, "top 88%", () => h.classList.add("risen")); return; }
        // The hero's headline waits, hidden, behind the calibration intro (boot.js).
        const go = () => setTimeout(() => h.classList.add("risen"), 150);
        if (document.documentElement.classList.contains("booting")) document.addEventListener("vf:booted", go, { once: true });
        else go();
      },
    });
  }

  /* ── Cards rise in, group by group ──────────────────── */
  const groups = [".ex-grid > .ex-card", ".steps > li", ".modes > .mode", ".cues > .cue", ".principles > li", ".cal-rows > li", ".two-col > .panel", ".also > div", ".lab", ".setup > li", ".faq > details"];
  groups.forEach((sel) => {
    const items = gsap.utils.toArray(sel);
    if (!items.length) return;
    seenBatch(items, 0.9, (batch) => batch.forEach((el, k) => el.animate([{ transform: "translateY(28px)", opacity: 0 }, { transform: "none", opacity: 1 }],
      { duration: 900, delay: k * 60, easing: CURVE.outExpo, fill: "backwards" })));
  });

  /* ── Setup plans draw themselves in ─────────────────── */
  // Each step's little plan is penned stroke by stroke as its card arrives:
  // floor, camera, the rays, then the person.
  gsap.utils.toArray(".setup-step svg").forEach((svg) => {
    const strokes = [...svg.querySelectorAll("path, line, circle, rect")];
    const text = [...svg.querySelectorAll("text")];          // not every plan has labels
    strokes.forEach((s) => { s.setAttribute("pathLength", "1"); s.style.strokeDasharray = "1 1"; s.style.strokeDashoffset = "1"; });
    text.forEach((t) => { t.style.opacity = "0"; });
    seen(svg, 0.85, () => {
      const runs = strokes.map((s, k) => s.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 900, delay: 250 + k * 90, easing: CURVE.inOutQuad, fill: "forwards" }));
      const words = text.map((t) => t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 400, delay: 250 + strokes.length * 90 + 600, easing: CURVE.outCubic, fill: "forwards" }));
      Promise.all([...runs, ...words].map((a) => a.finished)).then(() => {
        strokes.forEach((s) => { s.removeAttribute("pathLength"); s.style.strokeDasharray = ""; s.style.strokeDashoffset = ""; });
        text.forEach((t) => { t.style.opacity = ""; });
        [...runs, ...words].forEach((a) => a.cancel());
      }, () => {});
    });
  });

  /* ── Scroll-scrubbed effects, from the one scroll measure: writes only ── */
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const hero = document.querySelector(".hero");
  const heroParts = matchMedia("(min-width: 1000px)").matches && hero ? [
    [hero.querySelector(".hero-copy"), (p) => `translateY(${(-18 * p).toFixed(2)}%)`, (p) => 1 - 0.8 * p],
    [hero.querySelector(".hero-scene"), (p) => `translateY(${(12 * p).toFixed(2)}%) scale(${(1 - 0.06 * p).toFixed(4)})`, (p) => 1 - 0.65 * p],
    ...[...hero.querySelectorAll(".hero-side, .hero-read, .hero-depth, .hero-tag")].map((el) => [el, (p) => `translateY(${(-30 * p).toFixed(2)}%)`, (p) => 1 - p]),
  ].filter(([el]) => el) : [];
  const cue = document.querySelector(".hero-cue i");
  const stages = [...document.querySelectorAll(".lab-stage")];
  stages.forEach((el, i) => track(el, `lab-stage-${i}`));
  const story = document.querySelector(".story:not([hidden])"), pin = story?.querySelector(".story-pin");
  if (story) track(story, "story");
  const mark = document.querySelector(".foot-mark span");
  let closeFrame = null;                // the closing scene's sticky frame (scenes.js makes it after this runs)
  const last = new Map();
  const write = (el, key, v) => { if (last.get(el + key) === v && last.has(el + key)) return; last.set(el + key, v); el.style[key] = v; };
  onScroll((s) => {
    const h = s.sections.hero;
    if (h) {
      // The hero's depth on the way out: the copy drifts up faster than the page, the scene sinks and fades.
      const p = clamp01((s.y - h.top) / Math.max(1, h.height));
      for (const [el, tf, op] of heroParts) { write(el, "transform", p ? tf(p) : ""); write(el, "opacity", p ? op(p).toFixed(3) : ""); }
      // Its scroll cue empties as you leave.
      if (cue) write(cue, "transform", `scaleY(${(1 - clamp01((s.y - h.top) / Math.max(1, h.height * 0.4))).toFixed(3)})`);
    }
    // Stages open out of a narrow frame as you reach them (top at 95% → 45% of the screen).
    stages.forEach((el, i) => {
      const b = s.sections[`lab-stage-${i}`];
      if (!b) return;
      const p = clamp01((s.y + s.vh * 0.95 - b.top) / (s.vh * 0.5)), q = 1 - p;
      write(el, "clipPath", p >= 1 ? "" : `inset(${(14 * q).toFixed(2)}% ${(18 * q).toFixed(2)}% ${(14 * q).toFixed(2)}% ${(18 * q).toFixed(2)}% round ${(22 + 18 * q).toFixed(1)}px)`);
    });
    // The story hands over: its scene shrinks back and fades (its bottom at 100% → 55% of the screen).
    const sb = s.sections.story;
    if (sb && pin) {
      const p = clamp01((s.y + s.vh - (sb.top + sb.height)) / (s.vh * 0.45));
      write(pin, "transform", p ? `scale(${(1 - 0.07 * p).toFixed(4)})` : "");
      write(pin, "opacity", p ? (1 - 0.75 * p).toFixed(3) : "");
    }
    // The footer wordmark rises out of the floor.
    const f = s.sections.footer;
    if (f && mark) {
      const p = clamp01((s.y + s.vh - f.top) / Math.max(1, f.height));
      write(mark, "transform", `translateY(${(70 * (1 - p)).toFixed(2)}%)`);
      write(mark, "opacity", (0.2 + 0.8 * p).toFixed(3));
    }
    // The closing scene steps back as the footer comes up (footer top at 100%
    // → 40% of the screen): its sticky frame would otherwise stand half under
    // the header at the very bottom of the page.
    if (f && s.y + s.vh > f.top) {
      closeFrame ??= document.querySelector(".cta-band .scene-frame");
      if (closeFrame) {
        const p = clamp01((s.y + s.vh - f.top) / (s.vh * 0.6));
        write(closeFrame, "transform", p ? `translateY(${(-6 * p).toFixed(2)}%)` : "");
        write(closeFrame, "opacity", p ? (1 - p).toFixed(3) : "");
      }
    }
  });

  /* ── Scores count up the scale as they come into view ──── */
  // The scoring test results and the example chips: each number climbs from
  // 0 to its score, taking every grade colour on the way (the trainer's
  // results do the same), a little after the one above it.
  const counted = (el) => el.querySelector("b") ?? el.querySelector("i") ?? el;
  seenBatch(document.querySelectorAll("[data-score]"), 0.92, (batch) => batch.forEach((el, k) => {
      const score = Number(el.dataset.score), out = counted(el), v = { n: 0 };
      gsap.to(v, { n: score, duration: 1.1, delay: k * 0.08, ease: "power2.out",
        onUpdate: () => { out.textContent = Math.round(v.n); el.style.setProperty("--c", gradeColor(v.n)); },
        onComplete: () => { out.textContent = score; el.style.setProperty("--c", gradeColor(score)); } });
    }));
  // The example chart's bars grow up from the floor, one after another.
  seenBatch(document.querySelectorAll(".mock-chart span"), 0.92, (batch) => batch.forEach((el, k) => { el.style.transformOrigin = "50% 100%";
    el.animate([{ transform: "scaleY(0)" }, { transform: "none" }], { duration: 900, delay: k * 90, easing: CURVE.outBackSoft, fill: "backwards" }); }));

}
