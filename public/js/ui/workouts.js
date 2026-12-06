/**
 * workouts.js — the Workouts screen: saved routines (up to 3) and the
 * builder. Starting a routine hands it to main.js, which runs it.
 */

import { EXERCISES } from "../config.js";
import { store, save } from "../storage.js";
import { unlockRoutine } from "../skills.js";
import {
  MAX_ROUTINES, MAX_STEPS, unitFor, normalizeStep, saveRoutine, deleteRoutine, validateRoutine, describeStep,
} from "../circuit.js";
import { $, $$, toast, confirmAction } from "./components.js";
import { slide, EASE, reducedMotion } from "./motion.js";
import { renderPictos } from "../figures/pictos.js";
import { disintegrate } from "./vanish.js";
import { CURVE } from "./ease.js";

const DEFAULT_STEPS = [
  { exercise: "Squat", amount: 10 },
  { exercise: "Push-up", amount: 8 },
  { exercise: "Plank", amount: 30 },
];

let draft = { name: "", rest: 60, steps: DEFAULT_STEPS.map(normalizeStep) };
let onStart = () => {};

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/** Wire the screen once. `start(routine)` runs a routine. */
export function wireWorkouts(start) {
  onStart = start;
  $("#add-step").addEventListener("click", () => {
    readForm();
    if (draft.steps.length >= MAX_STEPS) { showError(`A routine can have up to ${MAX_STEPS} exercises.`); return; }
    draft.steps.push(normalizeStep({ exercise: "Squat", amount: 10 }));
    renderSteps();
    slide($$("#step-list .step").at(-1), { from: [-40, 0], to: [0, 0], opacity: [0, 1], duration: 360, ease: EASE.outBack });
    $$("#step-list select").at(-1)?.focus();
  });
  // One step per nearest unlock, at its goal amount: a set in this workout can unlock it.
  $("#plan-unlocks").addEventListener("click", () => {
    const plan = unlockRoutine(store.sessions, store.skills);
    if (!plan.length) { toast("Every tracked skill is unlocked."); return; }
    draft = { name: "Next unlocks", rest: draft.rest, steps: plan.map(({ exercise, amount }) => normalizeStep({ exercise, amount })) };
    renderBuilder();
    buildIn(plan).then(() => toast(`Planned for ${plan.map((p) => p.skill).join(", ")}.`));
  });
  $("#routine-rest").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-val]");
    if (!b) return;
    draft.rest = Number(b.dataset.val);
    renderRest();
  });
  $("#step-list").addEventListener("click", (e) => {
    const b = e.target.closest("button[data-remove]");
    if (!b) return;
    readForm();
    draft.steps.splice(Number(b.dataset.remove), 1);
    renderSteps();
  });
  $("#step-list").addEventListener("input", (e) => { if (e.target.matches("input")) { readForm(); renderTotal(); } });
  $("#step-list").addEventListener("change", (e) => {
    if (e.target.matches("select")) { readForm(); renderSteps(); }   // unit may change (plank = seconds)
  });
  $("#routine-save").addEventListener("click", () => {
    readForm();
    const { list, error } = saveRoutine(store.routines ?? [], draft);
    if (error) { showError(error); return; }
    store.routines = list;
    save();
    showError("");
    toast(`Saved "${draft.name.trim()}"`);
    renderRoutines();
    const saved = $$("#routine-list .routine").find((r) => r.querySelector("strong")?.textContent === draft.name.trim());
    slide(saved, { from: [-50, 0], to: [0, 0], opacity: [0, 1], duration: 420, ease: EASE.outBack });
  });
  $("#routine-start").addEventListener("click", () => {
    readForm();
    const name = draft.name.trim() || "Quick workout";
    const v = validateRoutine({ ...draft, name });
    if (!v.ok) { showError(v.error); return; }
    showError("");
    onStart({ ...draft, name, steps: draft.steps.map(normalizeStep) });
  });
  $("#routine-list").addEventListener("click", async (e) => {
    const b = e.target.closest("button[data-act]");
    if (!b) return;
    const r = (store.routines ?? [])[Number(b.dataset.i)];
    if (!r) return;
    if (b.dataset.act === "start") onStart(r);
    else if (b.dataset.act === "edit") { draft = structuredClone(r); renderBuilder(); $("#routine-name").focus(); }
    else if (b.dataset.act === "delete" && (await confirmAction(`Delete the routine "${r.name}"?`, { yes: "Delete routine", danger: true }))) {
      await disintegrate(b.closest(".routine"));      // gone for good: it comes apart into dust (vanish.js)
      store.routines = deleteRoutine(store.routines, r.name);
      save();
      renderRoutines();
    }
  });
}

