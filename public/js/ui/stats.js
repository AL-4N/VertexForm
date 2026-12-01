/** stats.js — the Progress screen: overview, per-exercise history charts, faults over time, achievements, CSV export. */

import { flipBoard } from "./flair.js";
import { store, globalAverage, resetAll } from "../storage.js";
import { removeAll as removeAllReplays } from "../replay-store.js";
import { ACHIEVEMENTS, isUnlocked } from "../achievements.js";
import { EXERCISES } from "../config.js";
import { exerciseHistory, toCSV } from "../history.js";
import { faultLabel } from "../coaching.js";
import { $, confirmAction, toast } from "./components.js";
import { gradeVar } from "../geometry.js";
import { renderPictos } from "../figures/pictos.js";

const ICON_TROPHY = `<svg class="ach-icon" viewBox="0 0 20 20" aria-hidden="true"><path d="M6 3h8v4a4 4 0 0 1-8 0zM6 5H3.5a2.5 2.5 0 0 0 2.6 3M14 5h2.5a2.5 2.5 0 0 1-2.6 3M10 11v3M7 17h6M8 14h4v3H8z"/></svg>`;
const ICON_LOCK = `<svg class="ach-icon" viewBox="0 0 20 20" aria-hidden="true"><rect x="4.5" y="9" width="11" height="8" rx="1.5"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/></svg>`;

const TREND = {
  better: "↓ less often lately",
  worse: "↑ more often lately",
  same: "about the same",
  new: "",
};

export function renderStats() {
  const host = $("#stats-wrap");
  const avg = globalAverage();
  const s = store.stats;
  const total = s.totalReps ?? 0, good = s.goodReps ?? 0;
  const tried = new Set(s.tried ?? []);

  // The overview is a strip of readings across the top, like the hero's
  // horizon: each a mono label over a big number, with its own small gauge.
  const overview = `
    <div class="card hist-overview">
      <h2 class="label">Overview</h2>
      <div class="readouts">
        <div class="ro"><span class="ro-k">Global average</span>
          <b class="ro-v" style="color:${avg != null ? gradeVar(avg) : "inherit"}">${avg ?? "--"}</b>
          <span class="ro-scale" aria-hidden="true">${avg != null ? `<i style="left:${avg}%"></i>` : ""}</span></div>
        <div class="ro"><span class="ro-k">Total reps</span><b class="ro-v">${total}</b></div>
        <div class="ro"><span class="ro-k">Good reps</span><b class="ro-v">${good}</b>
          ${total ? `<span class="ro-bar" aria-hidden="true"><i style="width:${Math.round((good / total) * 100)}%"></i></span><span class="ro-sub">${Math.round((good / total) * 100)}% of all reps</span>` : ""}</div>
        <div class="ro"><span class="ro-k">Exercises tried</span><b class="ro-v">${tried.size}<small>/${EXERCISES.length}</small></b>
          <span class="ro-ticks" aria-hidden="true">${EXERCISES.map((n) => `<i class="${tried.has(n) ? "on" : ""}" title="${n}"></i>`).join("")}</span></div>
        <div class="ro"><span class="ro-k">Sets saved</span><b class="ro-v">${store.sessions.length}</b></div>
      </div>
    </div>`;

  // Each exercise with sets is a plate: its figure and number, three
  // readings, its chart, its faults. Exercises with no sets share one card.
  const untried = [];
  const perExercise = EXERCISES.map((name, i) => {
    const h = exerciseHistory(store.sessions, name);
    if (!h.count) { untried.push(name); return ""; }
    const faults = h.faults.length
      ? `<ul class="hx-faults">${h.faults.map((f) => `
          <li><span class="hx-f">${faultLabel(name, f.key)}</span><span class="hx-n">${f.count} rep${f.count === 1 ? "" : "s"}</span>${TREND[f.trend] ? `<span class="hx-t ${f.trend}">${TREND[f.trend]}</span>` : ""}</li>`).join("")}</ul>`
      : `<p class="dim small">No faults recorded yet.</p>`;
    return `
      <div class="card hist-ex">
        <div class="hx-head">
          <div><span class="hx-fig-n">FIG ${String(i + 1).padStart(2, "0")}</span><h2>${name}</h2></div>
          <span class="hx-pic picto" data-picto="${name}" data-picto-plain style="color:${h.best != null ? gradeVar(h.best) : "inherit"}" aria-hidden="true"></span>
        </div>
        <div class="hx-read">
          <div><span>Best</span><b style="color:${h.best != null ? gradeVar(h.best) : "inherit"}">${h.best ?? "--"}</b></div>
          <div><span>Average</span><b>${h.average ?? "--"}</b></div>
          <div><span>Sets</span><b>${h.count}</b></div>
        </div>
        ${historyChart(h.points, name)}
        <h3 class="hx-label">Most common faults</h3>
        ${faults}
      </div>`;
  }).join("");

  const achievements = `
    <div class="card" style="grid-column:1/-1">
      <h2 class="label">Achievements: ${ACHIEVEMENTS.filter((a) => isUnlocked(a.id)).length}/${ACHIEVEMENTS.length}</h2>
      <div class="ach-grid">
        ${ACHIEVEMENTS.map((a) => `
          <div class="ach ${isUnlocked(a.id) ? "on" : ""}">
            <strong>${isUnlocked(a.id) ? ICON_TROPHY : ICON_LOCK}${a.title}</strong>
            <span class="dim">${a.desc}</span>
            <span class="sr-only">${isUnlocked(a.id) ? "Unlocked" : "Locked"}</span>
          </div>`).join("")}
      </div>
    </div>`;

  const notYet = untried.length ? `
    <div class="card not-yet">
      <h2 class="label">Not tried yet</h2>
      <ul class="not-yet-list">${untried.map((n) => `<li>${n}</li>`).join("")}</ul>
      <p class="dim small">Each gets its own chart after its first saved set.</p>
    </div>` : "";

  host.innerHTML = overview + perExercise + notYet + achievements;
  renderPictos(host);
  flipBoard(host);
}

const shortDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short" }) : "");

/**
 * Best (solid) and average (dashed) score per set, oldest → newest, as a
 * small SVG chart on a drafting grid. The y axis runs 40–100 so real
 * differences show; the 70 and 90 lines are labelled at the right.
 */
function historyChart(points, name) {
  const pts = points.slice(-30);
  if (pts.length < 2) return `<p class="dim small hx-wait">Do one more set to see a chart.</p>`;
  const W = 300, H = 96, pad = 6, right = 22;
  const x = (i) => pad + (i / (pts.length - 1)) * (W - pad - right);
  const y = (v) => pad + (1 - (Math.max(40, Math.min(100, v)) - 40) / 60) * (H - pad * 2);
  const line = (key) => pts.map((p, i) => `${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join(" ");
  const desc = `${name}: last ${pts.length} sets, best scores ${pts.map((p) => p.best).join(", ")}`;
  const tick = (v) => `<line x1="${pad}" x2="${W - right + 2}" y1="${y(v)}" y2="${y(v)}" class="hist-grid" /><text x="${W - right + 5}" y="${y(v) + 3}" class="hist-tick">${v}</text>`;
  return `
    <figure class="hist-chart">
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${desc}">
        ${tick(90)}${tick(70)}
        <polyline points="${line("average")}" class="hist-avg" />
        <polyline points="${line("best")}" class="hist-best" />
        ${pts.map((p, i) => `<circle cx="${x(i).toFixed(1)}" cy="${y(p.best).toFixed(1)}" r="2.6" fill="${gradeVar(p.best)}"><title>${p.date ? new Date(p.date).toLocaleString() + ": " : ""}best ${p.best}, average ${p.average}</title></circle>`).join("")}
      </svg>
      <figcaption><span class="key-best">Best</span><span class="key-avg">Average</span><span class="hx-dates">${shortDate(pts[0].date) || "Earlier"} to ${shortDate(pts.at(-1).date) || "now"}</span></figcaption>
    </figure>`;
}

export function wireStatsReset(onDone) {
  $("#btn-reset-all").addEventListener("click", async () => {
    if (await confirmAction("Erase ALL bests, history, achievements, skills and saved replays? This cannot be undone.", { yes: "Erase everything", danger: true })) {
      resetAll();
      removeAllReplays().catch(() => {});
      toast("All data cleared");
      renderStats();
      onDone?.();
    }
  });
  $("#btn-export").addEventListener("click", () => {
    if (!store.sessions.length) { toast("Nothing to export yet"); return; }
    const blob = new Blob([toCSV(store.sessions)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `vertexform-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    toast("History exported");
  });
}
