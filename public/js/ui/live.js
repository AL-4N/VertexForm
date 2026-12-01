/**
 * live.js — the live camera session screen.
 *
 * Owns the camera, the model, the countdown, the canvas overlay, the HUD and
 * the voice. All the analysis (setup checks, rep counting, grading, faults)
 * lives in js/session.js; this file turns its output into what you see and
 * hear.
 *
 * Every session gets a fresh control object. Pressing Back at ANY point —
 * while the model loads, during the countdown, mid-set, during the
 * celebration — cancels it cleanly: the camera turns off, timers stop, and
 * nothing fires afterwards.
 *
 * Cameras: the app picks a real camera (built-in first, virtual cameras only
 * if you chose one), checks it actually sends video, and moves on to the next
 * one if it doesn't. You can switch cameras mid-session from the dropdown.
 */

import { growFrom } from "./popup.js";
import { stamp } from "./flair.js";
import { getExercise } from "../exercises/index.js";
import {
  initPose, detect, poseDelegate, poseModel, MODEL_NAMES,
  openCamera, stopCamera, listCameras, listCamerasWithNames, camerasToTry, countFrames,
  cameraErrorMessage, isPermissionError, streamCameraId, streamCameraName, sample, frameStats, cameraInfo,
} from "../pose.js";
import { savedCameraId, savedCameraLabel, refreshCameraPickers } from "./camera-picker.js";
import { Session } from "../session.js";
import { gradeLetter, gradeVar } from "../geometry.js";
import { SETUP_CUES, POSITION_CUES, SYSTEM, PRAISE, NEAR_MISS, NO_REP, FAULTS, CONCRETE, FRAMING } from "../coaching.js";
import { Coach } from "../coach.js";
import { voice, speech, beep, setMuted, isMuted } from "../voice.js";
import { recordScore, recordSession, lastSession, countRep } from "../storage.js";
import { checkRep, checkStreak, checkSession } from "../achievements.js";
import { RepBuffer, makeClip } from "../repclips.js";
import { rollTo } from "./digits.js";
import { putClips } from "../replay-store.js";
import { $, renderBars, toast } from "./components.js";
import { slide, EASE, spring } from "./motion.js";
import { sizeCanvas, drawFrame, drawSkeleton, drawGuide, drawBorder, drawFramingGuide } from "./overlay.js";
import { buildGuide, mirrorGuide, guideAlpha } from "../guide.js";
import { framingCheck, lightingHint } from "../tracking.js";
import { Recorder } from "../recording.js";

const NEUTRAL = "#eef1fb";        // skeleton colour between reps
const SETUP_SPEAK_AFTER = 2500;   // ms a setup problem must last before it's said out loud
const STALL_MS = 3000;            // no new video frames for this long = the camera has stopped
const STILL_MS = 4000;            // the exact same picture for this long = a placeholder, not a camera
const AUTO_LITE_FPS = 15;         // "Auto" model quality: below this for a while, switch to the Fast model
const AUTO_LITE_AFTER_MS = 5000;

let active = null;                // the running session's control object
const DEBUG = typeof location !== "undefined" && new URLSearchParams(location.search).has("debug");

/**
 * @param exerciseName  which exercise
 * @param cfg  { mode, target, goal, countdown, mirror, setReps }
 * @param onFinish  called with a results object, or null if nothing to show
 */
