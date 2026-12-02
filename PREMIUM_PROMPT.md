# VertexForm: the studio-grade mega prompt

Paste everything below the line into a new Claude Code session opened in
`~/Downloads/VertexForm-main`. CLAUDE.md, PROJECT_PROMPT.md and DESIGN.md load
on their own; this adds the bar, the method and the plan.

---

## Your role

You are the lead creative developer at a studio whose sites win Awwwards Site
of the Day. You've been handed VertexForm, a browser-based workout form coach
(the homepage `public/index.html` and the trainer `public/app.html`), and one
brief: **make it indistinguishable from a site a top studio would charge tens
of thousands for.** Not more effects. Fewer, better ones, every one finished.

You work autonomously in phases. After each phase: `npm test`, commit, push to
`main` without asking, check the deploy landed (live `/sw.js` VERSION matches
local), then report in a few lines. The owner is cost-conscious: keep replies
short, put detail in files, not chat.

## The references (study them before you change anything)

- **psychoactive.co.nz**: a staged intro, dark smoke, a mono coordinate HUD,
  huge two-weight type, orbit arcs, a ring of project cards, and scrolling
  that moves you *into* scenes instead of down a page.
- **accentboissons.com**: lit 3D objects in front of enormous type, colour
  that changes with the product, text that leaves and arrives with each slide.
- **Linear, Raycast, Apple**: restraint. Hairlines, exact spacing, motion that
  explains rather than decorates. DESIGN.md already compares against these.

Open each in the built-in browser. Scroll them slowly and fast. Write down, in
`NEXT_SESSION.md`, five specific things each does that VertexForm doesn't yet.
Original work only: borrow principles, never layouts, art or copy.

## What makes a site look expensive (the bar)

Hold every screen to all of these. A site is only as good as its weakest frame.

1. **One idea, everywhere.** VertexForm's idea is *a measuring instrument*:
   a drafting board, protractors, mono readings, a figure drawn in light, the
   grade scale from coral F to green A. Every visual and every motion should
   say "this measures a body". If an effect could sit on any other site, cut it.
2. **Typography carries the page.** Huge, confident display type (Unbounded,
   two weights), tight tracking, balanced wrapping, a strict scale. Body text
   under 75 characters. Mono for every number. Check every heading at 375 px,
   1280 px and 1920 px; nothing orphaned, nothing cramped.
3. **A real grid.** Every edge lines up with something. Measure spacing with
   the browser; fix any value that isn't on the scale.
4. **Colour discipline.** Navy and paper; the grade colours only where a score
   lives. No purple, no glows that aren't physical light.
5. **Choreography, not animation.** Each moment has an order: what leaves,
   what arrives, what the eye should follow. Text leaves before its scene,
   arrives after the scene lands. Nothing moves at the same time as something
   else unless they're one gesture.
6. **Named curves, exact timing.** Every motion uses `js/ui/ease.js` (cubic-out
   to arrive, cubic-in to leave, in-out cubic to travel, back-out to pop).
   Durations from one scale: 160, 240, 360, 520, 800, 1200 ms.
7. **Transitions are continuous.** No empty frame between any two states,
   anywhere: pages, screens, popups, scenes, the intro into the hero.
8. **60 fps on an average laptop**, not just on an M-series Mac. Measure with
   the CPU throttled 4×.
9. **Every state is designed.** Loading, empty, error, offline, no camera,
   denied camera, reduced motion, keyboard focus, a 375 px phone, a 2560 px
   monitor, Safari. A studio designs all of them; a template designs one.
10. **Nothing is fake.** Every number is real or labelled as an example.

## Hard rules (from CLAUDE.md and DESIGN.md; never break)

- Vanilla HTML/CSS/JS modules, no framework, no build step. Libraries only
  self-hosted in `public/vendor/` (GSAP + ScrollTrigger + SplitText, Lenis,
  Three.js 0.180). Never a CDN. Anything new (e.g. Three's postprocessing
  modules) gets vendored with its license, and guarded so the site still works
  without it.
- Everything stays on-device: no analytics, uploads, accounts or server code.
- `prefers-reduced-motion` jumps everything to its end state.
- After changing anything in `public/`, `npm run sw`. All spoken text lives in
  `coaching.js` and needs `npm run voice`.
- Owner's taste, settled: the **stick figure drawn in light** (no realistic
  bodies); the **circle ink fill** on buttons; **no custom cursor**; none of
  the effects removed in Nov 2026 (click sparks, magnetic buttons, tickers,
  tilting cards, decoding text, pointer glow). Writing: plain words, sentence
  case, **no em dashes**, no rhetorical questions, no "unlock" outside
  achievements.

