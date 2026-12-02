/**
 * budget.test.mjs — the homepage's frame budget (public/js/site/budget.js):
 * when long frames shed the extras, when they come back, and that one bad
 * moment or a slow first second doesn't. Pure, no browser.
 */
import { Budget, LONG_MS, MAX_LEVEL } from "../public/js/site/budget.js";

let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${name.padEnd(62)} ${detail}`); };

/** Feed frames of length ms (a number, or a function of the frame index) for a while; returns the levels it changed to. */
function run(b, clock, ms, seconds) {
  const changes = [];
  const end = clock.t + seconds * 1000;
  for (let i = 0; clock.t < end; i++) {
    const dt = typeof ms === "function" ? ms(i) : ms;
    clock.t += dt;
    const next = b.sample(dt, clock.t);
    if (next !== null) changes.push(next);
  }
  return changes;
}
const fresh = () => ({ b: new Budget(), clock: { t: 0 } });

{
  const { b, clock } = fresh();
  check("Smooth 60 fps never sheds anything", run(b, clock, 16.7, 30).length === 0 && b.level === 0);
}
{
  const { b, clock } = fresh();
  check("A 120 Hz screen at 60 fps is fine too", run(b, clock, (i) => (i % 2 ? 8.3 : 16.7), 20).length === 0);
}
{
  const { b, clock } = fresh();
  run(b, clock, 40, 2.4);
  check("A slow first two seconds (the page mounting) is not judged", b.level === 0);
}
{
  const { b, clock } = fresh();
  run(b, clock, 16.7, 3);
  const ch = run(b, clock, 40, 2.5);
  check("Steady 25 fps sheds the ink first", ch[0] === 1, `levels ${ch}`);
}
{
  const { b, clock } = fresh();
  run(b, clock, 16.7, 3);
  const ch = run(b, clock, 40, 12);
  check("Still slow: steps down one level at a time to the last", ch.join() === "1,2,3" && b.level === MAX_LEVEL, `levels ${ch}`);
}
{
  const { b, clock } = fresh();
  run(b, clock, 16.7, 3);
  run(b, clock, 40, 2);
  const at = b.level;
  run(b, clock, 40, 0.5);
  check("Waits between steps for the last change to show", b.level === at, `level ${b.level}`);
}
{
  const { b, clock } = fresh();
  run(b, clock, 16.7, 3);
  const ch = run(b, clock, (i) => (i % 10 === 0 ? 50 : 16.7), 20);
  check("An odd long frame (10%) sheds nothing", ch.length === 0, `levels ${ch}`);
}
{
  const { b, clock } = fresh();
  run(b, clock, 16.7, 3);
  const ch = run(b, clock, (i) => (i < 20 ? 45 : 16.7), 10);
  check("A short burst of long frames (a scene reveal) sheds nothing", ch.length === 0, `levels ${ch}`);
}
{
  const { b, clock } = fresh();
  run(b, clock, 16.7, 3);
  run(b, clock, 40, 2);
  const ch = run(b, clock, 16.7, 14);
  check("After a long run of good frames the level comes back", b.level === 0 && ch.join() === "0", `levels ${ch}`);
}
{
  const { b, clock } = fresh();
  run(b, clock, 16.7, 3);
  run(b, clock, 40, 2);                 // down to 1
  run(b, clock, 16.7, 14);              // back to 0
  run(b, clock, 40, 2);                 // slow again soon after: down to 1, and 1 is now the floor
  const ch = run(b, clock, 16.7, 40);
  check("A level that falls again soon after coming back stays off", b.level === 1 && b.ceiling === 1 && ch.length === 0, `level ${b.level}, ceiling ${b.ceiling}`);
}
{
  const { b, clock } = fresh();
  run(b, clock, 16.7, 3);
  const ch = run(b, clock, (i) => (i % 4 === 0 ? 1000 : 40), 4);
  check("Gaps (a hidden tab, a stall) are not frames", ch.length <= 1, `levels ${ch}`);
}
check("A frame is long past " + LONG_MS + " ms", LONG_MS === 24);

console.log(fail ? `\n${fail} budget check(s) FAILED` : `\nAll budget checks pass (${pass} passed)`);
if (fail) process.exit(1);