export async function runLive(exerciseName, cfg, onFinish, { label = null } = {}) {
  stopLive();
  const ctl = {
    cancelled: false, stream: null, raf: 0, vfc: 0, timers: new Set(),
    modelReady: false, opening: false, camAbort: null, frameReset: false,
    watchdog: 0, cleanup: [], luma: null, restartLoop: null,
    paused: false, facing: cfg.facing ?? null, wakeLock: null,
  };
  ctl.cameraReady = new Promise((resolve) => { ctl.markCameraReady = resolve; });
  active = ctl;

  const ex = getExercise(exerciseName);
  const video = $("#video");
  const canvas = $("#overlay");
  const ctx = canvas.getContext("2d");
  const target = cfg.target;
  const isSet = cfg.mode === "set";

  /* ── HUD setup ─────────────────────────────────────────── */
  $("#live-mode").textContent = label || (isSet ? "Set" : "Practice");
  $("#live-title").textContent = exerciseName;
  $("#live-goal").textContent = goalText(ex, cfg);
  $("#grade-target").textContent = `Target ${target}`;
  $("#grade-target-tick").style.left = `${target}%`;
  $("#grade-k").textContent = ex.isHold ? "Holding" : "Last rep";
  setBadge(null);
  $("#rep-chips").innerHTML = "";
  $("#live-bars").innerHTML = "";
  $("#live-tip").textContent = ex.startTip ?? "Get into position";
  $("#celebrate").hidden = true;
  $("#live-best").textContent = "–";
  $("#live-clock").textContent = "0:00";
  $("#live-clock-k").textContent = "Time";
  $("#live-reps-k").textContent = ex.isHold ? "Hold" : "Reps";
  $("#live-sub").textContent = !ex.isHold && !isSet ? goodText(0, cfg.goal) : "";
  delete $("#gym-reps").dataset.roll;
  rollTo($("#gym-reps"), 0);
  $("#gym-sub").textContent = ex.isHold ? "seconds" : isSet ? `of ${cfg.setReps} reps` : "reps";
  $("#paused").hidden = true;
  $("#live-pause").setAttribute("aria-pressed", "false");
  $("#screen-live .stage").classList.remove("armed");
  $("#live-reps").textContent = ex.isHold ? "0 s" : `0${isSet ? "/" + cfg.setReps : ""}`;

  /* ── Model + camera ────────────────────────────────────── */
  const loadingOk = await loadEverything(ctl, video, cfg.quality ?? "auto");
  if (!loadingOk || ctl.cancelled) return;

  // The session starts unarmed: frames during the countdown drive the
  // framing guide and calibration, but nothing is counted yet.
  const session = new Session(ex, { ...cfg, armed: false });

  // Rep replays (js/repclips.js): the last few seconds of skeleton, cut
  // into one clip per scored rep (or plank stretch). Saved when the set ends.
  const repBuf = new RepBuffer();
  const clips = [];
  const setStart = new Date();
  const setId = `${setStart.getTime().toString(36)}-${exerciseName.toLowerCase().replace(/\W+/g, "")}`;
  let frameTs = 0, frameAspect = 16 / 9;
  function keepClip(index, score, faults, t0, t1) {
    const c = makeClip(repBuf.slice(t0 - 200, t1 + 100), {
      id: `${setId}-${index}`, setId, exercise: exerciseName, index, score,
      faults: (faults ?? []).slice(0, 3).map((f) => f.label ?? String(f)), date: setStart.toISOString(),
      aspect: frameAspect, mirror: !!cfg.mirror,
    });
    if (c) clips.push(c);
  }
  const coach = new Coach(ex, { personality: cfg.personality, chattiness: cfg.chattiness, target });
  // Coaching waits for a good moment: never mid-rep (resting is fine).
  speech.gate = () => !session.armed || session.phase !== "down" || session.resting;
  ctl.cleanup.push(() => { speech.gate = () => true; });
  const brief = coach.briefing(lastSession(exerciseName));
  if (brief) speech.say(brief, { priority: 2, anytime: true, maxAgeMs: 9000, key: "brief" });
  // Load this session's likely lines now, so the voice never waits on the network.
  voice.preload([
    ...Array.from({ length: 101 }, (_, n) => n), ...Object.values(SYSTEM).filter((v) => typeof v === "string"), ...SYSTEM.tempo,
    ...(PRAISE[cfg.personality] ?? []), ...(NEAR_MISS[cfg.personality] ?? []), ...(NO_REP[cfg.personality] ?? []),
    ...Object.values(FAULTS[exerciseName] ?? {}).flatMap(([, , bank]) => bank), ...Object.values(CONCRETE[exerciseName] ?? {}).flat(),
    ...Object.values(SETUP_CUES), ...Object.values(FRAMING), ...(brief ? [brief] : []),
  ]);
  let lastTs = 0, tint = null;
  let problem = null, problemSince = 0;          // setup problem being tracked for voice
  let lastScore = null;
  const debug = new URLSearchParams(location.search).has("debug");
  let fps = 0, lastFrameAt = 0, slowSince = null;
  const dbgEl = debug ? ensureDebugBox() : null;
  if (debug) mountRecorder(ctl, () => ({ exercise: exerciseName, aspect: (video.videoWidth || 16) / (video.videoHeight || 9),
    camera: streamCameraName(ctl.stream), model: poseModel(), mode: cfg.mode }));

  /* ── Frame loop ────────────────────────────────────────── */
  // requestVideoFrameCallback runs once per camera frame, with the frame's
  // capture time, so every frame is analysed exactly once. Older browsers
  // fall back to requestAnimationFrame + a "has the frame changed" check.
  const hasVfc = "requestVideoFrameCallback" in HTMLVideoElement.prototype;
  let lastVideoTime = -1;
  const onVideoFrame = (now, meta) => {
    if (ctl.cancelled) return;
    ctl.vfc = video.requestVideoFrameCallback(onVideoFrame);
    processFrame(meta?.captureTime || meta?.expectedDisplayTime || now);
  };
  const onAnimationFrame = () => {
    if (ctl.cancelled) return;
    ctl.raf = requestAnimationFrame(onAnimationFrame);
    if (video.currentTime === lastVideoTime) return;            // no new frame yet
    lastVideoTime = video.currentTime;
    processFrame(performance.now());
  };
  ctl.restartLoop = () => {               // new camera: re-attach to the <video>
    if (hasVfc) { video.cancelVideoFrameCallback?.(ctl.vfc); ctl.vfc = video.requestVideoFrameCallback(onVideoFrame); }
    else { cancelAnimationFrame(ctl.raf); lastVideoTime = -1; ctl.raf = requestAnimationFrame(onAnimationFrame); }
  };
  ctl.restartLoop();

  function processFrame(frameTime) {
    if (ctl.frameReset) {             // new camera: forget the old one's frame clock
      ctl.frameReset = false;
      lastFrameAt = 0; fps = 0; slowSince = null;
      session.lastT = null;           // first frame from the new camera counts as dt = 0
    }
    if (!ctl.stream || video.readyState < 2 || !video.videoWidth) return;

    // MediaPipe timestamps must strictly increase, across camera switches too.
    const ts = Math.max(frameTime, lastTs + 1);
    lastTs = ts;
    const { w, h } = sizeCanvas(canvas, video);
    drawFrame(ctx, video, w, h, cfg.mirror);

    if (ctl.paused) {                 // camera on, nothing measured or counted
      ctl.frameReset = true;          // resume with a fresh clock (no time jump)
      return;
    }

    const det = detect(video, ts);
    const lms = det?.landmarks ?? null;
    ctl.recorder?.add(ts, lms, det?.world ?? null);
    const out = session.update(lms, w / h, ts, det?.world ?? null);
    frameTs = ts; frameAspect = w / h;
    repBuf.push(ts, out.display);
    if (lastFrameAt) fps = fps ? fps * 0.9 + (1000 / Math.max(1, ts - lastFrameAt)) * 0.1 : 1000 / Math.max(1, ts - lastFrameAt);
    lastFrameAt = ts;
    autoQuality(ts);

    // Always-on, cheap snapshot for troubleshooting (and the automated tests).
    window.__vfDebug = {
      fps: Math.round(fps), camera: streamCameraName(ctl.stream), res: `${video.videoWidth}×${video.videoHeight}`,
      model: MODEL_NAMES[poseModel()] ?? poseModel(), delegate: poseDelegate(),
      state: out.state, armed: session.armed, phase: session.phase,
      metric: session.lastMetric != null ? Math.round(session.lastMetric * 100) / 100 : null,
      side: out.live?.side ?? null, w3d: +session.w3.toFixed(2),
      calib: session.calib ? "done" : `${Math.round((out.calibration ?? 0) * 100)}%`,
      glitches: session.glitches, gapFills: session.gaps.filledFrames, sideSwitches: session.sides.switches,
      reps: session.reps.length, facing: session.facing != null ? +session.facing.toFixed(2) : null,
      light: ctl.luma != null ? Math.round(ctl.luma) : null,
      track: ctl.camInfo ? `${ctl.stream?.getVideoTracks()[0]?.readyState ?? "?"}${ctl.stream?.getVideoTracks()[0]?.muted ? " (muted)" : ""}` : null,
      camSettings: ctl.camInfo?.settings ? `${ctl.camInfo.settings.width}×${ctl.camInfo.settings.height} @ ${ctl.camInfo.settings.frameRate} fps, id ${ctl.camInfo.settings.deviceId}…` : null,
      camCaps: ctl.camInfo?.capabilities ? `≤${ctl.camInfo.capabilities.width?.max}×${ctl.camInfo.capabilities.height?.max}, ${ctl.camInfo.capabilities.frameRate?.min ?? "?"}–${ctl.camInfo.capabilities.frameRate?.max ?? "?"} fps` : null,
      camError: ctl.camError ?? null,
      overlay: out.overlay ?? "none", confidence: out.confidence != null ? +out.confidence.toFixed(2) : null,
      facingDir: out.facing ? `${out.facing.dir > 0 ? "→" : out.facing.dir < 0 ? "←" : "?"} ${out.facing.confidence.toFixed(2)}${out.facing.locked ? " locked" : ""}` : null,
    };
    if (dbgEl) dbgEl.textContent = Object.entries(window.__vfDebug).map(([k, v]) => `${k}: ${v}`).join("\n");

    // Framing guide until you're set up and counting, or whenever you leave the frame.
    const framing = framingCheck(lms, { mirror: cfg.mirror });
    if (!session.armed || ["none", "partial"].includes(out.state) || out.overlay === "none") drawFramingGuide(ctx, w, h, framing);

    // Overlay, by the session's confidence gate:
    //   none  → nothing (the tip says what's wrong)
    //   ready → your skeleton, faint and neutral, no guide
    //   rep   → full skeleton coloured by the live score + the ideal guide
    // Alphas ease toward their targets (~200 ms) so nothing pops or flickers.
    const shownLms = out.display ?? (out.overlay === "none" ? null : lms);
    if (shownLms) ctl.lastLms = shownLms;
    const ease = 1 - Math.exp(-Math.max(1, ts - (ctl.lastDraw ?? ts)) / 70);
    ctl.lastDraw = ts;
    const rep = out.overlay === "rep" && out.live;
    const skTarget = out.overlay === "rep" ? 1 : out.overlay === "ready" ? 0.35 : 0;
    ctl.skAlpha = (ctl.skAlpha ?? 0) + (skTarget - (ctl.skAlpha ?? 0)) * ease;
    if (rep) tint = tint == null ? out.live.score : tint + (out.live.score - tint) * 0.25;
    ctl.repMix = (ctl.repMix ?? 0) + ((rep ? 1 : 0) - (ctl.repMix ?? 0)) * ease;
    const skLms = shownLms ?? ctl.lastLms;
    if (skLms) drawSkeleton(ctx, skLms, w, h, cfg.mirror, ctl.repMix > 0.5 && tint != null ? gradeVar(tint) : NEUTRAL, ctl.skAlpha);

    // The guide: only mid-rep, only when we're sure which way you face.
    let guide = null;
    if (rep && skLms && ex.guide) {
      guide = buildGuide(ex.guide, skLms, {
        side: out.live.side, facing: out.facing?.dir, facingConfidence: out.facing?.confidence ?? 0,
        w, h, bones: session.calib?.bones ?? null,
      });
      if (guide) ctl.lastGuide = cfg.mirror ? mirrorGuide(guide, w) : guide;
    }
    const gTarget = guide ? (ex.isHold ? 1 : guideAlpha(out.progress ?? 0)) : 0;
    ctl.guideAlpha = (ctl.guideAlpha ?? 0) + (gTarget - (ctl.guideAlpha ?? 0)) * ease;
    if (ctl.lastGuide) drawGuide(ctx, ctl.lastGuide, w, h, ctl.guideAlpha);
    if (ctl.guideAlpha < 0.01 && !guide) ctl.lastGuide = null;
    if (out.live && session.armed) renderBars($("#live-bars"), out.live.bars);

    // Tip line: lighting first, then framing, then whatever the engine says.
    const dark = ctl.blackPicture ? "Camera shows a black picture. If it has a privacy cover, slide it open."
               : ctl.trackMuted ? "Starting camera…" : lightingHint(ctl.luma);
    const frameHint = !framing.ok && (!session.armed || ["none", "partial"].includes(out.state)) ? framing.hint : null;
    const tip = dark ?? frameHint ?? out.tip ?? "";

    // Speak setup problems that last more than a moment.
    const issue = dark ? "dark" : frameHint ? "framing" : ["none", "partial", "turn", "position"].includes(out.state) ? out.state : null;
    if (issue) {
      if (problem !== issue) { problem = issue; problemSince = ts; }
      else if (ts - problemSince > SETUP_SPEAK_AFTER) {
        const cue = issue === "dark" || issue === "framing" ? tip
                  : issue === "turn" && ex.frontFacing ? SETUP_CUES.turnFront
                  : issue === "position" ? (POSITION_CUES[ex.name] ?? SETUP_CUES.position)
                  : SETUP_CUES[issue];
        voice.say(cue, { minGap: 7 });
      }
    } else problem = null;

    // A new rep has started: the previous rep's feedback (if still waiting) is stale.
    if (session.phase === "down" && ctl.prevPhase !== "down") speech.drop("rep");
    ctl.prevPhase = session.phase;
    ctl.lastOut = out;
    if (!session.armed && ctl.gate && out.ready) { const go = ctl.gate; ctl.gate = null; go(); }
    for (const e of out.events) handleEvent(e);
    if (session.armed) setClock(out);

    // Border + HUD
    if (session.armed) {
      const shown = ex.isHold ? out.hold?.score ?? null : lastScore;
      drawBorder(ctx, w, h, shown ?? 0, target);
      if (ex.isHold && out.hold) {
        rollTo($("#gym-reps"), Math.floor(Math.min(out.hold.seconds, out.hold.goal)));
        setBadge(out.hold.score == null ? null : Math.round(out.hold.score));
        setText("#live-reps", `${Math.min(out.hold.seconds, out.hold.goal).toFixed(1)} s`);
        setText("#live-sub", `${out.hold.label}${Number.isFinite(out.hold.goal) ? ` · goal ${out.hold.goal} s` : ""}`);
      }
    }
    setText("#live-tip", ctl.tipHold && ts < ctl.tipHold.until ? ctl.tipHold.text : tip);
    tempoTick(ts);
  }

  /* ── Tempo coach: "down… 2… up" on a 4-beat cycle ─────────── */
  let tempoBeat = -1, tempoStart = null;
  function tempoTick(ts) {
    const mode = cfg.tempo ?? "off";
    if (mode === "off" || ex.isHold || ex.noTempo || !session.armed || session.resting) { tempoStart = null; tempoBeat = -1; return; }
    tempoStart ??= ts;
    const beat = Math.floor((ts - tempoStart) / 1000) % 4;
    if (beat === tempoBeat) return;
    tempoBeat = beat;
    if (beat === 3) return;                                   // a breath at the top
    if (mode === "beep") beep([520, 620, 880][beat], beat === 1 ? 70 : 120, 0.05);
    else speech.say(SYSTEM.tempo[beat], { priority: 4, anytime: true, maxAgeMs: 350, key: "tempo" });
  }

  /** "Auto" quality: if the full model can't keep up, drop to the fast one (once). */
  function autoQuality(ts) {
    if ((cfg.quality ?? "auto") !== "auto" || poseModel() !== "full" || !fps) return;
    if (fps >= AUTO_LITE_FPS) { slowSince = null; return; }
    slowSince ??= ts;
    if (ts - slowSince < AUTO_LITE_AFTER_MS) return;
    slowSince = Infinity;               // don't try again this session
    initPose(() => {}, "lite")
      .then(() => { if (!ctl.cancelled) toast(`Switched to the Fast model to keep up (${Math.round(fps)} fps)`, 4000); })
      .catch((err) => console.warn("[pose] couldn't switch to the fast model", err));
  }

  // Start: a countdown, or (auto-start) as soon as you're in position and still.
  if (cfg.startMode === "auto") {
    voice.say(ex.isHold ? SYSTEM.startHold : SYSTEM.startRep, { interrupt: true });
    await new Promise((resolve) => { ctl.gate = resolve; });
  } else {
    await countdown(ctl, cfg.countdown);
  }
  if (ctl.cancelled) return;
  session.arm();
  $("#screen-live .stage").classList.add("armed");
  beep(990, 160, 0.06);
  voice.say(SYSTEM.go, { interrupt: true });

  /* ── Events from the engine ────────────────────────────── */
  function handleEvent(e) {
    if (e.type === "rep") {
      lastScore = e.score;
      setBadge(e.score);
      dropBadge();
      countRep(e.score, target);
      checkRep(e.score);
      if (e.good) { checkStreak(e.streak); beep(880, 120, 0.05); } else beep(420, 100, 0.04);
      addChip(e.score, e.good);
      keepClip(e.index, e.score, e.faults, e.at - e.duration * 1000, e.at);
      announce(`Rep ${e.index}: ${e.score}${e.faults?.[0] ? `, ${e.faults[0].label}` : ""}`);
      sayLines(coach.onRep(e, { setReps: isSet ? cfg.setReps : 0 }));
      updateCounts();
    } else if (e.type === "shallow") {
      beep(300, 90, 0.04);
      sayLines(coach.onNoRep());
      flashTip("No rep: not deep enough");
      announce("No rep: not deep enough");
    } else if (e.type === "segment") {
      addChip(e.score, e.score >= target);
      keepClip(e.index, e.score, e.faults, frameTs - (session.repDetails.at(-1)?.duration ?? 5) * 1000, frameTs);
      lastScore = e.score;
      announce(`${session.reps.length * 5} seconds: ${e.score}`);
      sayLines(coach.onRep({ ...e, measures: session.repDetails.at(-1)?.measures }));
      updateCounts();
    } else if (e.type === "done") {
      celebrate();
    } else if (e.type === "rest-start") {
      flashTip("Resting: the set clock is paused");
      sayLines(coach.onRest());
    }
  }

  /** Queue the coach's lines: a newer rep line replaces one still waiting. */
  function sayLines(lines) {
    for (const l of lines) speech.say(l.parts, { priority: l.priority, maxAgeMs: l.kind === "trend" ? 6000 : 3500, key: l.kind === "trend" ? "trend" : "rep" });
  }

  /** Set clock: active time only; says so while it's paused for a rest. */
  function setClock(out) {
    const secs = Math.floor(out.clock ?? 0);
    setText("#live-clock", `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, "0")}`);
    setText("#live-clock-k", out.resting ? "Resting" : "Time");
  }

  function updateCounts() {
    $("#live-best").textContent = `${session.best}`;
    rollTo($("#gym-reps"), ex.isHold ? Math.floor(session.hold.inPos) : session.reps.length);
    setText("#gym-sub", ex.isHold ? "seconds" : `${isSet ? `of ${cfg.setReps} reps` : "reps"} · best ${session.best}`);
    if (ex.isHold) return;
    $("#live-reps").textContent = isSet ? `${session.reps.length}/${cfg.setReps}` : `${session.reps.length}`;
    if (!isSet) $("#live-sub").textContent = goodText(session.goodReps, cfg.goal);
  }

  /** Show a message on the tip line for a moment (frames would overwrite it otherwise). */
  function flashTip(text, ms = 1500) {
    const tip = $("#live-tip");
    ctl.tipHold = { text, until: performance.now() + ms };
    tip.textContent = text;
    tip.classList.add("flash");
    later(() => tip.classList.remove("flash"), ms);
  }

  function celebrate() {
    const res = session.results();
    const summary = coach.summary(res);
    ctl.summary = summary;
    $("#celebrate h2").textContent = isSet ? "SET COMPLETE" : "TARGET REACHED";
    $("#celebrate-sub").textContent = ex.isHold ? `Best 5 s: ${session.best}` : `Best rep: ${session.best}`;
    $("#celebrate").hidden = false;
    growFrom($("#celebrate"), null, { duration: 520 });
    slide($("#celebrate h2"), { from: [0, 70], to: [0, 0], opacity: [0, 1], duration: 480, ease: EASE.outBack, strength: 1.1, maxBlur: 28 });
    slide($("#celebrate-sub"), { from: [0, 40], to: [0, 0], opacity: [0, 1], duration: 560, ease: EASE.out });
    beep(1046, 220, 0.07);
    speech.say(summary?.parts ?? [isSet ? SYSTEM.setComplete : SYSTEM.targetReached], { interrupt: true, priority: 5, maxAgeMs: 10000 });
    later(() => { $("#celebrate").hidden = true; finish(); }, 1800);
  }

  function finish() {
    if (ctl.cancelled) return;
    const res = session.results();
    stopLive({ keepTalking: true });     // let the summary finish
    if (!res) {
      toast("No complete reps detected. Try again with your whole body in frame.");
      onFinish(null);
      return;
    }
    const isBest = recordScore(exerciseName, res.best);
    const full = { exercise: exerciseName, target, isBest, mode: cfg.mode, ...res, summary: ctl.summary ?? coach.summary(res), replays: clips };
    for (const c of clips) c.of = clips.length;   // "Rep 3 of 10", even after some are deleted
    putClips(clips).catch(() => {});      // replays are a bonus: never let them break a finished set
    recordSession(full);
    checkSession();
    onFinish(full);
  }

  function later(fn, ms) {
    const id = setTimeout(() => { ctl.timers.delete(id); if (!ctl.cancelled) fn(); }, ms);
    ctl.timers.add(id);
  }
}