export function renderWorkouts() {
  renderRoutines();
  renderBuilder();
}

function renderRoutines() {
  const list = store.routines ?? [];
  $("#routine-count").textContent = `(${list.length} of ${MAX_ROUTINES})`;
  $("#routine-list").innerHTML = list.length
    ? list.map((r, i) => `
      <div class="routine">
        <div>
          <strong>${esc(r.name)}</strong>
          <p class="dim">${r.steps.map((s) => esc(describeStep(s))).join(" · ")}${r.rest ? ` · ${r.rest}&nbsp;s rest` : ""}</p>
        </div>
        <div class="routine-actions">
          <button class="btn primary" data-act="start" data-i="${i}">Start</button>
          <button class="btn ghost" data-act="edit" data-i="${i}">Edit</button>
          <button class="btn ghost" data-act="delete" data-i="${i}" aria-label="Delete ${esc(r.name)}">Delete</button>
        </div>
      </div>`).join("")
    : `<p class="dim">No saved routines yet. Build one with the builder: pick exercises, reps (or seconds for holds like the plank) and the rest between them.</p>`;
}

function renderBuilder() {
  $("#routine-name").value = draft.name;
  renderSteps();
  renderRest();
}

function renderSteps() {
  $("#step-list").innerHTML = draft.steps.map((s, i) => `
    <li class="step">
      <label class="sr-only" for="step-ex-${i}">Exercise ${i + 1}</label>
      <span class="step-pic picto" data-picto="${esc(s.exercise)}" data-picto-plain aria-hidden="true"></span>
      <select id="step-ex-${i}" class="text-input">
        ${EXERCISES.map((e) => `<option${e === s.exercise ? " selected" : ""}>${e}</option>`).join("")}
      </select>
      <label class="sr-only" for="step-n-${i}">${unitFor(s.exercise)}</label>
      <input id="step-n-${i}" class="text-input num" type="number" inputmode="numeric" min="1" value="${s.amount}" />
      <span class="dim step-unit">${unitFor(s.exercise)}</span>
      <button type="button" class="btn ghost" data-remove="${i}" aria-label="Remove ${esc(s.exercise)}" ${draft.steps.length <= 1 ? "disabled" : ""}>Remove</button>
    </li>`).join("");
  renderPictos($("#step-list"));
  renderTotal();
}

/** The routine in totals, from the builder as it stands: "3 exercises · 18 reps · 30 s held · 2 rests of 60 s". */
function renderTotal(steps = draft.steps) {
  const n = steps.length;
  const sum = (unit) => steps.filter((s) => unitFor(s.exercise) === unit).reduce((a, s) => a + (Number(s.amount) || 0), 0);
  const reps = sum("reps"), secs = sum("seconds"), rests = draft.rest && n > 1 ? n - 1 : 0;
  if (!n) { $("#step-total").textContent = ""; return; }
  const rest = draft.rest >= 120 ? `${draft.rest / 60}\u00a0min` : `${draft.rest}\u00a0s`;
  $("#step-total").textContent = [
    `${n} exercise${n === 1 ? "" : "s"}`,
    reps ? `${reps}\u00a0reps` : "",
    secs ? `${secs}\u00a0s held` : "",
    rests ? `${rests} rest${rests === 1 ? "" : "s"} of ${rest}` : n > 1 ? "no rest" : "",
  ].filter(Boolean).join(" · ");
}

function renderRest() {
  $$("#routine-rest button").forEach((b) => {
    const on = Number(b.dataset.val) === draft.rest;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", String(on));
  });
  renderTotal();
}

