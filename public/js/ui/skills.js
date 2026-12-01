/**
 * skills.js (ui) — the Skill path screens, built from js/skills.js.
 *
 *   Overview  one card per path (Push, Pull, Legs, Core) with a small map of
 *             its tiers; click a card to open its tree.
 *   Tree      full screen, drawn as a real tree: it grows up from a trunk,
 *             starting skills at the bottom, each branch climbing to the
 *             skills that need it. Prerequisites from other paths sit below
 *             the skill as linked chips. Unlocked skills are in bloom, the
 *             next one is a bud, locked ones are bare twigs. Opening a tree
 *             grows it: branches draw in tier by tier, then the flowers
 *             open. Click a skill for details and, if the app can grade it,
 *             a button to train it.
 */

import { CURVE } from "./ease.js";
import { gradeColor } from "../grade.js";
import { reducedMotion } from "./motion.js";
import { growFrom } from "./popup.js";
import { store } from "../storage.js";
import { skillPath } from "../skills.js";
import { miniTree, tiersOf, avgPos } from "./mini-tree.js";
import { $, showScreen } from "./components.js";
import { enterScreen } from "./screen-fx.js";
import { renderPictos } from "../figures/pictos.js";

// The tree in 3D (tree3d.js, Three.js) on wide screens with motion; the
// flat tree otherwise, or if WebGL or the module fails.
const want3d = () => !reducedMotion() && matchMedia("(min-width: 901px)").matches;
let tree3dMod = null, tree3dLoad = null, tree3d = null;
const load3d = () => (tree3dLoad ??= import("./tree3d.js").then((m) => (tree3dMod = m)).catch(() => (tree3dMod = false)));

const NS = "http://www.w3.org/2000/svg";

const ICON = {
  done: `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5l3.2 3.2L15 6.5"/></svg>`,
  next: `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3"/></svg>`,
  locked: `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="5.5" y="9" width="9" height="6.5" rx="1.2"/><path d="M7.5 9V7a2.5 2.5 0 0 1 5 0v2"/></svg>`,
  planned: "",
};
/** The flower on each tree card: open bloom, bud, or a bare twig. */
const petals = (n, rx, ry, cls) => Array.from({ length: n }, (_, i) =>
  `<g transform="rotate(${(360 / n) * i})"><ellipse class="${cls}" style="--i:${i}" cx="0" cy="${-ry + 0.6}" rx="${rx}" ry="${ry}"/></g>`).join("");
const FLOWER = {
  done: `<svg class="bloom" viewBox="-14 -14 28 28" aria-hidden="true">${petals(5, 4.3, 6.6, "petal")}<circle class="bloom-heart" r="3.1"/></svg>`,
  next: `<svg class="bud" viewBox="-14 -14 28 28" aria-hidden="true"><path class="twig" d="M0 13V3"/><path class="sepal" d="M0 5c-4-1-5-4-5-6 2 0 4 1 5 3 1-2 3-3 5-3 0 2-1 5-5 6z"/><ellipse class="bud-body" cx="0" cy="-3" rx="4.2" ry="6.6"/></svg>`,
  locked: `<svg class="bare" viewBox="-14 -14 28 28" aria-hidden="true"><path class="twig" d="M0 13V-6M0 3l-5-5M0 -1l4.5-4"/><path class="leaf" d="M-5-2c-3 0-4-2-4-3 2-1 4 0 4 3zM4.5-5c3 0 4-2 4-3-2-1-4 0-4 3z"/></svg>`,
};
FLOWER.planned = FLOWER.locked;
const STATUS_TEXT = { done: "Unlocked", next: "Next up", locked: "Locked", planned: "Not tracked yet" };
const statusText = (s) => (s.status === "planned" && s.ready ? "Not tracked yet · ready" : STATUS_TEXT[s.status]);

let onTrain = () => {};
let paths = [];
const pathOf = (id) => paths.find((p) => p.id === id);
const stepOf = (id) => paths.flatMap((p) => p.steps).find((s) => s.id === id);


/* ── Overview ──────────────────────────────────────────── */