/* ── Session controls (buttons + keyboard shortcuts) ─────────── */

/** Pause / resume counting. The camera stays on so you can see yourself. */
export function togglePause(force) {
  const ctl = active;
  if (!ctl) return;
  ctl.paused = force ?? !ctl.paused;
  $("#paused").hidden = !ctl.paused;
  if (ctl.paused) slide($(".paused-box"), { from: [0, 46], to: [0, 0], opacity: [0, 1], duration: 380, ease: EASE.outBack });
  $("#live-pause").setAttribute("aria-pressed", String(ctl.paused));
  $("#live-pause .icon-label").textContent = ctl.paused ? "Resume" : "Pause";
  if (ctl.paused) speech.clear();
  announce(ctl.paused ? "Paused" : "Resumed");
}

export function toggleMute() {
  setMuted(!isMuted());
  $("#live-mute").setAttribute("aria-pressed", String(isMuted()));
  $("#live-mute .icon-label").textContent = isMuted() ? "Muted" : "Mute";
}

export function toggleFullscreen() {
  const el = $("#screen-live");
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else el.requestFullscreen?.().catch(() => toast("Fullscreen isn't available here"));
}

/** Switch between the front and back camera (phones). */
export function flipCamera(facing) {
  const ctl = active;
  if (!ctl?.modelReady || ctl.cancelled) return;
  ctl.facing = facing;
  useCamera(ctl, $("#video"), { facing, reason: `Switching to the ${facing === "environment" ? "back" : "front"} camera…` });
}