/** Pull the form's values into the draft (amounts normalised to their unit's limits). */
function readForm() {
  draft.name = $("#routine-name").value;
  draft.steps = $$("#step-list .step").map((li, i) => {
    const exercise = li.querySelector("select").value;
    const was = draft.steps[i];
    let amount = Number(li.querySelector("input").value);
    // Switched between reps and a hold: start from that unit's usual amount.
    if (was && unitFor(was.exercise) !== unitFor(exercise)) amount = unitFor(exercise) === "seconds" ? 30 : 10;
    return normalizeStep({ exercise, amount });
  });
}

/**
 * "Plan my next unlocks" writes the routine in front of you, the way you'd
 * fill it in by hand: the name types itself, then each step is written in
 * turn (its row opens from the left, its figure draws, its amount counts
 * up, the totals grow as it lands) under a mono line saying which skill
 * that step is for. All of it is the real plan (skills.js unlockRoutine).
 * Any click or key finishes it at once. Reduced motion: it's just there.
 */
let building = null;
function buildIn(plan) {
  building?.finish();
  if (reducedMotion()) return Promise.resolve();
  const rows = $$("#step-list .step"), name = $("#routine-name"), full = draft.name;
  const status = document.createElement("p");
  status.className = "plan-status";
  status.setAttribute("aria-hidden", "true");     // the toast at the end says it for screen readers
  $("#step-list").before(status);
  const timers = [], anims = [];
  const at = (ms, fn) => timers.push(setTimeout(fn, ms));
  let finished = false, resolve;
  const done = new Promise((r) => { resolve = r; });
  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    anims.forEach((a) => a.cancel());
    name.value = full;
    rows.forEach((row, k) => { parts(row).forEach((c) => { c.style.opacity = ""; }); row.querySelector("input").value = draft.steps[k].amount; });
    renderTotal();
    status.remove();
    removeEventListener("pointerdown", finish, true); removeEventListener("keydown", finish, true);
    building = null;
    resolve();
  };
  building = { finish };
  setTimeout(() => { addEventListener("pointerdown", finish, true); addEventListener("keydown", finish, true); }, 0);

  const parts = (row) => [...row.children].filter((c) => !c.classList.contains("sr-only"));
  rows.forEach((row) => parts(row).forEach((c) => { c.style.opacity = "0"; }));
  name.value = "";
  renderTotal([]);
  [...full].forEach((_, i) => at(i * 40, () => { name.value = full.slice(0, i + 1); }));
  let t = full.length * 40 + 200;
  rows.forEach((row, k) => {
    const { exercise, skill } = plan[k], amount = draft.steps[k].amount, input = row.querySelector("input");
    at(t, () => {
      status.textContent = `Step ${k + 1} of ${rows.length} · ${exercise} × ${amount} ${unitFor(exercise)} · for ${skill}`;
      input.value = 0;
      // Written across the row: each piece wipes in from the left, a beat after the one before.
      parts(row).forEach((c, j) => {
        c.style.opacity = "";
        anims.push(c.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: 300, delay: j * 70, easing: CURVE.outCubic, fill: "backwards" }));
      });
      row.querySelectorAll(".step-pic polyline").forEach((l, j) => {
        const len = l.getTotalLength?.() ?? 120;
        anims.push(l.animate([{ strokeDasharray: `${len}`, strokeDashoffset: len }, { strokeDasharray: `${len}`, strokeDashoffset: 0 }],
          { duration: 420, delay: 120 + j * 60, easing: CURVE.outQuart, fill: "backwards" }));
      });
      const t0 = performance.now();
      const count = (now) => {
        if (finished) return;
        const u = Math.min(1, (now - t0) / 520);
        input.value = Math.round(amount * (1 - (1 - u) ** 3));
        if (u < 1) requestAnimationFrame(count);
        else renderTotal(draft.steps.slice(0, k + 1));
      };
      requestAnimationFrame(count);
    });
    t += 620;
  });
  at(t + 200, () => { status.textContent = `Planned · ${plan.map((p) => p.skill).join(" · ")}`; });
  at(t + 1600, finish);
  return done;
}

function showError(msg) {
  $("#builder-error").textContent = msg;
}