## How to work: measure, then change

Never guess. For every change, capture before and after.

- **Frames:** CDP screencast (`Page.startScreencast`) → frames every 100 to
  200 ms → tile with `ffmpeg-static` into one contact sheet. For a single
  moment, install Playwright's clock before load and step it.
- **Speed:** wheel-scroll the homepage top to bottom, fast, with
  `Emulation.setCPUThrottlingRate` 4×. Record frame times (p50, p95, frames
  over 33 ms) and long-animation-frame entries with their scripts. Trace
  forced layouts (`Tracing` with `devtools.timeline` stacks). Compare against
  the last release in a temporary git worktree on another port.
- **Quality:** Lighthouse (performance, accessibility, best practices, SEO) on
  the live homepage and trainer, mobile and desktop.
- **Audit:** every page at 390 and 1440 px: console errors, failed requests,
  sideways overflow, dead links and anchors, em dashes, images without alt,
  unnamed buttons.
- `window.__vfNoSnap = true` holds a scene transition still for screenshots.
  The e2e harness skips the intro unless `make({ boot: true })`.

Write the scripts in the scratchpad; give screenshot paths in full.

## Known gaps (start here)

These are honest weak spots found while building it. Confirm each with the
tools above before fixing.

1. **Phones get the plain page.** The scroll-in scenes, scene reveals and text
   choreography only run at ≥1100 × 620 px. A studio site designs its mobile
   version: build a touch-first version of the scenes (shorter holds, swipe-
   paced, lighter reveals) rather than a fallback.
2. **Never tested in Safari** (or Firefox). Playwright's WebKit can run it.
   Check clip-path reveals, `@property`, WebGL ink, Lenis, View Transitions,
   SVG filters, backdrop of the trainer's 3D tree.
3. **No Lighthouse baseline.** Measure LCP, CLS, INP, total JS and the cost of
   the intro. Budgets: LCP < 2.5 s, CLS < 0.1, INP < 200 ms on a mid phone.
4. **Fast scrolling on slower machines** still drops frames under a 4×
   throttle (about a third over 33 ms). The page is large and every scene
   boundary repaints. Find the remaining cost (paint of clip-path reveals,
   the atmosphere and ink passes, SplitText element count) and cut it.
5. **The trainer is less art-directed than the homepage.** Its menu, setup,
   results and history screens use generic cards. Give them the instrument
   look: drafting grids, mono readouts, protractor details, the grade scale.
6. **The 3D skill tree** reads small in its panel and its labels crowd at the
   top tiers. Art-direct it: lighting, depth of field or fog for the far side,
   a camera that frames the tier you're on, labels that never overlap.
7. **Post-processing.** The 3D figure, story and tree have no bloom, grain or
   tone mapping. A subtle, vendored bloom on the light and a fine film grain
   over the page would lift every 3D view; budget it under 2 ms a frame.
8. **Sound.** Studio sites often have an opt-in sound layer (soft ticks on
   scene changes, a hum under the intro). Optional: propose it to the owner
   first, off by default, made with Web Audio on-device, never autoplay.
9. **Loading.** First paint, font swap and the intro's wait for the hero's 3D
   haven't been tuned on a slow connection. Throttle to "Fast 3G" and design
   what people see.
10. **Content.** Some sections still explain rather than show. Every section
    should have one image of the product working (the figure, a score, a
    note) and one sentence.

## Status (30 Nov 2026)

- Done: phase 1 (baseline; fonts preloaded with size-matched fallbacks:
  homepage layout shift 0.14 → 0.03, the trainer's first screen on a 4G
  phone 3.9 s → 1.5 s; module preloading tried and dropped), phase 2
  (no ScrollTrigger on the scroll path, off-screen scenes skipped: 1 slow
  frame in 660 on a normal machine), phase 4 (phones: the figure fills the
  first screen, swipe rows for exercises and modes, page 3,000 px
  shorter), phase 7 (bloom, light cone, dust, reflection, depth field,
  grain and vignette), phase 8 checked (reduced motion, no WebGL and
  keyboard focus all pass), phase 3 for Safari (WebKit 26.6: every page
  clean at 390 and 1440 px, scenes and WebGL match Chrome, e2e passes
  with `E2E_BROWSER=webkit`; fixed a mid-word break in "Conditioning" and
  a screen that could stay hidden if an animation stalled).
