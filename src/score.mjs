// Two scores of a rule. Lasting: how often two pasts still look different, long after. Readable: how well a simple
// reader can say from the shapes which past it was.
import { makeBoard, tick, CELLS } from './law.mjs';
import { pair } from './pairs.mjs';
export const QUIET = [0, 5, 10, 20, 30, 40];
export const OPEN = 18, FRAMES = 16, TAIL = 200; // the window opens 18 ticks after the last feed; a run ends 200 after it
export const GATES = { equalEnds: 0.99, aloneDiffers: 0.01 };
export const same = (x, y) => { for (let c = 0; c < CELLS; c++) if (x.res[c] !== y.res[c] || x.link[c] !== y.link[c] || x.head[c] !== y.head[c]) return false; return true; };

/** Occupied cells in the window, one byte each, and the last board when `end` is asked for. */
export function run(rule, feeds, last, ports, end) {
  const b = makeBoard(ports), view = new Uint8Array(FRAMES * CELLS);
  let i = 0;
  const stop = last + (end ? TAIL : OPEN + FRAMES - 1);
  for (let t = 0; t <= stop; t++) {
    const now = [];
    while (i < feeds.length && feeds[i][0] === t) { if (!ports || ports.includes(feeds[i][1])) now.push([feeds[i][1], feeds[i][2]]); i++; }
    tick(b, now, rule);
    const f = t - last - OPEN;
    if (f >= 0 && f < FRAMES) for (let c = 0; c < CELLS; c++) view[f * CELLS + c] = b.res[c] >= 0 ? 1 : 0;
  }
  return { view, b };
}
export const differs = (x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return true; return false; };

/** key: the secret or practice key the pairs are drawn from. fit, test: pairs for each quiet time. A score counts all QUIET. */
export function score(rule, { key = 'practice', fit = 400, test = 400, quiets = QUIET } = {}) {
  const rows = [];
  let ends = 0, alone = 0, all = 0;
  for (const quiet of quiets) {
    // The reader: for every cell of every frame, how much oftener it was occupied when port 1 came first.
    const w = new Int32Array(FRAMES * CELLS);
    for (let i = 0; i < fit; i++) {
      const p = pair(`${key}/fit/${quiet}/${i}`, quiet);
      const a = run(rule, p.a, p.last).view, b = run(rule, p.b, p.last).view;
      for (let j = 0; j < w.length; j++) w[j] += a[j] - b[j];
    }
    let right = 0, seen = 0, cells = 0;
    for (let i = 0; i < test; i++) {
      const p = pair(`${key}/test/${quiet}/${i}`, quiet);
      const a = run(rule, p.a, p.last, undefined, true), b = run(rule, p.b, p.last, undefined, true);
      let s = 0;
      for (let j = 0; j < w.length; j++) s += w[j] * (a.view[j] - b.view[j]);
      right += s > 0 ? 2 : s === 0 ? 1 : 0;          // an undecided pair is half right, as a guess would be
      if (differs(a.view, b.view)) { seen++; for (let j = 0; j < w.length; j++) cells += a.view[j] ^ b.view[j]; }
      if (same(a.b, b.b)) ends++;
      // The control: ports 1 and 2 each alone on a board. What still differs there is a body's own age, not a meeting.
      if ([1, 2].some((q) => differs(run(rule, p.a, p.last, [q]).view, run(rule, p.b, p.last, [q]).view))) alone++;
      all++;
    }
    rows.push({ quiet, differ: seen / test, cells: seen ? cells / seen / FRAMES : 0, right: right / 2 / test });
  }
  const equalEnds = ends / all, aloneDiffers = alone / all;
  const mean = (f) => Math.round(1e4 * rows.reduce((n, r) => n + f(r), 0) / rows.length) / 100;
  const raw = { lasting: mean((r) => r.differ), readable: mean((r) => 2 * r.right - 1) };
  const pass = equalEnds >= GATES.equalEnds && aloneDiffers <= GATES.aloneDiffers;
  return { lasting: pass ? raw.lasting : 0, readable: pass ? Math.max(0, raw.readable) : 0, pass, raw, equalEnds, aloneDiffers, rows };
}