/** Stop whatever is running: camera off, loop and timers cancelled, voice silenced. */
export function stopLive({ keepTalking = false } = {}) {
  const ctl = active;
  if (!ctl) return;
  ctl.cancelled = true;
  cancelAnimationFrame(ctl.raf);
  $("#video")?.cancelVideoFrameCallback?.(ctl.vfc);
  ctl.timers.forEach(clearTimeout);
  ctl.timers.clear();
  clearInterval(ctl.countdownTimer);
  clearInterval(ctl.watchdog);
  ctl.camAbort?.abort();            // a camera still opening closes itself
  ctl.cleanup.forEach((fn) => fn());
  ctl.markCameraReady();            // lets a waiting runLive() see it was cancelled
  ctl.gate?.();                     // ...and a waiting auto-start
  stopCamera(ctl.stream);
  ctl.stream = null;
  const v = $("#video");
  if (v) v.srcObject = null;
  $("#pose-camera") && ($("#pose-camera").hidden = true);
  $("#countdown") && ($("#countdown").hidden = true);
  if (!keepTalking) voice.stop();
  $("#paused") && ($("#paused").hidden = true);
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  active = null;
}

/* ── Loading: model, then camera, with friendly errors ─────── */

async function loadEverything(ctl, video, quality) {
  showCameraBox("Loading the pose model…");
  try {
    await initPose((m) => { $("#pose-msg").textContent = m; }, quality);
  } catch (err) {
    console.error(err);
    if (ctl.cancelled) return false;
    showCameraBox("Couldn't load the pose model. Check your internet connection, then try again.", { retry: true });
    return false;
  }
  if (ctl.cancelled) return false;
  ctl.modelReady = true;

  watchCamera(ctl, video);
  watchDevices(ctl, video);
  useCamera(ctl, video, { facing: ctl.facing });
  await ctl.cameraReady;            // resolves once any camera works (or Back is pressed)
  if (!ctl.cancelled) keepAwake(ctl);
  showFlipIfUseful();
  return !ctl.cancelled;
}

