/**
 * ex-ring.js — the exercises section as a ring of cards in 3D (wide
 * screens, motion allowed): all eighteen exercises stand on a tilted ring
 * around the section's heading. The section holds still while you scroll
 * through it and the scroll turns the ring; it also turns slowly on its
 * own, pauses while the pointer is on a card, and a card that gets
 * keyboard focus turns to the front. A reading under the ring names the
 * card at the front. It has weight: drag it sideways and it turns with
 * your hand; let go mid-swing and it keeps that speed, slows on friction
 * and settles a card at the front (a drag never counts as a click).
 *
 * The thirteen smaller cards turn over: click one and it comes to the
 * front and flips like a part turned over to read its label, the back a
 * spec plate of what the engine does with that exercise (what it's scored
 * on, what it flags, the skills it counts toward; ex-facts.js, generated
 * from the trainer's code) with Train and the library plate. Esc, the
 * turn-back button, a click on the plate, scrolling on or a drag turn it
 * back. Cmd/Ctrl-click still opens the plate in a new tab.
 *
 * The cards are the page's own: the five exercise cards (clicking opens
 * the 3D popup, expop.js) and the small figures of the other thirteen
 * (each a link to its plate in the library), moved into the ring. On a
 * narrow screen, with reduced motion or without JavaScript they stay as
 * the grid and the strip of small figures.
 *
 * Cards always face you (they stand on the ring, they don't turn with
 * it); depth comes from the browser's own 3D, so cards behind the heading
 * pass behind it. One transform per card per frame, only while the
 * section is on screen.
 */

import { onScroll } from "./scroll-progress.js";
import { onBudget } from "./budget.js";
import { reducedMotion } from "../ui/motion.js";
import { renderPictos } from "../figures/pictos.js";
import { FACTS } from "./ex-facts.js";

const TILT = 12 * (Math.PI / 180);   // the ring leans toward you: the front of it lower
const AUTO = 0.05;                   // radians a second, on its own
const SCROLL_TURN = Math.PI * 1.5;   // how far the whole scroll through the section turns it


