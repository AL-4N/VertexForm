/**
 * hero3d.js — the homepage hero: a person doing each exercise in 3D,
 * filling the whole hero, that you can look around.
 *
 * The clips are simulated people with 3D world landmarks, scored by the
 * real engine (js/figures/scene3d.js, tools/make-rep3d.mjs). The figure is
 * paper white while a rep is under way; when the engine's rep event comes,
 * the score counts up the grade scale, the figure takes that grade's
 * colour and the coach's note is penned in beside the body part.
 *
 * Moving the pointer over the hero steers the camera a little (the scene
 * leans toward the pointer); dragging spins it, with momentum. Touch:
 * sideways drags spin it and the page still scrolls. The exercise buttons
 * switch clips (the camera glides to frame the new one); otherwise it moves
 * on to the next exercise after each clip.
 *
 * "It finds you": the first time the hero opens in a visit, the tracked
 * points pop in, then the bones grow out between them. Switching exercise
 * replays a quicker version.
 *
 * Plays only while on screen. Reduced motion: a still frame at the bottom
 * of the first rep, coloured by its score; buttons switch still frames.
 */

import { CURVE } from "../ui/ease.js";
import { sceneState } from "./scene-state.js";
import { gradeColor, gradeLetter } from "../grade.js";
import { reducedMotion } from "../ui/motion.js";
import { Scene, loadClips, frameAt, doneAt, deepestT, mixColor, clamp, smooth, POINTS, mid, add, sub, mul } from "../figures/scene3d.js";

const ORDER = ["full", "pushup", "plank", "lunge", "jack"];
const TAB_FOR = { full: "squat", half: "squat", pushup: "pushup", plank: "plank", lunge: "lunge", jack: "jack" };
const NAME = { full: "Squat", half: "Squat", pushup: "Push-up", plank: "Plank", lunge: "Lunge", jack: "Jumping jack" };
// The coach's note after each graded rep (the demo reps are good ones), and
// the body part the arrow points at ("other" = the leg the readout doesn't measure).
const NOTES = {
  full:   ["Thighs about parallel", "hip"],
  half:   ["Hips stopped above the knees", "hip"],     // the half-squat clip: the one fix note
  pushup: ["Elbows at 90°", "el"],
  plank:  ["One straight line, shoulders to ankles", "hip"],
  lunge:  ["Back knee nearly down", "kn", "other"],
  jack:   ["Hands all the way up", "wr"],
};
const PAPER = "#eef1fb";
const BASE = { yaw: 32, pitch: 12 };

/** Where to point the camera and how far back to stand so the whole clip fits. */
function framing(clip) {
  let x0 = Infinity, x1 = -Infinity, y1 = 0, z0 = Infinity, z1 = -Infinity;
  for (const f of clip.frames) for (const k in f) {
    const [x, y, z] = f[k];
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y1 = Math.max(y1, y); z0 = Math.min(z0, z); z1 = Math.max(z1, z);
  }
  const extent = Math.max(y1, x1 - x0, z1 - z0);
  return { target: [(x0 + x1) / 2, Math.max(0.35, y1 * 0.45), (z0 + z1) / 2], dist: Math.max(3.4, extent * 2.15) };
}

/** Set a text node's text if it changed, in place (no new node for the page to restyle). */
const setText = (node, v) => { if (node.data !== v) node.data = v; };

