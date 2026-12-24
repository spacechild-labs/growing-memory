import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { BASELINE } from '../src/rule.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), DATA = mkdtempSync(join(tmpdir(), 'grow-')), PORT = 5913, BASE = `http://127.0.0.1:${PORT}`, KEY = 'test-only-'.repeat(4);
let auth, site, codes = new Map(), log = '';
const copy = (r) => JSON.parse(JSON.stringify(r)), wait = (ms) => new Promise((r) => setTimeout(r, ms));
let n = 0; const fresh = () => { const r = copy(BASELINE); r.sprout.min[4][4] = 3 + n % 20; r.sprout.min[4][3] = 3 + Math.floor(n / 20); n++; return r; };
async function start() {
  site = spawn(process.execPath, ['site/server.mjs'], { cwd: root, env: { ...process.env, SCORE_KEY: KEY, DATA, BASE, PORT: String(PORT), AUTH_URL: `http://127.0.0.1:${auth.address().port}`, PAIRS_FIT: '6', PAIRS_TEST: '6', PRIZE: '' } });
  site.stdout.on('data', (d) => { log += d; }); site.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 100; i++) { try { if ((await fetch(BASE + '/healthz')).ok) return; } catch { /* not yet */ } await wait(100); }
  throw new Error('the site did not start: ' + log);
}
before(async () => {
  auth = createServer(async (req, res) => { let t = ''; for await (const c of req) t += c; const { code, subdomain } = JSON.parse(t), id = subdomain === 'grow' && codes.get(code); codes.delete(code); res.writeHead(id ? 200 : 401, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(id ? { access_token: 'SECRET-TOKEN', user: { id, email: 'someone@private.example', firstName: 'Real', lastName: 'Name' } } : { error: 'no' })); });
  await new Promise((r) => auth.listen(0, '127.0.0.1', r)); await start();
});
after(async () => { site.kill(); await new Promise((r) => site.on('close', r)); auth.close(); rmSync(DATA, { recursive: true, force: true }); });

