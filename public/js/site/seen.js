/**
 * seen.js — run something once when an element comes into view, without
 * ScrollTrigger: the browser's IntersectionObserver works it out off the
 * main thread, so nothing is read from the page while it scrolls.
 *
 *   seen(el, 0.85, fn)        fn() once el's top passes 85% down the screen
 *   seenBatch(els, 0.9, fn)   fn(list) with the elements that arrived together
 */

const observers = new Map();
function observer(frac, cb) {
  return new IntersectionObserver(cb, { rootMargin: `0px 0px -${Math.round((1 - frac) * 100)}% 0px` });
}

export function seen(el, frac, fn) {
  if (!el) return;
  const io = observer(frac, (entries) => {
    if (!entries.some((e) => e.isIntersecting)) return;
    io.disconnect();
    fn();
  });
  io.observe(el);
}

export function seenBatch(els, frac, fn) {
  const list = [...els];
  if (!list.length) return;
  const io = observer(frac, (entries) => {
    const now = entries.filter((e) => e.isIntersecting).map((e) => e.target);
    if (!now.length) return;
    now.forEach((el) => io.unobserve(el));
    now.sort((a, b) => list.indexOf(a) - list.indexOf(b));
    fn(now);
  });
  list.forEach((el) => io.observe(el));
  observers.set(fn, io);
}