/** Keep the screen on during a session (Wake Lock API, where available). */
async function keepAwake(ctl) {
  if (!navigator.wakeLock?.request) return;
  const grab = async () => {
    if (ctl.cancelled || document.hidden) return;
    try { ctl.wakeLock = await navigator.wakeLock.request("screen"); } catch { /* not allowed: fine */ }
  };
  // The lock is dropped whenever the tab is hidden; take it again on return.
  const onVis = () => { if (!document.hidden) grab(); };
  document.addEventListener("visibilitychange", onVis);
  ctl.cleanup.push(() => { document.removeEventListener("visibilitychange", onVis); ctl.wakeLock?.release?.().catch(() => {}); });
  grab();
}

/** The front/back camera button: only on touch devices with more than one camera. */
async function showFlipIfUseful() {
  const cams = await listCameras();
  $("#live-flip").hidden = !(cams.length > 1 && matchMedia("(pointer: coarse)").matches);
}

/* ── Camera: choose, open, watch, switch ─────────────────────── */

/**
 * Switch the running session to another camera, without going back to the
 * menu. Returns false if no session is running (the choice is just saved).
 */
export function switchCamera(deviceId) {
  const ctl = active;
  if (!ctl?.modelReady || ctl.cancelled) return false;
  if (ctl.stream && streamCameraId(ctl.stream) === deviceId) return true;
  useCamera(ctl, $("#video"), { pickedId: deviceId, reason: "Switching camera…" });
  return true;
}