const jar = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');
async function signIn(id) {
  const a = await fetch(BASE + '/sso/start', { redirect: 'manual' }), to = new URL(a.headers.get('location')), back = new URL(to.searchParams.get('callback'));
  assert.equal(to.searchParams.get('subdomain'), 'grow'); assert.equal(back.origin + back.pathname, BASE + '/sso/callback');
  const code = 'c' + Math.random(); codes.set(code, id); back.searchParams.set('code', code); back.searchParams.set('subdomain', 'grow');
  const b = await fetch(back, { redirect: 'manual', headers: { Cookie: jar(a) } }); assert.equal(b.headers.get('location'), '/#enter'); return jar(b);
}
const call = async (path, { cookie, key, body, origin = BASE, raw } = {}) => { const r = await fetch(BASE + path, { method: body || raw ? 'POST' : 'GET', headers: { ...(body || raw ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(origin ? { Origin: origin } : {}), ...(key ? { Authorization: 'Bearer ' + key } : {}) }, body: raw ?? (body && JSON.stringify(body)) }); return { s: r.status, d: await r.json() }; };
const how = 'I moved one number and looked at what happened.';
const settled = async () => { for (let i = 0; i < 300; i++) { if ((await call('/api/board')).d.waiting === 0) return; await wait(100); } throw new Error('scoring never ended: ' + log); };

test('our own two rules are scored first, and the longer lasting one leads', async () => {
  await settled(); const { d } = await call('/api/board');
  assert.deepEqual(d.lasting.map((e) => [e.name, e.kind, e.open, e.checked]), [['Longest lasting at the start', 'house', true, true], ["Today's rule", 'house', true, true]]);
  assert.ok(d.lasting[0].lasting > d.lasting[1].lasting + 20); assert.equal(d.prize, null);
});
test('pages: what exists is there, what does not is a 404, and nothing outside the lists is served', async () => {
  for (const p of ['/', '/app.js', '/style.css', '/scorer.js', '/src/score.mjs', '/src/sha.mjs', '/known.json', '/llms.txt', '/robots.txt', '/icon.svg']) assert.equal((await fetch(BASE + p)).status, 200, p);
  for (const p of ['/nothing', '/.well-known/agent.json', '/server.mjs', '/site/server.mjs', '/data/grow.db', '/src/', '/src/../site/server.mjs', '/%2e%2e/package.json', '/api/none']) assert.equal((await fetch(BASE + p)).status, 404, p);
  const h = (await fetch(BASE + '/')).headers; assert.match(h.get('content-security-policy'), /script-src 'self';/); assert.equal(h.get('x-content-type-options'), 'nosniff');
});
test('sign-in needs our own state, a good code, and keeps nothing but the account number', async () => {
  const no = await fetch(BASE + '/sso/callback?code=x&state=y', { redirect: 'manual' }); assert.equal(no.headers.get('location'), '/?signin=again#enter');
  const a = await fetch(BASE + '/sso/start', { redirect: 'manual' }), back = new URL(new URL(a.headers.get('location')).searchParams.get('callback')); back.searchParams.set('code', 'made-up');
  const bad = await fetch(back, { redirect: 'manual', headers: { Cookie: jar(a) } }); assert.equal(bad.headers.get('location'), '/?signin=failed#enter');
  const c = await signIn('u-keep'); assert.equal((await call('/api/me', { cookie: c })).d.in, true); assert.equal((await call('/api/me')).d.in, false);
  const db = new DatabaseSync(join(DATA, 'grow.db'), { readOnly: true }), all = JSON.stringify(['people', 'sessions', 'keys', 'entries'].map((t) => db.prepare('SELECT * FROM ' + t).all())); db.close();
  assert.ok(!/private\.example|SECRET-TOKEN|Real/.test(all + log)); assert.ok(!all.includes(c.split('=')[1]), 'the session itself is not stored');
});
test('entering: who may, what is refused, what the owner and others see', async () => {
  const c = await signIn('u1'), rule = fresh(), good = { rule, how, name: 'Ada' };
  assert.equal((await call('/api/enter', { body: good })).s, 401);
  assert.equal((await call('/api/enter', { cookie: c, body: good, origin: 'https://evil.example' })).s, 403); assert.equal((await call('/api/enter', { cookie: c, body: good, origin: null })).s, 403);
  for (const b of [{ ...good, rule: { ...rule, x: 1 } }, { ...good, rule: null }, { ...good, how: 'short' }, { ...good, name: 'x' }, { ...good, name: 'see http://spam.example' }, { ...good, name: 'SpaceChild Labs' }, { ...good, name: 'a\u202Eb c' }, { ...good, agent: 7 }]) assert.equal((await call('/api/enter', { cookie: c, body: b })).s, 400, JSON.stringify(b).slice(0, 80));
  assert.equal((await call('/api/enter', { cookie: c, raw: '[1]' })).s, 400); assert.equal((await call('/api/enter', { cookie: c, raw: '{"a":"' + 'x'.repeat(20000) + '"}' })).s, 413);
  const r = await call('/api/enter', { cookie: c, body: good }); assert.equal(r.s, 200, JSON.stringify(r.d)); assert.equal(r.d.left, 4);
  assert.equal((await call('/api/enter', { cookie: c, body: good })).s, 409);
  const other = await signIn('u2'); assert.equal((await call('/api/enter', { cookie: other, body: { rule: fresh(), how, name: 'ada' } })).s, 409, 'a taken name');
  await settled(); const mine = (await call('/api/entry/' + r.d.id, { cookie: c })).d; assert.equal(mine.status, 'scored'); assert.deepEqual(mine.rule, rule); assert.equal(mine.detail.rows.length, 6);
  assert.equal((await call('/api/entry/' + r.d.id, { cookie: other })).s, 404); assert.equal((await call('/api/rule/' + r.d.id)).s, 404);
  const row = (await call('/api/board')).d.lasting.find((e) => e.id === r.d.id); assert.equal(row.name, 'Ada'); assert.equal(row.kind, 'person'); assert.ok(!('how' in row) && !('person' in row));
  assert.deepEqual((await call('/api/rule/2')).d.schema, BASELINE.schema);
});
test('an agent enters with a key, shares the five a day, and the key can do nothing else', async () => {
  const c = await signIn('u3'); const k = (await call('/api/keys', { cookie: c, body: { label: 'Moss' } })).d.key; assert.match(k, /^grow_/);
  const first = await call('/api/enter', { key: k, origin: null, body: { rule: fresh(), how, name: 'Grace' } }); assert.equal(first.s, 200, JSON.stringify(first.d));
  for (let i = 0; i < 4; i++) assert.equal((await call('/api/enter', i % 2 ? { key: k, origin: null, body: { rule: fresh(), how } } : { cookie: c, body: { rule: fresh(), how } })).s, 200);
  const no = await call('/api/enter', { key: k, origin: null, body: { rule: fresh(), how } }); assert.equal(no.s, 429); assert.ok(no.d.again > Date.now());
  for (const [p, body] of [['/api/me'], ['/api/keys', { label: 'Two' }], ['/api/leave', { sure: true }]]) assert.equal((await call(p, { key: k, origin: null, body })).s, 401, p);
  assert.equal((await call('/api/entry/' + first.d.id, { key: k })).s, 200); await settled();
  const row = (await call('/api/board')).d.lasting.find((e) => e.id === first.d.id); assert.deepEqual([row.kind, row.agent, row.name], ['agent', 'Moss', 'Grace']);
  const id = (await call('/api/me', { cookie: c })).d.keys[0].id; const other = await signIn('u4'); assert.equal((await call('/api/keys/remove', { cookie: other, body: { id } })).s, 404);
  assert.equal((await call('/api/keys/remove', { cookie: c, body: { id } })).s, 200); assert.equal((await call('/api/enter', { key: k, origin: null, body: { rule: fresh(), how } })).s, 401);
});
test('an entry survives a restart in the middle of scoring', async () => {
  const c = await signIn('u5'), r = await call('/api/enter', { cookie: c, body: { rule: fresh(), how, name: 'Lin' } }); await wait(150);
  site.kill(); await new Promise((x) => site.on('close', x)); await start(); await settled();
  assert.equal((await call('/api/entry/' + r.d.id, { cookie: c })).d.status, 'scored');
});
test('hiding, signing out, and leaving', async () => {
  const c = await signIn('u6'), r = await call('/api/enter', { cookie: c, body: { rule: fresh(), how, name: 'Rude Name' } }); await settled();
  const run = (...a) => new Promise((done) => spawn(process.execPath, ['site/admin.mjs', ...a], { cwd: root, env: { ...process.env, DATA } }).on('close', done));
  await run('hide', String(r.d.id)); assert.ok(!(await call('/api/board')).d.lasting.some((e) => e.id === r.d.id));
  assert.equal((await call('/api/leave', { cookie: c, body: {} })).s, 400); assert.equal((await call('/api/leave', { cookie: c, body: { sure: true } })).s, 200); assert.equal((await call('/api/me', { cookie: c })).d.in, false);
  const db = new DatabaseSync(join(DATA, 'grow.db'), { readOnly: true }); assert.equal(db.prepare("SELECT count(*) n FROM entries WHERE person='u6' OR name='Rude Name'").get().n, 0); db.close();
  const d = await signIn('u7'); assert.equal((await call('/api/out', { cookie: d, body: {} })).s, 200); assert.equal((await call('/api/me', { cookie: d })).d.in, false);
});
test('the secret key reaches no page, answer or log', async () => {
  assert.ok(!log.includes(KEY)); for (const f of ['app.js', 'index.html', 'scorer.js', 'llms.txt']) assert.ok(!/SCORE_KEY/.test(readFileSync(join(root, 'site/public', f), 'utf8')));
});
