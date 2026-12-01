/**
 * main.js — app entry point and screen router.
 *
 * Flow:  menu → mode (+ setup options) → live session → results → (rest → next set) → menu
 *        menu → workouts → circuit: [live → rest] × steps → workout summary
 */

import { EXERCISE_META, DEMO_TIPS, EXERCISES } from "./config.js";
import { REGISTRY } from "./exercises/index.js";
import { speech } from "./voice.js";
import { cfg as settingsCfg, wireSettings, setCfg, onSetting } from "./ui/settings.js";
import { $, $$, showScreen, toast } from "./ui/components.js";
import { renderMenu, addSessionEntry } from "./ui/menu.js";
import { runLive, stopLive, switchCamera, togglePause, toggleMute, toggleFullscreen, flipCamera } from "./ui/live.js";
import { refreshCameraPickers, onCameraPicked } from "./ui/camera-picker.js";
import { renderResults } from "./ui/results.js";
import { renderStats, wireStatsReset } from "./ui/stats.js";
import { renderSkills, openTree } from "./ui/skills.js";
import { openReplays, wireReplays } from "./ui/replay.js";
import { purgeExpired } from "./replay-store.js";
import { wireWorkouts, renderWorkouts } from "./ui/workouts.js";
import { showRest, stopRest } from "./ui/rest-screen.js";
import { showOnboarding } from "./ui/onboarding.js";
import { startPreview, stopPreview, previewRunning } from "./ui/camera-preview.js";
import { CircuitRunner, stepSession, describeStep } from "./circuit.js";
import { gradeVar } from "./geometry.js";
import { SYSTEM } from "./coaching.js";
import { morphInto } from "./ui/flair.js";
import { registerServiceWorker } from "./pwa.js";
import { mountHoverFill } from "./ui/hover-fill.js";
import { mountPageTransitions } from "./page-transition.js";
import { saveScoreCard } from "./ui/sharecard.js";
import { mountLoop } from "./figures/loop.js";
import { BY_NAME } from "./figures/pictos.js";

/* ── Settings (js/ui/settings.js keeps them and their controls in sync) ── */
const cfg = settingsCfg;

let currentExercise = null;
let lastResults = null;
let stopDemo = () => {};
let circuit = null;              // the running workout (CircuitRunner), if any

/* ── Boot ───────────────────────────────────────────────── */

// The menu waits for its two fonts (at most 1 s) behind a skeleton, so its
// text never jumps from a fallback font to the real one.
const fontsIn = Promise.race([
  Promise.all(["700 1em Unbounded", "400 1em 'Instrument Sans'"].map((f) => document.fonts?.load(f))).catch(() => {}),
  new Promise((r) => setTimeout(r, 1000)),
]);