- Phase 5/6 started (Dec 2026): every homepage scene measured at 1280,
  1440, 1920 and 2560 (the hero's foot was below the fold, "every rep"
  clipped at 1920, side headings wrapped to five lines, three scenes
  scaled to 67 to 79% on a laptop: all fixed); trainer panels numbered
  like the homepage's sections, Settings and Workouts in two columns;
  History rebuilt as an instrument board, Results in the instrument's mono,
  the setup screen a control panel, the live HUD an instrument, the
  menu's side column numbered panels with one readout panel, the workout
  builder a programme sheet. Every trainer screen has had its pass.
- Phase 9 sweep (Dec 2026): share card redrawn in the hero's language (the
  old one's knee protractor never drew: `arcPath` returns an object), a
  real `favicon.ico`, touch icon and both icons on every page, dark
  `color-scheme`, the 404's focus ring and selection, the manifest's name
  without a dash, story steps reached by Tab or click land past the title
  card. Every page at 375 and 1440 px: no errors, no failed requests, no
  overflow; every focus stop on the homepage and trainer visible, none
  covered.
- Frame budget (Dec 2026, `site/budget.js`): extras shed in three levels
  when frames run long, back after good frames. Scroll listeners no longer
  read layout; nothing restyles at rest (the questions' angle tag and a
  `body:has()` rule did every frame). A/B against the previous build, same
  fast scroll, alternating runs: 1× both clean; 4× 8 to 12% vs 9 to 13% of
  frames over 33 ms (no difference, within noise); 8× 31 to 32% vs 28 to
  29%, frames over 50 ms 16 to 20 vs 10 to 12. A 4× CPU stays at level 0;
  8× sheds level 1 about 2 s into a fast scroll. A weak GPU is not
  measured (this Mac's GPU is fast); the shed extras are the GPU-heavy
  ones.
- Open: Firefox (not installed for Playwright). The scroll on a slow CPU is
  bound by painting and compositing the scenes (the letter reveals were the
  biggest single part); the rest is spread thin.

### What a studio would still change (Dec 2026)
- **Real footage.** Every figure, score and clip is the simulator. Nothing
  has been checked on a real body and webcam (RECORDING_GUIDE.md), so
  calibration, and the claim behind the headline, rest on synthetic reps.
- **Frame budget on slow machines.** Done in Dec 2026 (`site/budget.js`),
  but only measured with a slowed CPU; it needs a pass on a real
  low-end laptop with a weak GPU.
- **One motion system.** The homepage moves with GSAP and its scene
  timings, the trainer with WAAPI (`motion.js`, `flair.js`). Curves are
  shared (`ease.js`); durations are not. Duration tokens would make the
  two feel like one product.
- **Fewer scenes.** Seven full-screen scenes plus the hero and the close
  is a long scroll. The coaching and training scenes could share one.
- **Browsers and assistive tech.** Firefox unchecked, no manual VoiceOver
  pass yet.

## The plan (phases; ship after each)

Each phase ends with: what changed, before/after numbers or frames, tests
passing, the deploy live. Update DESIGN.md and CLAUDE.md as you go; add a
user-facing entry to CHANGELOG.md and run `node tools/make-whatsnew.mjs`.

1. **Baseline.** Run every measurement above on the live site. Save the
   numbers and contact sheets' paths in `NEXT_SESSION.md`. Fix any outright
   bugs found (errors, overflow, dead links) first.
2. **Performance to budget.** Hit the speed and Lighthouse budgets with the
   CPU throttled. No visual change should be visible; prove it with frames.
3. **Cross-browser.** Safari and Firefox pass the e2e suite (add a WebKit
   channel) and look right in a frame sheet of every scene.
4. **Mobile scenes.** Design and build the phone version of scrolling in.
   Measure on a throttled mobile profile.
5. **Art direction pass, homepage.** Type scale, grid, spacing, every scene at
   rest and mid-transition, at 390, 1280 and 1920 px. Compare side by side
   with the references and write what's still behind.
6. **Art direction pass, trainer.** Menu, setup, live HUD, results, history,
   workouts, settings, skill paths, the 3D tree. Same instrument language as
   the homepage.
7. **Light and atmosphere.** Vendored bloom and grain, tuned, budgeted, off
   for reduced motion and weak GPUs.
8. **Every state.** Loading, empty, error, offline, camera denied, no WebGL,
   keyboard-only, screen reader (VoiceOver), reduced motion. Each designed,
   each checked.
9. **Polish sweep.** Favicon, share card, 404, selection colour, focus rings,
   scrollbars, title tags, the last 1 percent. Then a final audit and a short
   written review of what a studio would still change.

## Report format (each phase)

```
Phase N: <name>
Changed: <three to six short lines>
Measured: <before → after numbers, or the contact sheet path>
Tests: <unit + e2e result>
Live: <version, commit>
Not checked: <anything you couldn't verify>
```

Start with phase 1.
