// The third attack: climb on readability itself, by a smooth measure: how far the differences of two unrelated pairs
// point the same way. 0 is unreadable. Starts from rules of the second attack.
// node check/attack3.mjs <seed> <seconds> <out.jsonl> <rules.jsonl>
import { appendFileSync, readFileSync } from 'node:fs';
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
/** For each silence: the mean of D_i.D_j over i != j, over the mean of D_i.D_i, D being side a minus side b. */
function probe(rule, n, quiets) {
  const o = { read: [], ends: 0, alone: 0 };
  for (const q of quiets) {
    const sum = new Float64Array(16 * 64); let own = 0;
    for (let i = 0; i < n; i++) {
      const gate = i < 14, p = pair(`p3/${seed}/${q}/${i}`, q), a = run(rule, p.a, p.last, undefined, gate), b = run(rule, p.b, p.last, undefined, gate);
      for (let j = 0; j < sum.length; j++) { const d = a.view[j] - b.view[j]; sum[j] += d; own += d * d; }
      if (gate) {
        o.ends += same(a.b, b.b) / 14;
        o.alone += [1, 2].some((k) => differs(run(rule, p.a, p.last, [k]).view, run(rule, p.b, p.last, [k]).view)) / 14;
      }
    }
    let all = 0; for (const v of sum) all += v * v;
    o.read.push(own ? (all - own) / (n - 1) / own * Math.min(1, own / n / 16) : 0); // less than a cell in a frame counts less
  }
  o.ends /= quiets.length; o.alone /= quiets.length;
  return o;
}
const worth = (o) => 100 * o.read.reduce((a, b) => a + b, 0) / o.read.length - 100 * Math.max(0, 0.99 - o.ends) - 100 * o.alone;
const old = readFileSync(process.argv[5], 'utf8').trim().split('\n').map((l) => JSON.parse(l)).sort((a, b) => b.worth - a.worth).slice(0, 40);
let tries = 0;
while (Date.now() < stop) {
  let at = null, v = -Infinity;
  for (let i = 0; i < 40 && Date.now() < stop; i++) { const r = int(2) ? change(old[int(old.length)].rule, 5) : change(BASELINE, 12), w = worth(probe(checkRule(r), 30, [0, 10])); tries++; if (w > v) { v = w; at = r; } }
  const Q = [0, 5, 10, 20, 30]; v = worth(probe(checkRule(at), 60, Q));
  for (let dry = 0; dry < 120 && Date.now() < stop;) { const r = change(at, 3), rule = checkRule(r); tries++; if (worth(probe(rule, 14, [0, 10])) < v / 2 - 8) { dry++; continue; } const w = worth(probe(rule, 60, Q)); if (w > v) { v = w; at = r; dry = 0; } else dry++; }
  const s = score(checkRule(at), { key: 'attack3', fit: 300, test: 300 });
  appendFileSync(out, JSON.stringify({ seed, tries, worth: Math.round(v * 10) / 10, differ: s.rows.map((r) => r.differ), ends: s.equalEnds, alone: s.aloneDiffers, score: s.readable, lasting: s.lasting, raw: s.raw.readable, right: s.rows.map((r) => r.right), rule: at }) + '\n');
}
