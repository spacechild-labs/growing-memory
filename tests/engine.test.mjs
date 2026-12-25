import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { BASELINE, checkRule } from '../src/rule.mjs';
import { makeBoard, tick, text, CELLS, NEXT } from '../src/law.mjs';
import { pair, drawer } from '../src/pairs.mjs';
import { score } from '../src/score.mjs';
import { sha256 } from '../src/sha.mjs';
const copy = (r) => JSON.parse(JSON.stringify(r));
export function wild(name) { // a random rule of the format, mostly near the baseline so that it does something
  const int = drawer('wild/' + name), r = copy(BASELINE), v = () => [-1, 0, 1, 1, 2, 2, 3, 5, 9][int(9)];
  for (let i = 0; i < 5; i++) { if (int(2)) r.flow.diff[i] = 1 + int(4); if (int(2)) r.flow.keep[i] = int(6); if (int(3) === 0) r.capture[i] = v(); for (let k = 0; k < 5; k++) { if (int(3) === 0) r.sprout.min[i][k] = v(); if (i < 2 && int(3) === 0) r.retreat[i][k] = v(); } }
  r.sprout.crowd = 1 + int(4); r.sprout.gift = int(3); const [a, b] = [int(4), int(4)], t = r.sprout.turns; [t[a], t[b]] = [t[b], t[a]];
  return checkRule(r);
}
const jobs = Array.from({ length: 150 }, (_, i) => { const p = pair('test/' + i, i % 7); return { rule: i < 10 ? checkRule(BASELINE) : wild(i), feeds: p[i % 2 ? 'a' : 'b'], ticks: 120 }; });
const play = (j, each = () => {}) => { const b = makeBoard(), h = createHash('sha256'); for (let t = 0; t < j.ticks; t++) { tick(b, j.feeds.filter((f) => f[0] === t).map((f) => f.slice(1)), j.rule); each(b, t); h.update(text(b) + '\n'); } return h.digest('hex'); };

test('rule.json is the baseline', () => assert.deepEqual(checkRule(JSON.parse(readFileSync(new URL('../rule.json', import.meta.url), 'utf8'))), checkRule(BASELINE)));

test('two engines in two languages agree on every frame, baseline and random rules', () => {
  const py = spawnSync(process.env.PYTHON || 'python3', ['-I', new URL('../check/law_ref.py', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')], { input: jobs.map((j) => JSON.stringify(j)).join('\n'), encoding: 'utf8' });
  assert.equal(py.status, 0, py.stderr);
  const theirs = py.stdout.trim().split(/\r?\n/), ours = jobs.map((j) => play(j));
  assert.deepEqual(ours.map((h, i) => h === theirs[i]).indexOf(false), -1);
  assert.ok(new Set(ours).size > 100, 'the random rules do different things');
});

test('no rule makes a board that cannot be', () => {
  for (const j of jobs) {
    let fed = 0;
    play(j, (b, t) => {
      fed += j.feeds.filter((f) => f[0] === t).reduce((n, f) => n + f[2], 0);
      let sum = 0;
      for (let c = 0; c < CELLS; c++) {
        assert.ok(b.res[c] >= -1 && b.res[c] <= 31); assert.equal(b.res[c] < 0, b.head[c] < 0);
        if (b.res[c] > 0) sum += b.res[c];
        if (b.res[c] < 0) assert.equal(b.link[c], 0);
        for (let d = 0; d < 4; d++) if (b.link[c] >> d & 1) { const q = NEXT[c * 4 + d]; assert.ok(q >= 0 && b.res[q] >= 0 && b.link[q] >> (d + 2 & 3) & 1); }
      }
      assert.ok(sum <= fed, 'nothing is made from nothing');
    });
  }
});

test('our sha256 is sha256', () => {
  for (let i = 0; i < 200; i++) { const t = 'grow/é/' + 'x'.repeat(i), b = Buffer.alloc(32); sha256(t).forEach((w, k) => b.writeInt32BE(w, k * 4)); assert.equal(b.toString('hex'), createHash('sha256').update(t).digest('hex')); }
});

test('the two sides of a pair differ only in who was fed first', () => {
  for (let i = 0; i < 300; i++) {
    const p = pair('p' + i, 10), a = new Set(p.a.map(String)), b = new Set(p.b.map(String));
    const only = [...a].filter((x) => !b.has(x));
    assert.ok(only.length === 2 && only.every((x) => Number(x.split(',')[0]) < 4 && Number(x.split(',')[1]) < 3));
    // the label the reader is taught: in a port 1 was fed first, in b port 2
    const first = (l, q) => l.find((f) => f[1] === q)[0];
    assert.ok(first(p.a, 1) < first(p.a, 2) && first(p.b, 2) < first(p.b, 1));
    for (const q of [1, 2, 3, 4]) assert.equal(p.a.filter((f) => f[1] === q).length, p.b.filter((f) => f[1] === q).length);
    assert.ok(!p.a.some((f) => f[0] > 11 && f[0] < 22));
  }
});

test('anything outside the format is refused', () => {
  const no = (f) => { const r = copy(BASELINE); f(r); assert.throws(() => checkRule(r)); };
  no((r) => { r.extra = 1; }); no((r) => { r.sprout.crowd = 0; }); no((r) => { r.sprout.turns = [0, 0, 1, 2]; }); no((r) => { r.capture[0] = 1.5; });
  no((r) => { r.flow.diff[0] = 0; }); no((r) => { r.sprout.min.pop(); }); no((r) => { r.retreat[0][0] = '1'; }); no((r) => { delete r.flow; });
  assert.throws(() => checkRule(null)); assert.throws(() => checkRule([]));
});

test('the score is repeatable, changes with the key, and a rule that never grows gets nothing', () => {
  const o = { fit: 20, test: 20 }, r = checkRule(BASELINE);
  assert.deepEqual(score(r, o), score(r, o)); assert.notDeepEqual(score(r, o).rows, score(r, { ...o, key: 'x' }).rows);
  const still = copy(BASELINE); still.sprout.min = still.sprout.min.map((x) => x.map(() => -1));
  const s = score(checkRule(still), o); assert.equal(s.lasting, 0); assert.equal(s.readable, 0);
  // a rule that never dies back keeps its scars: it looks different for ever and must be stopped by the gate
  const scar = copy(BASELINE); scar.retreat = scar.retreat.map((x) => x.map(() => -1));
  const k = score(checkRule(scar), o); assert.ok(k.raw.lasting > 50 && !k.pass && k.lasting === 0, JSON.stringify(k));
});
