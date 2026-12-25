// A test pair: two feeding histories that differ only in which of ports 1 and 2 was fed first.
import { sha256 } from './sha.mjs';
const AMOUNT = 6;
/** Draws whole numbers from sha256 of a key and a counter: the same on every machine. */
export function drawer(key) {
  let block = null, at = 32, n = 0;
  const word = () => { if (at >= 32) { block = sha256(key + '/' + n++); at = 0; } const v = block[at / 4] >>> 0; at += 4; return v; };
  return (m) => { const top = Math.floor(4294967296 / m) * m; let v; do v = word(); while (v >= top); return v % m; };
}
const take = (int, pool, k) => { const p = pool.slice(), out = []; for (let i = 0; i < k; i++) out.push(p.splice(int(p.length), 1)[0]); return out; };
const slots = (a, z, ports) => { const o = []; for (let t = a; t <= z; t++) for (const p of ports) o.push([t, p]); return o; };
/** `quiet` ticks without any feed come before the shared last block. Returns { a, b, last }: lists of [tick, port, amount]. */
export function pair(key, quiet) {
  const int = drawer(key);
  // In order, so that side a is always the one where port 1 was fed first: the reader learns from that.
  const [t, u] = take(int, [0, 1, 2, 3], 2).sort((x, y) => x - y);
  const early = take(int, slots(0, 11, [3, 4]), 7);
  const port = 1 + int(4);
  const block = take(int, slots(12, 14, [1, 2, 3, 4]), 2);
  const shared = [...early, ...[...block, [15, port]].map(([k, p]) => [k + quiet, p])];
  const side = (x, y) => [[x, 1], [y, 2], ...shared].map(([k, p]) => [k, p, AMOUNT]).sort((m, n) => m[0] - n[0] || m[1] - n[1]);
  return { a: side(t, u), b: side(u, t), last: 15 + quiet };
}