function boot() {
  mountPageTransitions();
  purgeExpired().catch(() => {});     // unsaved rep replays past their 7 days go for good
  wireSettings();
  mountHoverFill();
  fontsIn.then(() => {
    renderMenu(openMode);
    document.documentElement.classList.remove("vf-loading");
    // The exercise library's Train links (app.html#train-squat etc.) open that exercise's setup.
    const train = location.hash.match(/^#train-([\w-]+)$/);
    const name = train && Object.keys(BY_NAME).find((n) => BY_NAME[n] === train[1]);
    if (name) { openMode(name); history.replaceState(null, "", location.pathname + location.search); }
  });
  wireNav();
  // The homepage's Settings link (app.html#settings) opens straight on Settings.
  if (location.hash === "#settings") {
    $("#btn-settings").click();
    history.replaceState(null, "", location.pathname + location.search);
  }
  // The homepage's skill path cards (app.html#tree-push etc.) open on that tree.
  const tree = location.hash.match(/^#tree-(\w+)$/);
  if (tree && ["push", "pull", "legs", "core", "cardio"].includes(tree[1])) {
    renderSkills(openMode);
    openTree(tree[1], null, { grow: false });
    history.replaceState(null, "", location.pathname + location.search);
  }
  wireStatsReset(() => renderMenu(openMode));
  wireCamera();
  wireWorkouts(startCircuit);

  if (!window.isSecureContext) {
    toast("Camera needs HTTPS. Use a local server or your published site.");
  }
  // First visit: three quick setup tips (re-openable from Settings).
  if (!cfg.onboarded) showOnboarding(() => setCfg("onboarded", true));

  // ?debug: hooks for troubleshooting and the browser tests (tests/e2e).
  if (new URLSearchParams(location.search).has("debug")) {
    window.__vf = {
      cfg,
      showResults(r) { lastResults = r; currentExercise = r.exercise; renderResults(r); showScreen("results"); },
    };
  }
}

/* ── Navigation ─────────────────────────────────────────── */

function wireNav() {
  $$("[data-back]").forEach((btn) =>
    btn.addEventListener("click", () => {
      const to = btn.dataset.back;
      stopPreview();
      if (to === "menu") { stopDemo(); renderMenu(openMode); }
      showScreen(to, { dir: "back" });
    }));

  document.addEventListener("visibilitychange", () => { if (document.hidden) stopPreview(); });
  $("#btn-workouts").addEventListener("click", () => {
    renderWorkouts();
    showScreen("workouts");
  });
  $("#btn-onboarding").addEventListener("click", () => showOnboarding(() => setCfg("onboarded", true)));
  $("#btn-rest").addEventListener("click", () => {
    if (!lastResults) return;
    const ex = lastResults.exercise;
    showRest({
      seconds: cfg.restSeconds, next: lastResults.isHold ? `${ex}, ${cfg.setReps * 6} s` : `${ex} × ${lastResults.repCount}`, nextExercise: ex,
      onGo: () => startSession(cfg.mode), onEnd: () => showScreen("results", { dir: "back" }),
    });
  });

  wireReplays();
  $("#btn-replays").addEventListener("click", () => openReplays("stats"));
  $("#btn-replays-from-results").addEventListener("click", () => openReplays("results"));

  $("#btn-skills").addEventListener("click", () => {
    renderSkills(openMode);
    showScreen("skills");
  });

  $("#btn-stats").addEventListener("click", () => {
    renderStats();
    showScreen("stats");
  });

  $("#btn-settings").addEventListener("click", () => {
    refreshCameraPickers();
    showScreen("settings");
  });
  $("#btn-test-voice").addEventListener("click", () => {
    if (!cfg.voice) { toast("The voice is off"); return; }
    speech.say([92, SYSTEM.sample], { interrupt: true, priority: 5 });
  });

  $("#mode-practice").addEventListener("click", () => startSession("practice"));
  $("#mode-set").addEventListener("click", () => startSession("set"));

  $("#pose-retry").addEventListener("click", () => startSession(cfg.mode));

  $("#live-back").addEventListener("click", goBackFromLive);
  wireLiveControls();

  $("#btn-share").addEventListener("click", async () => {
    if (!lastResults) return;
    try { await saveScoreCard(lastResults); toast("Score card saved to your downloads"); }
    catch { toast("Couldn't make the image in this browser"); }
  });

  $("#btn-again").addEventListener("click", () => {
    if (currentExercise) startSession(cfg.mode);
  });
}

/** Back from the live screen: the camera goes off at once, whatever was happening. */
function goBackFromLive() {
  stopLive();
  if (circuit) { endCircuit(); return; }
  showScreen("mode", { dir: "back" });
}

/* ── Live screen controls ───────────────────────────────── */

function wireLiveControls() {
  $("#live-pause").addEventListener("click", () => togglePause());
  $("#paused-resume").addEventListener("click", () => togglePause(false));
  $("#live-mute").addEventListener("click", toggleMute);
  $("#live-mirror").addEventListener("click", () => setCfg("mirror", !cfg.mirror));
  $("#live-gym").addEventListener("click", () => setCfg("gymMode", !cfg.gymMode));
  $("#live-full").addEventListener("click", toggleFullscreen);
  $("#live-flip").addEventListener("click", () => {
    const next = cfg.facing === "environment" ? "user" : "environment";
    setCfg("facing", next);
    if (cfg.mirror === (next === "environment")) setCfg("mirror", next !== "environment");   // a back camera isn't a mirror
    flipCamera(next);
  });

  const reflect = () => {
    $("#screen-live .stage").classList.toggle("gym", !!cfg.gymMode);
    $("#live-gym").setAttribute("aria-pressed", String(!!cfg.gymMode));
    $("#live-mirror").setAttribute("aria-pressed", String(!!cfg.mirror));
  };
  onSetting((key) => { if (key === "gymMode" || key === "mirror") reflect(); });
  reflect();

  // Keyboard shortcuts on the live screen (extras: every one has a button).
  document.addEventListener("keydown", (e) => {
    if (!$("#screen-live").classList.contains("active")) return;
    if (e.target.closest?.("input, select, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key.toLowerCase();
    if (k === " " || k === "spacebar") { e.preventDefault(); togglePause(); }
    else if (k === "m") toggleMute();
    else if (k === "f") toggleFullscreen();
    else if (k === "g") setCfg("gymMode", !cfg.gymMode);
    else if (k === "escape" && !document.fullscreenElement) goBackFromLive();
  });
}

/** Each mode card reads out what it will do with the current setup ("Target A 90 · 1 good rep"). */
function modeReadouts() {
  const pick = (id, v) => $$(`#${id} button`).find((b) => b.dataset.val === String(v))?.textContent ?? "";
  const goal = settingsCfg.goal;
  $("#mode-practice-read").textContent = `Target ${pick("opt-target", settingsCfg.target)} · ${goal === 0 ? "Endless" : pick("opt-goal", goal)}`;
  $("#mode-set-read").textContent = `${REGISTRY[currentExercise]?.isHold ? "Hold" : "Set of"} ${pick("opt-setlen", settingsCfg.setReps)} · graded breakdown`;
}
onSetting((key) => { if (key === "target" || key === "goal" || key === "setReps") modeReadouts(); });

function openMode(exercise, card = null) {
  currentExercise = exercise;
  $("#mode-title").textContent = exercise;

  const supportsLive = EXERCISE_META[exercise]?.live !== false;
  $("#mode-practice").style.display = supportsLive ? "" : "none";

  // Plank is a hold, so the wording (and the set length) is in seconds.
  const hold = !!REGISTRY[exercise]?.isHold;
  $("#mode-practice-text").textContent = hold
    ? "Live coaching while you hold. Keep your target grade for 10 seconds (or 30)."
    : "Live coaching, rep by rep, until you hit your target grade.";
  $("#mode-set-title").textContent = hold ? "Analyze a hold" : "Analyze a set";
  $("#mode-set-text").textContent = hold
    ? "Hold for a set time, then get a graded breakdown in 5-second chunks."
    : "Do a fixed number of reps, then get a full graded breakdown.";
  $$("#opt-setlen button").forEach((b) => {
    const n = Number(b.dataset.val);
    b.textContent = hold ? `${n * 6} s` : `${n} reps`;
  });
  $$("#opt-goal button").forEach((b) => {
    const n = Number(b.dataset.val);
    b.textContent = n === 0 ? "Endless" : hold ? `${n === 3 ? 30 : 10} s at target` : `${n} good rep${n > 1 ? "s" : ""}`;
  });

  // Animated "good rep" demo + the three things that matter.
  stopDemo();
  // Opened from the picker: the demo carries on mid-rep from the stage's figure.
  stopDemo = mountLoop($("#mode-demo"), BY_NAME[exercise], card?.loopStart ? { start: card.loopStart } : {});
  $("#demo-tips").innerHTML = (DEMO_TIPS[exercise] ?? []).map((t) => `<li>${t}</li>`).join("");
  // The demo is a plate: its caption names the figure as the library does.
  const fig = EXERCISES.indexOf(exercise) + 1;
  $("#mode-demo").dataset.fig = `${fig ? `FIG ${String(fig).padStart(2, "0")} · ` : ""}${exercise.toUpperCase()} · GOOD FORM`;
  modeReadouts();

  // From an exercise card: the card becomes the setup panel and its figure
  // flies into the demo (ui/flair.js). From anywhere else: the usual grow.
  if (!card) { showScreen("mode"); return; }
  const screen = $("#screen-mode");
  morphInto({
    from: card, figure: card.querySelector(".picto svg:not(.pk-ghost)") ?? card.querySelector(".picto"),
    figureLoop: card.loopStart ? (host) => mountLoop(host, BY_NAME[exercise], { start: card.loopStart }) : null,
    open: () => showScreen("mode", { grow: false }), screen,
    target: screen.querySelector(".demo-card"), targetFigure: $("#mode-demo svg") ?? $("#mode-demo"),
    rest: [...screen.querySelectorAll(".app-header > *"), screen.querySelector(".demo-text"), $("#mode-practice"), $("#mode-set"), screen.querySelector(".setup-panel")],
  });
}

/* ── Camera picker ──────────────────────────────────────── */

function wireCamera() {
  refreshCameraPickers();
  // A session is running: switch to the picked camera in place. The camera
  // test is running: show the picked camera. Otherwise it's saved for next time.
  onCameraPicked((id) => { if (!switchCamera(id) && previewRunning()) startPreview(id, { mirror: cfg.mirror }); });
  $("#cam-test").addEventListener("click", () => startPreview(null, { mirror: cfg.mirror }));
  $("#cam-test-stop").addEventListener("click", stopPreview);
}


/* ── Workouts (circuits) ────────────────────────────────── */

function startCircuit(routine) {
  stopPreview();
  stopDemo();
  circuit = new CircuitRunner(routine);
  speech.say([SYSTEM.workoutStart, SYSTEM.firstUp, SYSTEM.name(circuit.current.exercise)], { anytime: true, priority: 2, maxAgeMs: 6000 });
  runCircuitStep();
}

function runCircuitStep() {
  const step = circuit.current;
  const runCfg = { ...cfg, ...stepSession(step) };
  $("#live-title").textContent = "";
  showScreen("live");
  runLive(step.exercise, runCfg, (results) => {
    if (!circuit) return;
    circuit.record(results);
    if (results) addSessionEntry(results.exercise, results.best);
    if (circuit.done) { endCircuit(); return; }
    showRest({
      seconds: circuit.routine.rest, kicker: `Rest · ${circuit.progress} next`,
      next: describeStep(circuit.current), nextExercise: circuit.current.exercise, auto: true,
      onGo: runCircuitStep, onEnd: endCircuit,
    });
  }, { label: `${circuit.routine.name} · ${circuit.progress}` });
}

/** Finish (or abandon) the workout and show what got done. */
function endCircuit() {
  stopRest();
  const c = circuit;
  circuit = null;
  if (!c) { showScreen("menu"); return; }
  const rows = c.summary();
  const done = rows.filter((r) => r.done).length;
  $("#circuit-title").textContent = done === rows.length ? `${c.routine.name}: complete` : `${c.routine.name}: ${done} of ${rows.length} done`;
  $("#circuit-table").innerHTML = `<thead><tr><th scope=col>Exercise</th><th scope=col>Best</th><th scope=col>Average</th><th scope=col>Reps</th></tr></thead><tbody>${rows.map((r) => `
    <tr><td>${r.step}</td>
      <td>${r.done ? `<strong style="color:${gradeVar(r.best)}">${r.best}</strong>` : '<span class="dim">skipped</span>'}</td>
      <td>${r.done ? r.average : "–"}</td><td>${r.done ? r.reps : "–"}</td></tr>`).join("")}</tbody>`;
  renderMenu(openMode);
  showScreen("circuit-done");
  if (done) speech.say(done === rows.length ? SYSTEM.workoutDone : SYSTEM.workoutEnded, { anytime: true, priority: 3 });
}

/* ── Session lifecycle ──────────────────────────────────── */

async function startSession(mode) {
  if (!currentExercise) return;
  cfg.mode = mode;
  if (previewRunning()) {           // the test preview must let go of the webcam first
    stopPreview();
    await new Promise((r) => setTimeout(r, 200));
  }
  stopDemo();
  stopRest();
  showScreen("live");

  await runLive(currentExercise, cfg, (results) => {
    if (!results) {                 // backed out or no reps
      showScreen("menu", { dir: "back" });
      renderMenu(openMode);
      return;
    }
    lastResults = results;
    addSessionEntry(results.exercise, results.best);
    renderResults(results);
    showScreen("results");
  });
}

/* ── Go ─────────────────────────────────────────────────── */

document.addEventListener("DOMContentLoaded", boot);
registerServiceWorker();