export function mountExerciseRing(section = document.getElementById("exercises")) {
  if (!section || reducedMotion() || !matchMedia("(min-width: 1000px)").matches) return;
  const grid = section.querySelector(".ex-grid");
  const strip = section.querySelector(".mini-plates");
  const head = section.querySelector(".section-head");
  if (!grid || !strip || !head) return;

  // Build the run (tall, so the section pins) and the stage inside it.
  const run = document.createElement("div");
  run.className = "ex-ring-run";
  run.innerHTML = `<div class="ex-ring-stage"><div class="ex-ring"></div>
    <p class="ex-ring-read" aria-hidden="true"><span class="ex-ring-n">01</span> / <span class="ex-ring-of"></span> <b class="ex-ring-name"></b></p>
    <p class="ex-ring-hint" aria-hidden="true">Scroll or drag to turn · Click a card</p></div>`;
  const ring = run.querySelector(".ex-ring");
  const centre = document.createElement("div");
  centre.className = "ex-ring-centre";
  centre.append(head);
  ring.append(centre);
  const cards = [...grid.querySelectorAll(".ex-card"), ...[...strip.querySelectorAll("li > a")]];
  const items = cards.map((card, i) => {
    const item = document.createElement("div");
    item.className = "ex-ring-item";
    if (card.tagName === "A") {
      card.classList.add("ex-ring-mini");
      // The strip drew these plain; on a card they get the grade colours like the rest.
      const fig = card.querySelector("[data-picto]");
      if (fig) { fig.removeAttribute("data-picto-plain"); fig.innerHTML = ""; }
    }
    card.style.setProperty("--fig", `"FIG ${String(i + 1).padStart(2, "0")}"`);
    const back = card.tagName === "A" && backOf(card, i);
    if (back) {
      const flip = document.createElement("div");
      flip.className = "ex-flip";
      flip.append(card, back);
      card.setAttribute("aria-expanded", "false");
      item.append(flip);
    } else item.append(card);
    ring.append(item);
    return { item, card, name: (card.querySelector("h3") ?? card.querySelector("span:last-child"))?.textContent.trim() ?? "" };
  });
  (grid.closest(".wrap") ?? grid).after(run);        // full width: the ring is wider than the page column
  renderPictos(ring);
  grid.hidden = true;
  section.querySelector(".also-ex")?.setAttribute("hidden", "");
  section.classList.add("ring-on");
  run.querySelector(".ex-ring-of").textContent = String(items.length).padStart(2, "0");

  const N = items.length;
  const st = { auto: 0, scroll: 0, shown: 0, hover: false, focus: null, visible: false, raf: 0, last: 0, R: 600, front: -1, spin: 0, dragging: false };
  const readN = run.querySelector(".ex-ring-n"), readName = run.querySelector(".ex-ring-name");
  // The frame budget (budget.js): from level 2 the ring stops turning on its
  // own (the scroll still turns it), and its loop rests once it settles.
  let still = false;
  const wake = () => { if (st.visible && !st.raf && !document.hidden) st.raf = requestAnimationFrame(frame); };
  onBudget((l) => { still = l >= 2; wake(); });

  const size = () => { st.R = Math.max(480, Math.min(680, innerWidth * 0.44)); };
  size();
  addEventListener("resize", size);
  ring.addEventListener("pointerover", (e) => { st.hover = !!e.target.closest(".ex-ring-item"); });
  ring.addEventListener("pointerleave", () => { st.hover = false; });
  // A card reached by keyboard turns to the front.
  ring.addEventListener("focusin", (e) => {
    const i = items.findIndex((it) => it.item.contains(e.target));
    if (i >= 0) { st.focus = i; wake(); }
  });
  ring.addEventListener("focusout", () => { st.focus = null; });

  // Turning a small card over (only one at a time).
  let flipped = null, flipScroll = 0;
  function flip(i) {
    if (flipped === i) return;
    unflip(false);
    const { item, card } = items[i], back = item.querySelector(".ex-back");
    flipped = i; flipScroll = st.scroll;
    st.focus = i; st.spin = 0;                    // it comes to the front and stays there
    item.classList.add("flipped");
    card.setAttribute("aria-expanded", "true");
    back.inert = false;
    back.querySelector(".ex-back-go a").focus({ preventScroll: true });
    card.inert = true;                            // after focus has left it
    wake();
  }
  function unflip(refocus = true) {
    if (flipped == null) return;
    const { item, card } = items[flipped], back = item.querySelector(".ex-back");
    const had = back.contains(document.activeElement);
    flipped = null;
    item.classList.remove("flipped");
    card.inert = false;
    card.setAttribute("aria-expanded", "false");
    if (had) { if (refocus) card.focus({ preventScroll: true }); else document.activeElement.blur(); }
    back.inert = true;
    if (!refocus || !had) st.focus = null;
    wake();
  }
  ring.addEventListener("click", (e) => {
    const mini = e.target.closest(".ex-ring-mini");
    if (mini) {
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;   // a new tab: the plate
      e.preventDefault();
      flip(items.findIndex((it) => it.card === mini));
      return;
    }
    // A click on the plate itself (not its links) turns it back.
    if (e.target.closest(".ex-back-turn") || (e.target.closest(".ex-back") && !e.target.closest("a"))) unflip();
  });
  ring.addEventListener("keydown", (e) => { if (e.key === "Escape" && flipped != null) { e.preventDefault(); unflip(); } });
  addEventListener("pointerdown", (e) => { if (flipped != null && !items[flipped].item.contains(e.target)) unflip(false); }, true);
  ring.addEventListener("focusout", (e) => {
    if (flipped != null && e.relatedTarget && !items[flipped].item.contains(e.relatedTarget)) unflip(false);
  });

  // Drag and flick: the ring follows your hand (an angle of dx / R puts the
  // front card under the pointer), then coasts on the speed you let go at.
  const stage = run.querySelector(".ex-ring-stage");
  let drag = null, dragged = false;
  stage.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !e.isPrimary) return;
    drag = { id: e.pointerId, x0: e.clientX, x: e.clientX, t: e.timeStamp, v: 0, moved: false };
    st.spin = 0;
  });
  stage.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.abs(e.clientX - drag.x0) < 6) return;        // a click, so far
      drag.moved = true; st.dragging = true;
      unflip(false);
      st.focus = null;                                      // a card focused by a click or a popup no longer holds it
      stage.setPointerCapture(e.pointerId);
      stage.classList.add("grabbing");
    }
    const dt = Math.max(4, e.timeStamp - drag.t) / 1000, da = (e.clientX - drag.x) / st.R;
    st.auto += da;
    drag.v = drag.v * 0.55 + (da / dt) * 0.45;              // radians a second, smoothed over the last few moves
    drag.x = e.clientX; drag.t = e.timeStamp;
    wake();
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.moved) {
      // Held still before letting go: no throw.
      st.spin = e.timeStamp - drag.t > 90 ? 0 : Math.max(-5, Math.min(5, drag.v));
      dragged = true;
      setTimeout(() => { dragged = false; }, 0);              // swallow the click this pointerup makes
      stage.classList.remove("grabbing");
      if (!st.spin) settle();
    }
    drag = null; st.dragging = false;
    wake();
  };
  stage.addEventListener("pointerup", release);
  stage.addEventListener("pointercancel", release);
  stage.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
  ring.addEventListener("dragstart", (e) => e.preventDefault());   // links would start a native drag
  /** Put the card nearest the front exactly at the front (the ring eases there). */
  function settle() {
    let off = Infinity;
    for (let i = 0; i < N; i++) {
      const th = st.auto + st.scroll + (i * 2 * Math.PI) / N;
      const o = Math.atan2(Math.sin(th), Math.cos(th));
      if (Math.abs(o) < Math.abs(off)) off = o;
    }
    st.auto -= off;
  }

  onScroll((s) => {
    const b = s.sections.exercises;
    if (!b) return;
    st.visible = b.visible;
    // How far through the pinned run (0 → 1) turns the ring.
    st.scroll = b.inside * SCROLL_TURN;
    if (flipped != null && (!st.visible || Math.abs(st.scroll - flipScroll) > 0.3)) unflip(false);   // scrolled on
    if (st.visible && !st.raf) st.raf = requestAnimationFrame(frame);
  });

  function frame(now) {
    st.raf = 0;
    const dt = st.last ? Math.min(0.05, (now - st.last) / 1000) : 1 / 60;
    st.last = now;
    if (!st.hover && st.focus == null && !still && !st.dragging && !st.spin) st.auto += AUTO * dt;
    // A throw: the speed you let go at, slowed by friction, then a card settles at the front.
    if (st.spin) {
      st.auto += st.spin * dt;
      st.spin *= Math.exp(-dt * 1.4);
      if (Math.abs(st.spin) < 0.1) { st.spin = 0; settle(); }
    }
    let want = st.auto + st.scroll;
    if (st.focus != null) {
      // Turn the shortest way to put the focused card at the front (angle 0).
      const cur = st.shown + (st.focus * 2 * Math.PI) / N;
      const off = Math.atan2(Math.sin(cur), Math.cos(cur));
      want = st.shown - off;
      st.auto = want - st.scroll;
    }
    st.shown += (want - st.shown) * (1 - Math.exp(-dt * (st.dragging ? 22 : 6)));   // under the hand it follows closely   // (no spin blur here: the scroll turns this ring fast, and blurring 18 3D cards each frame stuttered)
    const R = st.R;
    let best = -Infinity, front = 0;
    items.forEach(({ item }, i) => {
      const th = st.shown + (i * 2 * Math.PI) / N;
      const x = Math.sin(th) * R, z = Math.cos(th) * R;
      const y = z * Math.sin(TILT), zz = z * Math.cos(TILT);
      const near = (z / R + 1) / 2;                     // 0 at the back, 1 at the front
      item.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${zz.toFixed(1)}px)`;
      item.style.opacity = (0.03 + 0.97 * near * near * near).toFixed(3);   // the back of the ring fades behind the heading
      item.classList.toggle("back", near < 0.35);
      if (z > best) { best = z; front = i; }
    });
    if (front !== st.front) {
      st.front = front;
      readN.textContent = String(front + 1).padStart(2, "0");
      readName.textContent = items[front].name;
    }
    const settled = still && st.focus == null && !st.spin && !st.dragging && Math.abs(want - st.shown) < 1e-4;
    if (st.visible && !document.hidden && !settled) st.raf = requestAnimationFrame(frame);
    else st.last = 0;
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && st.visible && !st.raf) st.raf = requestAnimationFrame(frame); });
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** The back of a small card: its spec plate, from the trainer's own code (ex-facts.js). */
function backOf(card, i) {
  const id = new URL(card.href, location.href).hash.replace(/^#ex-/, "");
  const f = FACTS[id];
  if (!f) return null;
  const back = document.createElement("div");
  back.className = "ex-back";
  back.inert = true;
  const flags = f.flags.slice(0, 3).map(esc).join(", ") + (f.flags.length > 3 ? ` <span>+${f.flags.length - 3}</span>` : "");
  const unlocks = f.unlocks.length ? f.unlocks.map(esc).join(", ") : "Not on a path yet";
  back.innerHTML = `
    <p class="ex-back-fig">FIG ${String(i + 1).padStart(2, "0")}</p>
    <button type="button" class="ex-back-turn" aria-label="Turn the card back"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6.5a5 5 0 1 1 .9 5" /><path d="M3 2.8v3.9h3.9" /></svg></button>
    <p class="ex-back-name">${esc(f.name)}<span>${f.tags.map(esc).join(" · ")}</span></p>
    <dl>
      <div><dt>Scored on</dt><dd>${f.scored.map(esc).join(", ")}</dd></div>
      <div><dt>Flags</dt><dd>${flags}</dd></div>
      <div><dt>${f.unlocks.length === 1 ? "Skill" : "Skills"}</dt><dd>${unlocks}</dd></div>
    </dl>
    <p class="ex-back-go"><a class="btn btn-grad btn-sm" href="app.html#train-${id}">Train</a><a class="btn btn-ghost btn-sm" href="${card.getAttribute("href")}">Plate</a></p>`;
  return back;
}