export async function mountHero3d(root) {
  const canvas = root.querySelector(".hero-canvas");
  const hero = root.closest(".hero") ?? root;
  const card = Object.fromEntries([...hero.querySelectorAll("[data-r]")].map((n) => [n.dataset.r, n]));
  const tabs = [...hero.querySelectorAll("[data-ex]")];
  const view = hero.querySelector("[data-hero-view]");
  const orbit = hero.querySelector("[data-hero-orbit]");

  let clips;
  try { clips = await loadClips(); }
  catch { return; }                                         // the static figure stays
  hero.classList.add("hero-3d");

  const reduced = reducedMotion();
  const wide = () => matchMedia("(min-width: 1000px)").matches;
  const scene = new Scene(canvas, { at: [0.5, 0.5], zoom: 1.0, ring: 0.8, maxDpr: 1.25 });
  // The body in real 3D (Three.js, figures/figure-gl.js) where WebGL works:
  // the floor stays on this canvas, the lit body goes on a WebGL canvas
  // above it, and the marks (points, protractor, notes) on a third canvas
  // on top, all through the same camera. Until it loads, or without WebGL,
  // the flat-shaded 2D figure draws instead.
  let gl = null, marks = scene;
  import("../figures/figure-gl.js").then(({ GLFigure }) => {
    const glCanvas = document.createElement("canvas"), top = document.createElement("canvas");
    glCanvas.className = top.className = "hero-layer";
    glCanvas.setAttribute("aria-hidden", "true"); top.setAttribute("aria-hidden", "true");
    canvas.after(glCanvas, top);
    gl = new GLFigure(glCanvas, { stage: !reduced });
    marks = new Scene(top, { ring: 0.8, maxDpr: 1.25 });
    hero.classList.add("hero-gl");
    if (reduced) draw();
  }).catch(() => { /* no WebGL: keep the 2D figure */ });
  const st = {
    id: "full", t: 0, last: 0, raf: 0, visible: true, pinned: false,
    yaw: BASE.yaw, pitch: BASE.pitch, aimYaw: 0, aimPitch: 0, spin: 0, vSpin: 0, drag: null,
    target: null, dist: 3.7, intro: null, colour: PAPER, from: PAPER, flood: 1, done: -1,
    count: null,
  };
  const frames = Object.fromEntries([...ORDER, "half"].filter((id) => clips[id]).map((id) => [id, framing(clips[id])]));
  Object.assign(st, { target: frames.full.target.slice(), dist: frames.full.dist });

  /* ── Readout ────────────────────────────────────────── */
  function readout(clip, P, n, a3) {
    // The big word: the exercise, rolling up into place when it changes.
    if (card.name.textContent !== NAME[st.id]) {
      card.name.textContent = NAME[st.id];
      if (!reduced) card.name.animate([{ transform: "translateY(105%)" }, { transform: "none" }], { duration: 750, easing: CURVE.outCubic });
    }
    const rows = [[clip.measure.label, `${Math.round(a3)}°`]];
    if (clip.kind === "hold") rows.push(["Held", `${Math.floor(st.t / 1000)} s`]);
    else rows.push(["Rep", `${Math.min(n + (reduced ? 1 : 2), clip.reps.length)} of ${clip.reps.length}`]);   // the rep under way (the still: the graded one)
    // The rows are built when their labels change; after that only a value's
    // text changes (rebuilding the list every frame cost a style, layout and
    // paint pass each frame the hero was on screen).
    const key = rows.map((r) => r[0]).join("|");
    if (card.rowsKey !== key) {
      card.rowsKey = key;
      card.rows.innerHTML = rows.map(([l]) => `<div><dt>${l}</dt><dd> </dd></div>`).join("");
      card.vals = [...card.rows.querySelectorAll("dd")].map((dd) => dd.firstChild);
    }
    rows.forEach(([, v], i) => setText(card.vals[i], v));
  }
  function showScore(score, animate) {
    st.count?.();
    const set = (v) => {
      const s = Math.round(v);
      card.score.textContent = String(s);
      card.score.classList.remove("waiting");
      card.letter.textContent = gradeLetter(s);
      card.score.style.color = gradeColor(s);
      card.marker.style.left = `${clamp(s, 0, 100)}%`;
    };
    if (!animate) { set(score); return; }
    // Count up the scale: the number climbs from 0 through each grade colour.
    let start = 0;
    const step = (now) => {
      start ||= now;
      const k = clamp((now - start) / 650, 0, 1);
      set(score * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf2 = requestAnimationFrame(step);
    };
    let raf2 = requestAnimationFrame(step);
    st.count = () => cancelAnimationFrame(raf2);
  }
  function clearScore() {
    st.count?.();
    card.score.textContent = "–";
    card.score.classList.add("waiting");
    card.letter.textContent = "";
    card.score.style.color = "var(--text-faint)";      // waiting for the next rep's grade, not a score
    card.marker.style.left = "0%";
  }

  /* ── Draw ───────────────────────────────────────────── */
  function draw(now = performance.now()) {
    if (scene.fit()) { scene.at = wide() ? [0.55, 0.45] : [0.5, 0.54]; scene.zoom = wide() ? 0.78 : 1.45; }   // wide: the middle of the instrument, clear of the headline
    const clip = clips[st.id];
    Object.assign(scene, { target: st.target, dist: st.dist });
    if (marks !== scene) { marks.fit(); Object.assign(marks, { at: scene.at, zoom: scene.zoom, target: st.target, dist: st.dist }); }
    // Diving into the hero (scenes.js): the camera swings round the figure as it goes.
    const turn = sceneState.heroTurn, swing = turn * turn * (3 - 2 * turn);
    const cam = scene.camera(st.yaw + st.aimYaw + st.spin + swing * 160, clamp(st.pitch + st.aimPitch + swing * 22, 2, 60));
    const P = frameAt(clip, st.t);
    // Where the figure stands on screen, for the intro's handover (boot.js).
    sceneState.heroFigure = () => {
      const r = scene.canvas.getBoundingClientRect();
      const ys = ["nose", "anL", "anR", "toL", "toR"].filter((k) => P[k]).map((k) => scene.proj(cam, P[k]));
      const head = scene.proj(cam, P.nose ?? P.earL);
      return { x: r.left + (ys.reduce((a, q) => a + q[0], 0) / ys.length), top: r.top + head[1] - 0.06 * (Math.max(...ys.map((q) => q[1])) - head[1]), bottom: r.top + Math.max(...ys.map((q) => q[1])) };
    };
    // Every joint on screen, and the head's ring (placed as glow.js places it),
    // for the intro's figure to turn into this one, joint for joint (boot.js).
    sceneState.heroJoints = () => {
      const r = scene.canvas.getBoundingClientRect(), out = {};
      for (const k of POINTS) if (P[k]) { const q = scene.proj(cam, P[k]); out[k] = [r.left + q[0], r.top + q[1]]; }
      const ears = mid(P.earL, P.earR), headC = add(ears, mul(sub(P.nose, ears), 0.3));
      const c = scene.proj(cam, headC), e = scene.proj(cam, add(headC, mul(cam.r, 0.1)));
      out.head = [r.left + c[0], r.top + c[1], Math.hypot(e[0] - c[0], e[1] - c[1])];
      out.colour = st.colour;
      return out;
    };
    // The reduced-motion still sits at the bottom of rep 1 and shows that rep's score.
    const n = reduced ? 0 : doneAt(clip, st.t);

    // A new graded rep: flood its colour in, count the score up, pen the note.
    if (n !== st.done) {
      st.done = n;
      if (n >= 0) {
        st.from = st.colour; st.flood = 0;
        showScore(clip.reps[n].score, !reduced);
      } else { st.from = st.colour; st.flood = 0; clearScore(); }
    }
    const goal = n >= 0 ? gradeColor(clip.reps[n].score) : PAPER;
    const colour = mixColor(st.from, goal, st.flood);
    if (colour !== st.colour) document.dispatchEvent(new CustomEvent("vf:live", { detail: colour }));   // the atmosphere lights to match
    if (colour !== st.liveSet) { st.liveSet = colour; hero.style.setProperty("--hero-live", colour); }   // only on a change: it restyles the whole hero
    st.colour = colour;

    // The intro: points, then bones.
    let dots = 1, grow = 1;
    if (st.intro) {
      const e = now - st.intro.at, { pts, bones } = st.intro;
      dots = clamp(e / pts, 0, 1);
      grow = smooth(pts * 0.75, pts * 0.75 + bones, e);
      if (e > pts * 0.75 + bones) st.intro = null;
    }

    // With the WebGL body, this canvas only holds the floor: repaint it only
    // when the camera has actually moved (most frames it hasn't).
    const camKey = gl ? [st.yaw + st.aimYaw + st.spin + swing * 160, st.pitch + st.aimPitch + swing * 22, st.dist, ...st.target, scene.w, scene.h].map((v) => v.toFixed(2)).join() : null;
    if (!gl || camKey !== st.floorKey) {
      st.floorKey = camKey;
      scene.begin();
      scene.floor(cam, { size: 9 });
    }
    if (gl) {
      gl.render(scene, cam, P, st.colour, { grow, frames: clip.frames });
      marks.begin();
      if (grow < 1) marks.points(cam, P, dots);
    } else scene.figure(cam, P, st.colour, { grow, dots });
    const [a, b, c] = clip.measure.joints(clip.side).map((k) => P[k]);
    const a3 = marks.angle(cam, a, b, c, { alpha: grow >= 1 ? 1 : 0 });

    // The note: penned in after a graded rep, gone before the next one ends.
    if (n >= 0 && grow >= 1) {
      const since = st.t - clip.reps[n].t;
      const [text, joint, which] = NOTES[st.id];
      const s = which === "other" ? (clip.side === "L" ? "R" : "L") : clip.side;
      // Named for its rep: it's the verdict on the rep just finished, shown
      // while the figure stands back up, so it mustn't read as describing the pose.
      const say = clip.kind === "hold" ? text : `Rep ${n + 1}: ${text[0].toLowerCase()}${text.slice(1)}`;
      if (since >= 0 && since < 2200) marks.note(cam, P[joint + s], say, { write: reduced ? 1 : clamp(since / 900, 0, 1), side: wide() ? -1 : 1, good: clip.reps[n].score >= 90 });
    }

    readout(clip, P, n, a3);
    const look = st.yaw + st.aimYaw + st.spin;
    if (view) {
      const yaw = (((look % 360) + 540) % 360) - 180;
      setText(view.firstChild ?? view.appendChild(document.createTextNode("")), `VIEW ${yaw.toFixed(1)}°`);
    }
    if (orbit) orbit.style.transform = `rotate(${(-look).toFixed(2)}deg)`;   // the orbit turns with the camera
  }

  /* ── Loop ───────────────────────────────────────────── */
  function tick(now) {
    st.raf = 0;
    const dt = st.last ? Math.min(50, now - st.last) : 16;
    st.last = now;
    const clip = clips[st.id];
    st.t += dt;
    if (st.t >= clip.dur) {
      st.t = 0; st.done = -2;
      if (!st.pinned) { select(ORDER[(ORDER.indexOf(st.id) + 1) % ORDER.length], false); }
    }
    // Ease toward the pointer, the new clip's framing, and the flooding colour.
    const k = 1 - Math.pow(0.004, dt / 1000);
    const g = frames[st.id];
    st.target = st.target.map((v, i) => v + (g.target[i] - v) * k);
    st.dist += (g.dist - st.dist) * k;
    st.aimYaw += ((st.aim?.[0] ?? 0) - st.aimYaw) * k;
    st.aimPitch += ((st.aim?.[1] ?? 0) - st.aimPitch) * k;
    st.flood = Math.min(1, st.flood + dt / 450);
    if (!st.drag && Math.abs(st.vSpin) > 0.002) {
      st.spin += st.vSpin * dt;
      st.vSpin *= Math.pow(0.004, dt / 1000);
    }
    draw(now);
    if (st.visible && !document.hidden) want();
    else st.last = 0;
  }
  function want() { if (!st.raf && !reduced) st.raf = requestAnimationFrame(tick); }

  /* ── Exercises ──────────────────────────────────────── */
  function select(id, byUser) {
    st.id = id;
    st.t = 0; st.done = -2;
    if (byUser) st.pinned = true;
    // Picking an exercise whips the camera round about 100° and lets it
    // coast to a stop while the new figure is found and drawn.
    if (byUser && !reduced) st.vSpin = 0.55;
    tabs.forEach((t) => t.setAttribute("aria-selected", String(t.dataset.ex === TAB_FOR[id])));
    // The squat's full / half switch: shown only on the squat.
    if (depth) {
      depth.hidden = TAB_FOR[id] !== "squat";
      depth.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.depth === id)));
    }
    if (reduced) {
      // A still: the bottom of the first rep, in that rep's colour.
      const clip = clips[id];
      Object.assign(st, frames[id]);
      st.target = frames[id].target.slice();
      st.t = clip.kind === "hold" ? clip.reps[0].t : deepestT(clip, 0);
      st.colour = st.from = gradeColor(clip.reps[0].score); st.flood = 1; st.done = 0;
      showScore(clip.reps[0].score, false);
      draw();
      return;
    }
    st.intro = { at: performance.now(), pts: 320, bones: 380 };
    st.colour = st.from = PAPER; st.flood = 1;
    clearScore();
  }
  tabs.forEach((t) => t.addEventListener("click", () => select(ORDER.find((id) => TAB_FOR[id] === t.dataset.ex), true)));
  // Full or half squat: the same engine grading a half rep (the score drops into the 70s, coral).
  const depth = hero.querySelector("[data-hero-depth]");
  if (depth && clips.half) {
    depth.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-depth]");
      if (b && b.dataset.depth !== st.id) select(b.dataset.depth, true);
    });
  } else depth?.remove();
  hero.addEventListener("keydown", (e) => {
    const i = tabs.indexOf(document.activeElement);
    if (i < 0 || (e.key !== "ArrowRight" && e.key !== "ArrowLeft")) return;
    const j = (i + (e.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
    tabs[j].focus(); tabs[j].click();
    e.preventDefault();
  });

  /* ── Looking around ─────────────────────────────────── */
  if (!reduced) {
    hero.addEventListener("pointermove", (e) => {
      if (e.pointerType !== "mouse" || st.drag) return;
      const r = hero.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      st.aim = [-x * 50, -y * 16];
    });
    hero.addEventListener("pointerleave", () => { st.aim = [0, 0]; });
    canvas.addEventListener("pointerdown", (e) => {
      st.drag = { x: e.clientX, t: e.timeStamp };
      st.vSpin = 0;
      canvas.setPointerCapture(e.pointerId);
      hero.classList.add("dragging");
    });
    canvas.addEventListener("pointermove", (e) => {
      const d = st.drag;
      if (!d) return;
      const dx = e.clientX - d.x, dt = Math.max(1, e.timeStamp - d.t);
      st.spin -= dx * 0.4;
      st.vSpin = ((-dx * 0.4) / dt) * 0.6 + st.vSpin * 0.4;
      d.x = e.clientX; d.t = e.timeStamp;
    });
    const end = (e) => {
      if (!st.drag) return;
      if (e.timeStamp - st.drag.t > 80) st.vSpin = 0;
      st.drag = null;
      hero.classList.remove("dragging");
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener("dblclick", () => { st.spin = 0; st.vSpin = 0; });
  }

  new ResizeObserver(() => { if (reduced) draw(); }).observe(canvas);
  new IntersectionObserver(([e]) => { st.visible = e.isIntersecting; if (st.visible) want(); }, { threshold: 0.02 }).observe(hero);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) want(); });

  select("full", false);
  if (!reduced) {
    // The full "it finds you" only on the first view of the visit.
    let first = true;
    try { first = !sessionStorage.getItem("vf-intro-seen"); sessionStorage.setItem("vf-intro-seen", "1"); } catch { /* storage blocked: play it */ }
    st.intro = first ? { at: performance.now() + 150, pts: 700, bones: 650 } : { at: performance.now(), pts: 300, bones: 350 };
    // Behind the calibration intro (boot.js): wait, drawing nothing, until it opens.
    if (document.documentElement.classList.contains("booting")) {
      st.intro.at = Infinity;
      // The intro's figure glides into this one and dissolves (boot.js): assemble
      // quickly, under it, as it lands, rather than finding the body all over again.
      document.addEventListener("vf:booted", () => { Object.assign(st.intro, { at: performance.now() + 860, pts: 60, bones: 300 }); }, { once: true });
    }
  }
  hero.classList.add("ready");
  want();
}