/**
 * Get a working camera into the session. Tries `pickedId` (or the saved
 * camera), then every real camera in turn, built-in first; each must send
 * real video within ~3 s. The old camera is stopped before a new one opens.
 * A newer call (another pick, a stall, an unplug) cancels an older one.
 * @param skip      a camera that just failed: tried last
 * @param problem   show the camera dropdown with the message
 */
async function useCamera(ctl, video, { pickedId = null, reason = null, skip = null, problem = false, facing = null } = {}) {
  ctl.camAbort?.abort();
  const ac = (ctl.camAbort = new AbortController());
  const stale = () => ctl.cancelled || ac.signal.aborted;
  ctl.opening = true;
  // Stop every track of the old camera BEFORE opening the next one: some UVC
  // webcams refuse to open (NotReadableError) while a previous stream is live.
  const hadStream = dropStream(ctl, video);
  showCameraBox(reason ?? "Starting camera…", { picker: problem });
  if (hadStream) await new Promise((r) => setTimeout(r, 150));

  let probe = null;                 // stream opened for the permission check, reused if it's the pick
  try {
    let cams;
    ({ cams, probe } = await listCamerasWithNames());
    if (stale()) return false;
    const savedId = pickedId ? null : await savedCameraId(cams);
    if (!pickedId && !savedId && savedCameraLabel()) {
      toast(`${savedCameraLabel()} isn't connected, so another camera was picked`, 4000);
    }
    // Phones: "front" / "back" by facing mode, since device ids change between visits.
    let { order, explicit } = facing && !pickedId
      ? { order: [{ id: null, label: facing === "environment" ? "the back camera" : "the front camera" }], explicit: true }
      : camerasToTry(cams, { pickedId, savedId, skip });
    if (!order.length) order = [{ id: null, label: "" }];   // no list available: browser default
    ctl.explicit = explicit;

    // The permission-check stream is reused only if it IS the camera we want;
    // otherwise it's closed first, so the same webcam is never opened twice.
    if (probe && !(order[0].id && streamCameraId(probe) === order[0].id)) { stopCamera(probe); probe = null; await new Promise((r) => setTimeout(r, 150)); }

    let lastErr = null;
    for (const cam of order) {
      if (lastErr) showCameraBox(`${cameraErrorMessage(lastErr)} Trying ${cam.label || "the next camera"}…`, { picker: true });
      else showCameraBox(reason ?? `Starting ${cam.label || "camera"}…`, { picker: problem });
      try {
        const reuse = probe && cam.id && streamCameraId(probe) === cam.id ? probe : null;
        if (reuse) probe = null;
        const { stream, picture } = await openCamera(video, cam.id, {
          signal: ac.signal, stream: reuse, facing: facing ?? "user", log: (d) => logCamera(ctl, cam.label, d),
        });
        if (stale()) { stopCamera(stream); return false; }
        attachStream(ctl, video, stream, picture);
        if (lastErr || reason) toast(`Camera: ${streamCameraName(stream) ?? "switched"}`);
        return true;
      } catch (err) {
        if (stale()) return false;
        logCamera(ctl, cam.label, { error: `${err.name}: ${err.message}` });
        lastErr = err;
        if (isPermissionError(err)) break;    // no camera works until access is allowed
      }
    }
    if (lastErr?.name === "NoVideo" && order.length > 1) {
      showCameraBox("None of your cameras are sending video. Check that the camera isn't covered or in use by another app, then pick one or try again.", { picker: true, retry: true });
      return false;
    }
    throw lastErr;
  } catch (err) {
    if (stale()) return false;
    console.error("[camera]", err);
    // A camera you picked that won't start: say so, offer the list and Try
    // again, and don't swap in a different camera behind your back.
    showCameraBox(cameraErrorMessage(err), { picker: !isPermissionError(err), retry: true });
    return false;
  } finally {
    stopCamera(probe);
    if (ctl.camAbort === ac) ctl.opening = false;
    if (!stale()) refreshCameraPickers(streamCameraId(ctl.stream));
  }
}

/**
 * Camera diagnostics: kept for the ?debug readout and logged to the console
 * (copy them into a bug report). `d` is an attempt, an opened camera's
 * settings/capabilities, or an error.
 */
function logCamera(ctl, label, d) {
  ctl.camLog = [...(ctl.camLog ?? []), { at: Math.round(performance.now()), camera: label || "default", ...d }].slice(-12);
  if (d.opened) ctl.camInfo = d.opened;
  if (d.error) ctl.camError = `${label || "camera"}: ${d.error}`;
  console.info("[camera]", label || "default", JSON.stringify(d));
  // ?debug: the same log under the camera message, readable even if the camera never starts.
  if (DEBUG) {
    const pre = $("#cam-diag");
    pre.hidden = false;
    pre.textContent = ctl.camLog.map((e) => JSON.stringify(e)).join("\n");
  }
}

/** Make a verified stream the session's camera. */
function attachStream(ctl, video, stream, picture = "ok") {
  ctl.stream = stream;
  ctl.frameReset = true;
  ctl.blackPicture = picture === "black";
  ctl.camError = null;
  ctl.camInfo = cameraInfo(stream);
  console.info("[camera] using", JSON.stringify(ctl.camInfo));
  sizeCanvas($("#overlay"), video);   // new camera, maybe a new resolution
  ctl.restartLoop?.();
  const track = stream.getVideoTracks()[0];
  track?.addEventListener("ended", () => {
    // Fires when the camera is unplugged or the system takes it away (not when we stop it).
    if (ctl.stream !== stream || ctl.cancelled) return;
    logCamera(ctl, track.label, { event: "ended" });
    useCamera(ctl, video, {
      reason: "Your camera was disconnected. Looking for another one…",
      skip: streamCameraId(stream), problem: true,
    });
  });
  // A webcam can pause itself (muted) while warming up or when the system
  // needs it: wait it out, don't call it dead.
  track?.addEventListener("mute", () => { if (ctl.stream === stream) { ctl.trackMuted = true; logCamera(ctl, track.label, { event: "muted" }); } });
  track?.addEventListener("unmute", () => { if (ctl.stream === stream) { ctl.trackMuted = false; logCamera(ctl, track.label, { event: "unmuted" }); } });
  ctl.trackMuted = !!track?.muted;
  $("#pose-loading").hidden = true;
  $("#pose-camera").hidden = true;
  ctl.markCameraReady();
}

