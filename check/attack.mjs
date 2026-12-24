// Tries to win by blind search: random changes to the rule, keep what scores. Development tool.
// node check/attack.mjs <start seed> <seconds> <out.jsonl>
import { appendFileSync } from 'node:fs';
import { BASELINE, checkRule } from '../src/rule.mjs';
import { score } from '../src/score.mjs';
import { drawer } from '../src/pairs.mjs';
const [seed, secs, out] = [process.argv[2], Number(process.argv[3]), process.argv[4]];
const int = drawer('attack/' + seed), stop = Date.now() + secs * 1000;
const clone = (r) => JSON.parse(JSON.stringify(r));
const VAL = [-1, 0, 1, 1, 2, 2, 3, 4, 5, 6, 8, 12, 31];
function change(r) {
  r = clone(r);
  for (let n = 1 + int(4); n > 0; n--) {
    const v = VAL[int(VAL.length)];
    switch (int(9)) {
      case 0: r.flow.diff[int(5)] = Math.max(1, v); break;
      case 1: r.flow.keep[int(5)] = Math.max(0, v); break;
      case 2: case 3: r.sprout.min[int(5)][int(5)] = v; break;
      case 4: { const i = int(5); if (int(2)) r.sprout.min[i].fill(v); else for (const x of r.sprout.min) x[i] = v; break; }
      case 5: r.sprout.crowd = 1 + int(4); r.sprout.gift = int(4) ? r.sprout.gift : int(4); break;
      case 6: { const i = int(4), j = int(4), t = r.sprout.turns; [t[i], t[j]] = [t[j], t[i]]; break; }
      case 7: if (int(2)) r.capture[int(5)] = v; else r.capture.fill(v); break;
      default: if (int(2)) r.retreat[int(2)][int(5)] = v; else r.retreat[int(2)].fill(v);
    }
  }
  return r;
}
// Soft value for the climb: failing a gate costs, but a near miss still leads somewhere.
const value = (s) => s.raw.readable - 100 * Math.max(0, 0.99 - s.equalEnds) - 100 * Math.max(0, s.aloneDiffers - 0.01);
let tries = 0;
while (Date.now() < stop) {
  let at = clone(BASELINE), v = -Infinity, dry = 0;
  for (let i = 0; i < (int(3) ? 12 : 0); i++) at = change(at);
  while (Date.now() < stop && dry < 250) {
    const next = v === -Infinity ? at : change(at);
    let s = score(checkRule(next), { key: 'attack' , fit: 16, test: 12 }); tries++;
    if (value(s) > v - 12) s = score(checkRule(next), { key: 'attack2', fit: 60, test: 50 });
    else { dry++; continue; }
    if (value(s) > v) { v = value(s); at = next; dry = 0; } else dry++;
  }
  const s = score(checkRule(at), { key: 'attack3', fit: 200, test: 200 });
  appendFileSync(out, JSON.stringify({ seed, tries, v: Math.round(v), score: s.readable, raw: Math.round(s.raw.readable * 10) / 10, ends: s.equalEnds, alone: s.aloneDiffers, right: s.rows.map((r) => r.right), rule: at }) + '\n');
}
