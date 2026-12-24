// The second attack: first find rules whose shapes stay different after a long silence and still end the same,
// then climb on how well they can be read. node check/attack2.mjs <seed> <seconds> <out.jsonl>
import { appendFileSync } from 'node:fs';
import { BASELINE, checkRule } from '../src/rule.mjs';
import { score, run, same, differs } from '../src/score.mjs';
import { drawer, pair } from '../src/pairs.mjs';
const [seed, secs, out] = [process.argv[2], Number(process.argv[3]), process.argv[4]];
const int = drawer('attack2/' + seed), stop = Date.now() + secs * 1000, clone = (r) => JSON.parse(JSON.stringify(r));
const VAL = [-1, -1, 0, 1, 1, 2, 2, 3, 4, 5, 6, 8, 12, 31];
function change(r, most) {
  r = clone(r);
  for (let n = 1 + int(most); n > 0; n--) {
    const v = VAL[int(VAL.length)];
    switch (int(9)) {
      case 0: r.flow.diff[int(5)] = Math.max(1, v); break;
      case 1: r.flow.keep[int(5)] = Math.max(0, v); break;
      case 2: case 3: r.sprout.min[int(5)][int(5)] = v; break;
      case 4: { const i = int(5); if (int(2)) r.sprout.min[i].fill(v); else for (const x of r.sprout.min) x[i] = v; break; }
      case 5: if (int(2)) r.sprout.crowd = 1 + int(4); else r.sprout.gift = int(5); break;
      case 6: { const i = int(4), j = int(4), t = r.sprout.turns; [t[i], t[j]] = [t[j], t[i]]; break; }
      case 7: if (int(2)) r.capture[int(5)] = v; else r.capture.fill(v); break;
      default: if (int(2)) r.retreat[int(2)][int(5)] = v; else r.retreat[int(2)].fill(v);
    }
  }
  return r;
}
/** Shares of n pairs, at each silence, that look different in the window, end the same, and differ alone. */
function probe(rule, n, quiets) {
  const o = { differ: [], ends: 0, alone: 0, good: [] };
  for (const q of quiets) {
    let d = 0, g = 0;
    for (let i = 0; i < n; i++) {
      const p = pair(`probe/${seed}/${q}/${i}`, q), a = run(rule, p.a, p.last, undefined, true), b = run(rule, p.b, p.last, undefined, true);
      const x = differs(a.view, b.view), e = same(a.b, b.b);
      d += x; o.ends += e; g += x && e;
      if (x && [1, 2].some((k) => differs(run(rule, p.a, p.last, [k]).view, run(rule, p.b, p.last, [k]).view))) o.alone++;
    }
    o.differ.push(d / n); o.good.push(g / n);
  }
  o.ends /= n * quiets.length; o.alone /= n * quiets.length;
  return o;
}
const worth = (o) => 100 * o.good.reduce((a, b) => a + b, 0) / o.good.length - 60 * Math.max(0, 0.99 - o.ends) - 60 * o.alone;
let tries = 0;
while (Date.now() < stop) {
  let at = null, v = -Infinity;
  for (let i = 0; i < 60 && Date.now() < stop; i++) { const r = change(BASELINE, 14), w = worth(probe(checkRule(r), 6, [10, 30])); tries++; if (w > v) { v = w; at = r; } }
  v = worth(probe(checkRule(at), 20, [5, 20, 40]));
  for (let dry = 0; dry < 160 && Date.now() < stop;) { const r = change(at, 4), w = worth(probe(checkRule(r), 20, [5, 20, 40])); tries++; if (w > v) { v = w; at = r; dry = 0; } else dry++; }
  const o = probe(checkRule(at), 60, [0, 5, 10, 20, 30, 40]), s = score(checkRule(at), { key: 'attack2', fit: 300, test: 200 });
  appendFileSync(out, JSON.stringify({ seed, tries, worth: Math.round(v), differ: o.differ, ends: o.ends, alone: o.alone, score: s.readable, lasting: s.lasting, raw: s.raw.readable, e: s.equalEnds, al: s.aloneDiffers, right: s.rows.map((r) => r.right), rule: at }) + '\n');
}