/** Stop every track of the current camera and detach it from the <video>. @returns whether one was running */
function dropStream(ctl, video) {
  const had = !!ctl.stream;
  stopCamera(ctl.stream);
  ctl.stream = null;
  video.srcObject = null;
  return had;
}

/**
 * Watch the running camera. If it stops sending frames, or only ever shows
 * one still picture (a virtual camera whose app isn't running):
 *   - a camera the app chose itself → move on to the next one;
 *   - a camera YOU picked → say what's wrong and offer the list; never swap.
 * A muted track (warming up, or paused by the system) is waited out.
 * Also keeps `ctl.luma` (brightness) and `ctl.blackPicture` for the tip line.
 */
function watchCamera(ctl, video) {
  const frames = countFrames(video);
  ctl.cleanup.push(() => frames.stop());
  const probe = document.createElement("canvas");
  probe.width = 32; probe.height = 18;
  const pctx = probe.getContext("2d", { willReadFrequently: true });
  let seen = -1, since = performance.now();
  let lastHash = null, stillSince = performance.now();

  const problem = (autoReason, pickedMsg) => {
    since = stillSince = performance.now();
    lastHash = null;
    if (ctl.explicit) {
      logCamera(ctl, streamCameraName(ctl.stream), { problem: pickedMsg, info: cameraInfo(ctl.stream) });
      showCameraBox(pickedMsg, { picker: true, retry: true });
    } else {
      useCamera(ctl, video, { reason: autoReason, skip: streamCameraId(ctl.stream), problem: true });
    }
  };

  ctl.watchdog = setInterval(() => {
    if (ctl.cancelled || ctl.opening || !ctl.stream || document.hidden) {
      seen = -1; since = stillSince = performance.now(); lastHash = null;
      return;
    }
    const now = performance.now();
    const n = frames.get();
    if (n === seen) {
      if (ctl.trackMuted) { since = now; return; }           // paused by the camera/system: wait
      if (now - since > STALL_MS) {
        problem("This camera stopped sending video. Trying the next one…",
          "This camera stopped sending video. Check the cable or close other apps using it, then Try again, or pick another camera.");
      }
      return;
    }
    seen = n; since = now;
    if (!$("#pose-loading").hidden && ctl.explicit && !ctl.opening && $("#pose-retry").hidden === false) {
      $("#pose-loading").hidden = true;                       // it came back by itself
    }

    const px = sample(video, pctx);
    if (!px) return;
    const st = frameStats(px);
    ctl.luma = ctl.luma == null ? st.luma : ctl.luma * 0.6 + st.luma * 0.4;
    ctl.blackPicture = st.black;
    // Real sensors always add some noise, so frames are never pixel-identical
    // for seconds on end. A virtual camera's placeholder image is. (A pure
    // black frame is the privacy-cover case instead, handled on the tip line.)
    if (st.black || st.hash !== lastHash) { lastHash = st.hash; stillSince = now; }
    else if (now - stillSince > STILL_MS) {
      problem("This camera is showing a still picture, not live video. Trying the next one…",
        "This camera is showing a still picture, not live video (a virtual camera whose app isn't running?). Pick another camera.");
    }
  }, 500);
}

/** Cameras plugged in or unplugged while the session runs. */
function watchDevices(ctl, video) {
  const md = navigator.mediaDevices;
  if (!md?.addEventListener) return;
  let known = null;
  listCameras().then((cams) => { known ??= new Set(cams.map((c) => c.id)); });

  const onChange = async () => {
    const cams = await listCameras();
    if (ctl.cancelled) return;
    const added = known ? cams.filter((c) => !known.has(c.id)) : [];
    known = new Set(cams.map((c) => c.id));
    const current = streamCameraId(ctl.stream);

    if (current && !known.has(current)) {
      // Some browsers never fire the track's "ended" event on unplug, so check here too.
      useCamera(ctl, video, { reason: "Your camera was unplugged. Looking for another one…", problem: true });
    } else if (added.length) {
      toast(`Camera connected: ${added.map((c) => c.label || "new camera").join(", ")}`);
      // Stuck without a working camera? Try the new one.
      const real = added.find((c) => c.kind !== "virtual");
      if (!ctl.stream && !ctl.opening && real) {
        useCamera(ctl, video, { pickedId: real.id, reason: `Starting ${real.label || "the new camera"}…` });
      }
    }
  };
  md.addEventListener("devicechange", onChange);
  ctl.cleanup.push(() => md.removeEventListener("devicechange", onChange));
}

/** The message box over the stage: text, plus optional camera dropdown and Try again. */
function showCameraBox(text, { picker = false, retry = false } = {}) {
  const wasHidden = $("#pose-loading").hidden;
  $("#pose-loading").hidden = false;
  if (wasHidden || retry) slide($(".loading-box"), { from: [0, 30], to: [0, 0], opacity: [0, 1], duration: 380, ease: EASE.out });
  $("#pose-msg").textContent = text;
  $("#pose-camera").hidden = !picker;
  $("#pose-retry").hidden = !retry;
}

/* ── HUD helpers ──────────────────────────────────────────── */

/**
 * ?debug: Record / Stop buttons that save the raw landmark stream as a JSON
 * file (js/recording.js). Drop it in tests/fixtures/ with an .expect.json
 * next to it and `npm test` replays it (see RECORDING_GUIDE.md).
 */
