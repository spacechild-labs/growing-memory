// The growth engine: an 8 by 8 board, four ports, whole numbers only, nothing random, nothing kept between ticks
// but the board itself. With the baseline rule it is scm.e31.crowded 0.1.0 of SpaceChild Morphogenesis.
// res: -1 empty, else 0..31. link: bit d is a bond in direction d. head: -1 empty, 4 a port, else its heading.
// Directions: 0 is x+1, 1 is y+1, 2 is x-1, 3 is y-1. Beyond the edge is wall.
export const CELLS = 64, CAP = 31, PORTS = [27, 28, 35, 36];
export const NEXT = Int8Array.from({ length: 256 }, (_, i) => {
  const c = i >> 2, d = i & 3, x = c & 7, y = c >> 3;
  return d === 0 ? (x < 7 ? c + 1 : -1) : d === 1 ? (y < 7 ? c + 8 : -1) : d === 2 ? (x > 0 ? c - 1 : -1) : (y > 0 ? c - 8 : -1);
});
const N = Int8Array.from({ length: 16 }, (_, m) => (m & 1) + (m >> 1 & 1) + (m >> 2 & 1) + (m >> 3 & 1));

/** `ports` limits which ports exist on the board (numbers 1 to 4); all four unless given. */
export function makeBoard(ports = [1, 2, 3, 4]) {
  const b = { res: new Int16Array(CELLS).fill(-1), link: new Uint8Array(CELLS), head: new Int8Array(CELLS).fill(-1) };
  for (const p of ports) { b.res[PORTS[p - 1]] = 0; b.head[PORTS[p - 1]] = 4; }
  return b;
}
const net = new Int16Array(CELLS), young = new Uint8Array(CELLS), from = new Int8Array(CELLS), dir = new Int8Array(CELLS);

/** One tick, in place. `feeds` is a list of [port, amount]. */
export function tick(b, feeds, rule) {
  const { res, link, head } = b;
  const give = (c, n) => { const s = res[c] + n; res[c] = s > CAP ? CAP : s; };
  const busy = (c) => { let n = 0; for (let d = 0; d < 4; d++) { const q = NEXT[c * 4 + d]; if (q < 0 || res[q] >= 0) n++; } return n; };
  // 1 feed
  for (const [p, n] of feeds) give(PORTS[p - 1], n);
  // 2 flow: everything is read before anything is given
  net.fill(0);
  const pays = (a, q) => { const k = N[link[a]]; return res[a] > 0 && res[a] - res[q] >= rule.flow.diff[k] && res[a] >= rule.flow.keep[k]; };
  for (let a = 0; a < CELLS; a++) for (let d = 0; d < 2; d++) if (link[a] >> d & 1) {
    const q = NEXT[a * 4 + d];
    if (pays(a, q)) { net[a]--; net[q]++; } else if (pays(q, a)) { net[q]--; net[a]++; }
  }
  // A node with several bonds may owe more than it holds. The original law has the same reading order and its
  // `keep` prevents it; here the debt is refused: such a node pays nobody this tick.
  let debt = false;
  for (let c = 0; c < CELLS; c++) if (res[c] >= 0 && res[c] + net[c] < 0) debt = true;
  if (!debt) for (let c = 0; c < CELLS; c++) if (net[c]) give(c, net[c]);
  // 3 sprout
  young.fill(0); from.fill(-1);
  const { min, crowd, turns, gift } = rule.sprout;
  for (let c = 0; c < CELLS; c++) {
    if (res[c] < 1 + gift) continue;
    const m = min[N[link[c]]][busy(c)];
    if (m < 0 || res[c] < m) continue;
    const h = head[c] === 4 ? 0 : head[c];
    let cell = -1, cd = 0, ck = 9;
    for (let i = 0; i < 4; i++) {
      const d = (h + turns[i]) & 3, e = NEXT[c * 4 + d];
      if (e < 0 || res[e] >= 0) continue;
      const k = busy(e);
      if (k < ck) { cell = e; cd = d; ck = k; }
    }
    if (cell < 0 || ck > crowd) continue;
    const f = from[cell];
    if (f < 0 || res[c] > res[f]) { from[cell] = c; dir[cell] = cd; }
  }
  for (let e = 0; e < CELLS; e++) if (from[e] >= 0) {
    const c = from[e], d = dir[e];
    res[c] -= 1 + gift; res[e] = gift; head[e] = d; link[c] |= 1 << d; link[e] = 1 << (d + 2 & 3); young[e] = 1;
  }
  // 4 capture
  from.fill(-1);
  for (let c = 0; c < CELLS; c++) {
    if (res[c] < 0) continue;
    const m = rule.capture[N[link[c]]];
    if (m < 0) continue;
    let bq = -1, bd = 0;
    for (let d = 0; d < 4; d++) {
      const q = NEXT[c * 4 + d];
      if (q < 0 || res[q] < 0 || head[q] === 4 || link[c] >> d & 1 || res[c] - res[q] < Math.max(1, m)) continue;
      if (bq < 0 || res[q] < res[bq]) { bq = q; bd = d; }
    }
    if (bq >= 0 && (from[bq] < 0 || res[c] > res[from[bq]])) { from[bq] = c; dir[bq] = bd; }
  }
  for (let q = 0; q < CELLS; q++) {
    const c = from[q];
    if (c < 0 || from[c] >= 0) continue;
    for (let k = 0; k < 4; k++) if (link[q] >> k & 1) { link[q] &= ~(1 << k); link[NEXT[q * 4 + k]] &= ~(1 << (k + 2 & 3)); }
    link[c] |= 1 << dir[q]; link[q] |= 1 << (dir[q] + 2 & 3); head[q] = dir[q]; young[q] = 1;
  }
  // 5 retreat: the list is made first, then gone through in cell order
  const out = [];
  for (let c = 0; c < CELLS; c++) if (res[c] >= 0 && head[c] !== 4 && !young[c] && N[link[c]] <= 1 && res[c] <= rule.retreat[N[link[c]]][busy(c)]) out.push(c);
  for (const c of out) {
    for (let k = 0; k < 4; k++) if (link[c] >> k & 1) { const q = NEXT[c * 4 + k]; link[c] = 0; link[q] &= ~(1 << (k + 2 & 3)); give(q, res[c]); }
    res[c] = -1; head[c] = -1; link[c] = 0;
  }
}
export const text = (b) => b.res.join() + '|' + b.link.join() + '|' + b.head.join();