/** Render the overview. `train(exercise)` opens that exercise's setup. */
export function renderSkills(train) {
  if (train) onTrain = train;
  if (want3d()) load3d();                         // ready by the time a tree opens
  paths = skillPath(store.sessions, store.skills);
  $("#skills-wrap").innerHTML = paths.map((p) => `
    <button type="button" class="card path-card" data-path="${p.id}">
      <span class="path-card-head">
        <span class="path-card-name">${p.name}</span>
        <span class="path-card-count">${p.done}/${p.steps.length}</span>
      </span>
      <span class="dim small">Builds to: ${p.goal}</span>
      <span class="path-map" aria-hidden="true">${miniTree(p)}</span>
      <span class="path-card-next small">${nextLine(p)}</span>
      <span class="path-card-open">Open tree <span aria-hidden="true">&rarr;</span></span>
    </button>`).join("");
  $("#skills-wrap").onclick = (e) => {
    const card = e.target.closest("[data-path]");
    if (card) zoomIntoTree(card, card.dataset.path);
  };
}

/**
 * Opening a path from its card: a box holding the card's little tree lifts
 * off the card and grows to cover it (a small overshoot), the other cards
 * fade away, then the box expands and travels to exactly where the tree's
 * panel sits on the tree screen (slow off the mark, settling into place).
 * There it hands over to the real panel, the rest of the screen (title,
 * back button, detail panel) lays out around it, and the tree blooms.
 * Reduced motion: the tree just opens.
 */