function mountRecorder(ctl, meta) {
  let bar = document.getElementById("vf-rec");
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "vf-rec";
    bar.className = "rec-bar";
    bar.innerHTML = `<button class="btn" id="vf-rec-btn">● Record</button><span id="vf-rec-info" class="dim"></span>`;
    document.querySelector("#screen-live .stage").appendChild(bar);
  }
  const btn = bar.querySelector("#vf-rec-btn"), info = bar.querySelector("#vf-rec-info");
  btn.textContent = "● Record";
  info.textContent = "";
  let tick = 0;
  btn.onclick = () => {
    if (!ctl.recorder) {
      ctl.recorder = new Recorder(meta());
      btn.textContent = "■ Stop";
      tick = setInterval(() => { info.textContent = `${ctl.recorder?.seconds.toFixed(1) ?? 0} s · ${ctl.recorder?.frames.length ?? 0} frames`; }, 250);
      ctl.cleanup.push(() => clearInterval(tick));
      return;
    }
    clearInterval(tick);
    const rec = ctl.recorder;
    ctl.recorder = null;
    btn.textContent = "● Record";
    const name = `${rec.meta.exercise.toLowerCase().replace(/\W+/g, "-")}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-")}.json`;
    const blob = new Blob([JSON.stringify(rec.toJSON())], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    info.textContent = `Saved ${name} (${rec.frames.length} frames, ${Math.round(blob.size / 1024)} KB)`;
  };
}

/** Small on-screen readout shown when the page URL has ?debug. */
function ensureDebugBox() {
  let el = document.getElementById("vf-debug");
  if (!el) {
    el = document.createElement("pre");
    el.id = "vf-debug";
    el.style.cssText = "position:absolute;right:12px;bottom:12px;z-index:20;margin:0;padding:8px 10px;border-radius:8px;background:rgba(0,0,0,.65);color:#c6ef4e;font:12px/1.4 ui-monospace,monospace;pointer-events:none";
    document.querySelector("#screen-live .stage").appendChild(el);
  }
  return el;
}

/** Rep results for screen readers (an aria-live region). */
function announce(text) {
  const el = $("#live-announce");
  if (el) el.textContent = text;
}

/** Set text only when it changed (no needless DOM work at 30 fps). */
function setText(sel, text) {
  const el = $(sel);
  if (el && el.textContent !== text) el.textContent = text;
}

/** The badge after a finished rep: the new grade drops in. */
function dropBadge() {
  slide($("#grade-badge"), { from: [0, -28], to: [0, 0], duration: 360, ease: EASE.outBack, strength: 1.1 });
}

// The badge's number swings to each new score and settles, like a gauge
// needle (spring); letter and colour follow the number as it moves.
let badgeAt = null, stopBadge = null;
function setBadge(score) {
  stopBadge?.();
  const badge = $("#grade-badge"), mark = $("#grade-mark");
  if (score == null) {
    badgeAt = null;
    $("#grade-letter").textContent = "–";
    $("#grade-letter").style.color = "";
    $("#grade-num").textContent = "";
    badge.style.removeProperty("--gc");
    mark.style.opacity = "0";
    return;
  }
  // The number and letter in the score's colour; a bead rides the F-to-A scale to it.
  const show = (x) => {
    const n = Math.round(Math.max(0, Math.min(100, x)));
    $("#grade-letter").textContent = gradeLetter(n);
    $("#grade-letter").style.color = gradeVar(n);
    $("#grade-num").textContent = n;
    badge.style.setProperty("--gc", gradeVar(n));
    mark.style.left = `${Math.max(0, Math.min(100, x)).toFixed(1)}%`;
    mark.style.opacity = "1";
    badgeAt = x;
  };
  stopBadge = spring(badgeAt ?? score, score, show, { stiffness: 220, damping: 18 });
}

function addChip(score, good) {
  const host = $("#rep-chips");
  const chip = document.createElement("span");
  chip.className = "chip";
  chip.textContent = good ? `${score}✓` : score;      // not colour alone
  chip.title = good ? "At or above your target" : "Below your target";
  chip.style.color = gradeVar(score);
  host.appendChild(chip);
  slide(chip, { from: [36, 0], to: [0, 0], opacity: [0, 1], duration: 340, ease: EASE.outBack, strength: 1 });
  while (host.children.length > 8) host.removeChild(host.firstChild);
}

/** Practice's good-rep count under the readouts: "2 good of 3". */
function goodText(good, goal) {
  return `${good} good${goal ? ` of ${goal}` : ""}`;
}

function goalText(ex, cfg) {
  if (cfg.mode === "set") return ex.isHold ? `${cfg.holdSeconds ?? cfg.setReps * 6}-second hold, then results` : `${cfg.setReps} reps, then results`;
  if (cfg.goal === 0) return "Endless: press Back when you're done";
  if (ex.isHold) return `Hold ${gradeLetter(cfg.target)} (${cfg.target}+) for ${cfg.goal === 3 ? 30 : 10} s`;
  return `${cfg.goal} rep${cfg.goal > 1 ? "s" : ""} at ${gradeLetter(cfg.target)} (${cfg.target}+)`;
}

function countdown(ctl, seconds) {
  if (!(seconds > 0)) return Promise.resolve();
  return new Promise((resolve) => {
    const el = $("#countdown");
    const span = el.querySelector("span");
    let n = seconds;
    el.hidden = false;
    // Each number drops in with a vertical motion blur; the last three stamp
    // down with a ring that climbs the grade scale (amber, lime, green: go).
    const RING = { 3: "#ffbe3d", 2: "#c6ef4e", 1: "#2ee59d" };
    const show = () => {
      span.textContent = n;
      if (RING[n]) stamp(span, RING[n], null);
      else slide(span, { from: [0, -90], to: [0, 0], opacity: [0, 1], duration: 420, ease: EASE.outBack, strength: 1.2, maxBlur: 30 });
      if (n <= 3) speech.say([n], { anytime: true, priority: 4, maxAgeMs: 800, key: "count" });
    };
    show();
    beep(660, 90, 0.05);
    ctl.countdownTimer = setInterval(() => {
      if (ctl.cancelled) { clearInterval(ctl.countdownTimer); el.hidden = true; resolve(); return; }
      n -= 1;
      if (n <= 0) {
        clearInterval(ctl.countdownTimer);
        el.hidden = true;
        beep(990, 160, 0.06);
        resolve();
        return;
      }
      show();
      beep(660, 90, 0.05);
    }, 1000);
  });
}
