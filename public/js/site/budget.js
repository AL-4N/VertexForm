/**
 * budget.js — the homepage's frame budget (Dec 2026).
 *
 * The stage (stage.js) draws every frame while the smoke moves, so it hands
 * each frame's interval to sample() here. When frames run long for a while,
 * the extras behind the page step down one at a time, the costliest first,
 * and come back after a long run of good frames:
 *
 *   0  everything
 *   1  no ink (the fluid: several GPU passes a frame, ink.js), and headings
 *      and leads arrive as whole blocks, not letter by letter (html.lean,
 *      css/site.css: dozens of letter transitions a scene cost the most
 *      main-thread time on a slow CPU)
 *   2  no depth field (depth-field.js), and the exercise ring stops turning
 *      on its own (ex-ring.js; the scroll still turns it)
 *   3  the smoke holds still on one frame (as with reduced motion), so the
 *      stage only draws when the scroll moves it
 *
 * Each level sheds some GPU work and some main-thread work, since a slow
 * frame doesn't say which of the two ran out.
 *
 * The hero's bloom has its own switch (figures/figure-gl.js). A frame is
 * long past 24 ms, judged against 60 fps whatever the screen, so a 120 Hz
 * screen running at 60 is fine; a level goes when 60% of the last 2.5
 * seconds went on long frames, so a short burst (a scene reveal on a fast
 * scroll) never sheds anything, nor does a machine that's only a little
 * slow (a 4× slowed CPU on a fast scroll stays at 0). Nothing is judged in the first seconds
 * (the page is still mounting) or across a gap (a hidden tab, a stall).
 * If a level comes back and the frames fall again soon after, it stays off
 * for the rest of the visit, so the page doesn't flicker between the two.
 *
 * The rules are pure (Budget, tests/budget.test.mjs); the glue below keeps
 * one budget for the page. ?budget=N holds a level (for checking each one).
 */

export const LONG_MS = 24;        // a frame longer than this missed 60 fps
export const MAX_LEVEL = 3;

export class Budget {
  constructor({ span = 2500, share = 0.6, warmup = 2500, recover = 12000, relapse = 20000, gap = 250 } = {}) {
    Object.assign(this, { span, share, warmup, recover, relapse, gap });
    this.level = 0;
    this.ceiling = 0;             // lowest level allowed back (raised when a level relapses)
    this.frames = [];             // the last span of frames: [interval, long]
    this.total = 0;               // their time, and the part of it in long frames
    this.longTime = 0;
    this.start = null;
    this.changed = 0;             // when the level last changed
    this.cameUp = -Infinity;      // when it last stepped back up
  }

  /** One frame's interval (ms) at time now (ms). Returns the new level when it changes, else null. */
  sample(dt, now) {
    if (this.start === null) this.start = now;
    if (now - this.start < this.warmup || !(dt > 0) || dt > this.gap) return null;
    const long = dt > LONG_MS;
    this.frames.push([dt, long]);
    this.total += dt;
    if (long) this.longTime += dt;
    while (this.total - this.frames[0][0] >= this.span) {
      const [d, l] = this.frames.shift();
      this.total -= d;
      if (l) this.longTime -= d;
    }
    if (this.total < this.span) return null;              // judge whole spans only (one after each change)
    const bad = this.longTime / this.total;
    // 60% of the last 2.5 seconds in long frames: one level down. A short
    // burst (a scene reveal on a fast scroll) doesn't reach it.
    if (bad >= this.share && this.level < MAX_LEVEL) {
      if (now - this.cameUp < this.relapse) this.ceiling = Math.max(this.ceiling, this.level + 1);   // fell again soon after coming back
      return this.set(this.level + 1, now);
    }
    // A long run of good frames: one level back (an odd long frame is allowed).
    if (this.level > this.ceiling && now - this.changed >= this.recover && bad <= 0.05) {
      this.cameUp = now;
      return this.set(this.level - 1, now);
    }
    return null;
  }

  set(level, now) {
    this.level = level;
    this.changed = now;
    this.frames = [];
    this.total = this.longTime = 0;
    return level;
  }
}

/* ── The page's one budget ─────────────────────────────────────────────── */

const subs = new Set();
const forced = typeof location !== "undefined" ? new URLSearchParams(location.search).get("budget") : null;
const budget = new Budget();
let level = forced !== null && forced !== "" ? Math.max(0, Math.min(MAX_LEVEL, Math.round(Number(forced)) || 0)) : 0;
const log = [];

/** The stage reports each frame here (interval and time in ms). */
export function sample(dt, now) {
  if (forced !== null) return;
  const next = budget.sample(dt, now);
  if (next === null || next === level) return;
  level = next;
  log.push([Math.round(now), next]);
  for (const fn of subs) fn(level);
}

/** fn(level) now and whenever the level changes. Returns a function that stops listening. */
export function onBudget(fn) {
  subs.add(fn);
  fn(level);
  return () => subs.delete(fn);
}

export const budgetLevel = () => level;

// For the measuring scripts: the level and when it changed.
if (typeof window !== "undefined") window.__vfBudget = () => ({ level, ceiling: budget.ceiling, changes: log.slice() });