let zooming = false, holdTree = false;
async function zoomIntoTree(card, id) {
  if (zooming) return;
  if (reducedMotion() || !document.body.animate) { openTree(id); return; }
  zooming = true;
  const map = card.querySelector(".path-map");
  const m = map.getBoundingClientRect();
  const list = $("#screen-skills");
  const cards = [...list.querySelectorAll(".path-card")];
  const c0 = card.getBoundingClientRect(), cx = c0.left + c0.width / 2, cy = c0.top + c0.height / 2;
  let box;
  try {
    // Lay the tree screen out unseen, so the move goes exactly to its panel.
    // The 3D tree is mounted held: it starts growing as the move lands.
    // The path list stays where it is (pinned) while its cards part.
    const lr = list.getBoundingClientRect();
    holdTree = true;
    openTree(id, null, { grow: false });
    holdTree = false;
    list.classList.add("leaving");
    Object.assign(list.style, { top: `${lr.top}px`, left: `${lr.left}px`, width: `${lr.width}px` });
    const screen = $("#screen-skilltree"), panel = screen.querySelector(".tree-scroll");
    screen.style.visibility = "hidden";
    const t = panel.getBoundingClientRect(), radius = parseFloat(getComputedStyle(panel).borderRadius) || 14;
    // The panel itself (drafting grid, frame), fixed where it will be, opened
    // out of the little map by a clip: one move, no layout per frame.
    box = document.createElement("div");
    box.className = "tree-zoom";
    box.setAttribute("aria-hidden", "true");
    Object.assign(box.style, { left: `${t.left}px`, top: `${t.top}px`, width: `${t.width}px`, height: `${t.height}px`, borderRadius: `${radius}px` });
    box.innerHTML = `<span class="path-map">${map.innerHTML}</span>`;
    document.body.appendChild(box);
    const mini = box.firstElementChild;
    const inset = (r, rad) => `inset(${r.top - t.top}px ${t.right - r.right}px ${t.bottom - r.bottom}px ${r.left - t.left}px round ${rad}px)`;
    // The little tree starts where it was on the card and grows with the
    // panel, toward where the 3D tree stands, fading as that takes over.
    const s0 = m.width / Math.max(1, mini.offsetWidth), s1 = Math.min(t.width, t.height) / Math.max(1, mini.offsetHeight) * 0.9;
    const mx = m.left + m.width / 2 - (t.left + t.width / 2), my = m.top + m.height / 2 - (t.top + t.height / 2);
    const D = 820;
    // The other cards part away from the one you pressed and fade.
    cards.forEach((c) => {
      if (c === card) { c.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, delay: 120, easing: CURVE.outCubic, fill: "forwards" }); return; }
      const r = c.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy, d = Math.hypot(dx, dy) || 1;
      c.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${(dx / d) * 90}px, ${(dy / d) * 70}px) scale(.92)`, opacity: 0 }],
        { duration: 520, delay: Math.min(160, d / 6), easing: CURVE.inCubic, fill: "forwards" });
    });
    list.querySelector(".app-header")?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: CURVE.outCubic, fill: "forwards" });
    box.animate([{ clipPath: inset(m, 6), boxShadow: "0 0 0 0 rgba(46,229,157,0)" }, { boxShadow: "0 0 60px 2px rgba(46,229,157,.25)", offset: 0.55 }, { clipPath: inset(t, radius), boxShadow: "0 0 0 0 rgba(46,229,157,0)" }],
      { duration: D, easing: CURVE.inOutCubic, fill: "forwards" });
    // (Never wait on an animation for long: a stalled timeline mustn't leave the screen hidden.)
    const within = (ms, p) => Promise.race([p, new Promise((r) => setTimeout(r, ms))]);
    await within(D + 600, mini.animate([{ transform: `translate(${mx}px, ${my}px) scale(${s0})`, opacity: 1 }, { opacity: 1, offset: 0.8 }, { transform: `translate(0, 0) scale(${s1})`, opacity: 0 }],
      { duration: D, easing: CURVE.inOutCubic, fill: "forwards" }).finished);

    // Landed: the real screen takes over where the panel is, the tree grows,
    // and the header and the skill panel assemble round it (screen-fx.js).
    screen.style.visibility = "";
    tree3d?.play?.();
    if (!tree3d) { grow = true; drawEdges(); }
    enterScreen(screen, { dir: "forward", from: null, open: false });
    await within(600, box.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: CURVE.outQuad, fill: "forwards" }).finished);
  } finally {
    box?.remove();
    holdTree = false;
    list.classList.remove("leaving");
    list.style.top = list.style.left = list.style.width = "";
    tree3d?.play?.();
    cards.forEach((c) => c.getAnimations().forEach((a) => a.cancel()));
    list.querySelector(".app-header")?.getAnimations().forEach((a) => a.cancel());
    $("#screen-skilltree").style.visibility = "";
    zooming = false;
    if (!$("#screen-skilltree").classList.contains("active")) openTree(id);
  }
}

function nextLine(p) {
  const next = p.steps.filter((s) => s.status === "next");
  if (next.length) return `Next up: ${next.map((s) => s.name).join(", ")}`;
  if (p.steps.every((s) => s.status === "done")) return "Every skill unlocked";
  return "Next skills need a tracker that isn't built yet";
}

/* ── Tree ──────────────────────────────────────────────── */

let current = null, selected = null, resizeObs = null, grow = false;
const BARK = 12;                                  // trunk width; branches thin out as they climb

export function openTree(pathId, focusId = null, { grow: growScreen = true } = {}) {
  paths = skillPath(store.sessions, store.skills);
  current = pathOf(pathId);
  const first = current.steps.find((s) => s.status === "next") ?? current.steps.find((s) => s.status !== "done") ?? current.steps[0];
  selected = focusId && stepOf(focusId)?.path === pathId ? focusId : first.id;
  $("#tree-title").textContent = `${current.name} tree`;
  $("#tree-sub").textContent = `Builds to: ${current.goal} · ${current.done} of ${current.steps.length} unlocked`;
  drawTree();
  showScreen("skilltree", { grow: growScreen });
  grow = true;
  requestAnimationFrame(drawEdges);
}

function nodeHTML(s) {
  return `<button type="button" class="tree-node ${s.status}${s.ready ? " ready" : ""}" data-skill="${s.id}" aria-pressed="${s.id === selected}">
    <span class="tree-flower">${FLOWER[s.status]}</span>
    <span class="tree-node-text"><strong>${s.name}</strong><span class="tree-node-status">${statusText(s)}</span></span>
  </button>`;
}

function ghostHTML(req, child) {
  const r = stepOf(req);
  return `<button type="button" class="tree-ghost ${r.status}" data-skill="${r.id}" data-for="${child}">
    <span class="tree-ghost-path">${pathOf(r.path).name} path</span><strong>${r.name}</strong>
  </button>`;
}

/** A name as words of letters, each letter able to rise from its word's mask (CSS --i staggers them). */
function letters(text) {
  let i = 0;
  return text.split(" ").map((w) => `<span class="ch-w">${[...w].map((c) => `<span class="ch" style="--i:${i++}">${c}</span>`).join("")}</span>`).join(" ");
}

/** What the label on a 3D skill says: the workout that trains it. */
function workLine(s) {
  const t = s.test;
  if (!t) return "Not tracked yet";
  return t.kind === "hold" ? `${t.exercise} · ${t.seconds} s · avg ${t.avg}+` : `${t.exercise} × ${t.reps} · avg ${t.avg}+`;
}
function label3d(s, { ghost, child }) {
  if (ghost) return `<button type="button" class="t3-ghost tree-ghost ${s.status}" data-skill="${s.id}" data-for="${child}">
    <span class="t3-text"><span class="t3-path">${pathOf(s.path).name} path</span><strong>${s.name}</strong></span></button>`;
  return `<button type="button" class="t3-node ${s.status}${s.ready ? " ready" : ""}" data-skill="${s.id}" aria-pressed="${s.id === selected}" aria-label="${s.name}: ${workLine(s)}, ${statusText(s)}">
    ${s.test ? `<span class="t3-pic picto" data-picto="${s.test.exercise}" data-picto-plain aria-hidden="true"></span>` : ""}
    <span class="t3-text" aria-hidden="true"><strong class="t3-name">${letters(s.name)}</strong><span class="t3-work">${workLine(s)}</span><span class="t3-status">${statusText(s)}</span></span>
  </button>`;
}

function drawTree() {
  tree3d?.destroy();
  tree3d = null;
  const host = $("#tree");
  if (want3d() && tree3dMod !== false) {
    host.innerHTML = "";
    host.className = "tree is-3d";
    resizeObs?.disconnect();
    const mount = () => {
      if (!tree3dMod) { drawTree2d(); requestAnimationFrame(drawEdges); return; }
      try {
        tree3d = tree3dMod.mountTree3d(host, { path: current, stepOf, selected, labelFor: label3d, intro: true, hold: holdTree });
        renderPictos(host);
      } catch (err) { console.warn("3D tree failed, showing the flat one:", err); tree3dMod = false; drawTree2d(); requestAnimationFrame(drawEdges); return; }
    };
    if (tree3dMod) mount();
    else { const forPath = current; load3d().then(() => { if (current === forPath && !tree3d) mount(); }); }
    wireTree();
    drawDetail();
    return;
  }
  drawTree2d();
}

function drawTree2d() {
  $("#tree").className = "tree";
  const rows = tiersOf(current);
  // Order each row by where its prerequisites sit in the row above, so lines cross less.
  const pos = {};
  rows.forEach((row, t) => {
    if (t) row.sort((a, b) => avgPos(a, pos) - avgPos(b, pos));
    row.forEach((s, i) => { pos[s.id] = (i + 0.5) / row.length; });
  });
  // Prerequisites from other paths sit in the row above the skill that needs them.
  const ghosts = rows.map(() => []);
  for (const s of current.steps) {
    for (const r of s.requires) if (stepOf(r).path !== current.id) (ghosts[s.tier - 2] ??= []).push([r, s.id]);
  }

  $("#tree").innerHTML = `
    <svg class="tree-edges" aria-hidden="true"></svg>
    ${rows.map((row, t) => `
      <div class="tree-row">
        <span class="tree-tier">T${t + 1}</span>
        <div class="tree-row-nodes">${row.map(nodeHTML).join("")}${(ghosts[t] ?? []).map(([r, c]) => ghostHTML(r, c)).join("")}</div>
      </div>`).join("")}`;

  wireTree();
  drawDetail();

  resizeObs?.disconnect();
  resizeObs = new ResizeObserver(() => drawEdges());
  resizeObs.observe($("#tree"));
}

const $$tree = (sel) => [...$("#tree").querySelectorAll(sel)];

/** Clicking a skill (flat or 3D) shows it in the panel; a prerequisite from
 *  another path opens that path's tree. */
function wireTree() {
  $("#tree").onclick = (e) => {
    const ghost = e.target.closest(".tree-ghost");
    if (ghost) { openTree(stepOf(ghost.dataset.skill).path, ghost.dataset.skill); return; }
    const node = e.target.closest("[data-skill]");
    if (!node) return;
    selected = node.dataset.skill;
    $$tree("[data-skill]").forEach((n) => n.setAttribute("aria-pressed", String(n.dataset.skill === selected)));
    tree3d?.select(selected);
    drawDetail();
    const panel = $("#tree-detail");
    growFrom(panel, node.getBoundingClientRect(), { duration: 480, items: [...panel.children] });
  };
}

/**
 * The wood: a trunk from the ground up to every starting skill, then a
 * branch from each skill's top up to every skill that needs it. Branches
 * thin out with height. Where both ends are unlocked, a small blossom sits
 * on the branch. Right after opening, everything grows in tier by tier
 * (CSS reads --t: when this piece starts, in tiers).
 */
function drawEdges() {
  const tree = $("#tree"), svg = tree.querySelector(".tree-edges");
  if (!svg || !tree.offsetParent) return;
  const box = tree.getBoundingClientRect();
  svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
  svg.replaceChildren();
  const at = (el) => el.getBoundingClientRect();
  const el = (tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return svg.appendChild(n);
  };
  const branch = (x1, y1, x2, y2, width, cls, t) => {
    const my = (y1 + y2) / 2;
    const p = el("path", { d: `M${x1} ${y1}C${x1} ${my} ${x2} ${my} ${x2} ${y2}`, class: `tree-edge ${cls}`, pathLength: 1 });
    p.style.strokeWidth = `${width}px`;
    p.style.setProperty("--t", t);
    return p;
  };

  // Ground and trunk.
  // One starting skill: the trunk runs straight up into it. Several: it
  // splits a little below them.
  const groundY = box.height - 14;
  el("line", { x1: 24, y1: groundY, x2: box.width - 24, y2: groundY, class: "tree-ground" });
  const roots = current.steps.filter((s) => s.tier === 1).map((s) => {
    const b = at(tree.querySelector(`.tree-node[data-skill="${s.id}"]`));
    return { s, x: b.left + b.width / 2 - box.left, y: b.bottom - box.top };
  });
  const midX = roots.reduce((a, r) => a + r.x, 0) / roots.length;
  if (roots.length === 1) branch(midX, groundY, midX, roots[0].y, BARK, "trunk", 0);
  else {
    const fork = Math.max(...roots.map((r) => r.y)) + 34;
    branch(midX, groundY, midX, fork, BARK, "trunk", 0);
    for (const r of roots) branch(midX, fork, r.x, r.y, BARK - 2, r.s.status === "done" ? "done" : "", 0.6);
  }

  for (const s of current.steps) {
    const child = tree.querySelector(`.tree-node[data-skill="${s.id}"]`);
    for (const r of s.requires) {
      const parent = tree.querySelector(`.tree-node[data-skill="${r}"]`) ?? tree.querySelector(`.tree-ghost[data-skill="${r}"][data-for="${s.id}"]`);
      if (!child || !parent) continue;
      const a = at(parent), b = at(child);
      const x1 = a.left + a.width / 2 - box.left, y1 = a.top - box.top;
      const x2 = b.left + b.width / 2 - box.left, y2 = b.bottom - box.top;
      const lit = stepOf(r).status === "done";
      const p = branch(x1, y1, x2, y2, Math.max(2, BARK - 2 - s.tier * 1.5),
        `${lit ? "done" : ""} ${s.status === "planned" ? "planned" : ""}`, s.tier);
      if (lit && s.status === "done") {
        const m = p.getPointAtLength(p.getTotalLength() * 0.5);
        const g = el("g", { class: "edge-bloom", transform: `translate(${m.x} ${m.y}) scale(.55)` });
        g.style.setProperty("--t", s.tier + 0.5);
        g.innerHTML = petals(5, 4.3, 6.6, "petal") + `<circle class="bloom-heart" r="3.1"/>`;
      }
    }
  }

  // Each card's flower opens once the branch under it has grown.
  for (const s of current.steps) tree.querySelector(`.tree-node[data-skill="${s.id}"]`)?.style.setProperty("--t", s.tier + 0.6);
  if (grow) {
    grow = false;
    tree.classList.remove("growing");
    void tree.offsetWidth;                          // restart the animation
    tree.classList.add("growing");
    clearTimeout(drawEdges.done);
    drawEdges.done = setTimeout(() => tree.classList.remove("growing"), 1000 * (0.42 * (Math.max(...current.steps.map((x) => x.tier)) + 2)) + 900);
  }
}

/** Two meters from your best real try: the amount (reps or seconds) and the
 *  average, each against the goal, filling in as the panel opens. */
function progressHTML(s) {
  const p = s.progress;
  if (!p) return `<p class="skill-closest small">No sets of this exercise yet. Train it once and your best try shows here.</p>`;
  const row = (label, have, need, unit, colour) => {
    const f = Math.max(0, Math.min(1, have / need));
    return `<div class="sp-row${f >= 1 ? " met" : ""}"><span class="sp-k">${label}</span><span class="sp-v">${have}<span class="dim"> / ${need}${unit}</span></span><span class="sp-bar"><i style="--f:${f.toFixed(3)};${colour ? `--c:${colour}` : ""}"></i></span></div>`;
  };
  return `<div class="skill-progress" aria-label="Your best try">
    <h3 class="label">Your best try</h3>
    ${row(p.unit === "s" ? "Held" : "Reps in one set", p.done, p.goal, p.unit === "s" ? " s" : "")}
    ${row("Average", p.avg, p.goalAvg, "", gradeColor(p.avg))}
  </div>`;
}

/** The panel for the selected skill: goal, what it needs and unlocks, your best try. */
function drawDetail() {
  const s = stepOf(selected);
  const needs = s.requires.map(stepOf);
  const unlocks = paths.flatMap((p) => p.steps).filter((x) => x.requires.includes(s.id));
  const link = (x) => `<li><button type="button" class="tree-link ${x.status}" data-go="${x.id}"><span class="skill-node mini">${ICON[x.status]}</span>${x.name}${x.path !== current.id ? ` <span class="dim">(${pathOf(x.path).name})</span>` : ""}</button></li>`;
  const tracked = !!s.test;
  const train = tracked && s.status !== "done"
    ? `<button type="button" class="btn primary" data-train="${s.test.exercise}">Train ${s.test.exercise.toLowerCase()}</button>` : "";
  const why = s.status === "locked" ? `<p class="dim small">Unlock everything under "Needs" first.</p>`
    : s.status === "planned" ? `<p class="dim small">VertexForm can't grade this one yet. It's on the tracker plan, so it will unlock from real sets once it can.</p>`
    : "";

  $("#tree-detail").innerHTML = `
    <span class="tree-detail-status ${s.status}">${statusText(s)}</span>
    <h2 class="rise-letters" aria-label="${s.name}"><span aria-hidden="true">${letters(s.name)}</span></h2>
    <p class="tree-goal">${s.goal}</p>
    ${s.status === "next" ? progressHTML(s) : ""}
    ${why}
    ${needs.length ? `<h3 class="label">Needs</h3><ul class="tree-links">${needs.map(link).join("")}</ul>` : `<h3 class="label">Needs</h3><p class="dim small">Nothing. This is a starting skill.</p>`}
    ${unlocks.length ? `<h3 class="label">Leads to</h3><ul class="tree-links">${unlocks.map(link).join("")}</ul>` : `<h3 class="label">Leads to</h3><p class="dim small">The top of this path.</p>`}
    ${train}`;

  $("#tree-detail").onclick = (e) => {
    const go = e.target.closest("[data-go]");
    if (go) {
      const x = stepOf(go.dataset.go);
      if (x.path !== current.id) { openTree(x.path, x.id); return; }
      selected = x.id;
      $$tree("[data-skill]").forEach((n) => n.setAttribute("aria-pressed", String(n.dataset.skill === selected)));
      tree3d?.select(selected);
      drawDetail();
      return;
    }
    const t = e.target.closest("[data-train]");
    if (t) onTrain(t.dataset.train);
  };
}

