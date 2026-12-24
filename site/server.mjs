// Growing Memory, the site: pages, sign-in with a Space Child account, entries, scoring, leaderboard.
// Settings (environment): SCORE_KEY (secret, 32 characters or more), DATA (folder), BASE (public address), PORT, HOST,
// AUTH_URL, APP (name at the sign-in service), PRIZE (one line shown on the leaderboard; nothing is shown without it).
import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { readFileSync, readdirSync, mkdirSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { setPriority } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join, extname } from 'node:path';
import { BASELINE, checkRule } from '../src/rule.mjs';

const here = dirname(fileURLToPath(import.meta.url)), env = process.env;
const BASE = env.BASE || 'http://localhost:5013', AUTH = env.AUTH_URL || 'https://spacechild.love', APP = env.APP || 'grow', PORT = Number(env.PORT) || 5013;
if (!env.SCORE_KEY || env.SCORE_KEY.length < 32) { console.error('SCORE_KEY is missing or shorter than 32 characters'); process.exit(1); }
const PER_DAY = 5, READABLE_FROM = 5, WAITING_MOST = 50, DAY = 864e5, SESSION = 30 * DAY, SCORE_LIMIT = Number(env.SCORE_LIMIT_MS) || 6e5;
const DATA = env.DATA || join(here, 'data'); mkdirSync(DATA, { recursive: true });
const db = new DatabaseSync(join(DATA, 'grow.db'));
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS people(id TEXT PRIMARY KEY, name TEXT, made INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY, person TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS keys(id INTEGER PRIMARY KEY, hash TEXT UNIQUE NOT NULL, person TEXT NOT NULL REFERENCES people(id) ON DELETE CASCADE, label TEXT NOT NULL, made INTEGER NOT NULL, used INTEGER);
CREATE TABLE IF NOT EXISTS entries(id INTEGER PRIMARY KEY, person TEXT, kind TEXT NOT NULL CHECK(kind IN ('person','agent','house')), name TEXT NOT NULL, agent TEXT, how TEXT NOT NULL,
 rule TEXT NOT NULL, digest TEXT UNIQUE NOT NULL, at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'waiting', tries INTEGER NOT NULL DEFAULT 0, lasting REAL, readable REAL, detail TEXT, checked INTEGER NOT NULL DEFAULT 0,
 led TEXT NOT NULL DEFAULT '', hidden INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS entries_person ON entries(person, at);`);
const q = Object.fromEntries(Object.entries({
  person: 'SELECT * FROM people WHERE id=?', addPerson: 'INSERT INTO people(id,made) VALUES(?,?) ON CONFLICT DO NOTHING', name: 'UPDATE people SET name=? WHERE id=?', nameTaken: 'SELECT 1 x FROM people WHERE lower(name)=lower(?) AND id<>?',
  addSession: 'INSERT INTO sessions VALUES(?,?,?)', session: 'SELECT person FROM sessions WHERE hash=? AND until>?', endSession: 'DELETE FROM sessions WHERE hash=?', oldSessions: 'DELETE FROM sessions WHERE until<?',
  addKey: 'INSERT INTO keys(hash,person,label,made) VALUES(?,?,?,?)', key: 'SELECT * FROM keys WHERE hash=?', keyUsed: 'UPDATE keys SET used=? WHERE id=?', keys: 'SELECT id,label,made,used FROM keys WHERE person=? ORDER BY id', endKey: 'DELETE FROM keys WHERE id=? AND person=?',
  add: 'INSERT INTO entries(person,kind,name,agent,how,rule,digest,at) VALUES(?,?,?,?,?,?,?,?)', entry: 'SELECT * FROM entries WHERE id=?', byDigest: 'SELECT id FROM entries WHERE digest=?', mine: 'SELECT * FROM entries WHERE person=? ORDER BY id DESC LIMIT 50',
  today: "SELECT count(*) n, min(at) first FROM entries WHERE person=? AND at>? AND status<>'failed'", waiting: "SELECT count(*) n FROM entries WHERE status IN ('waiting','scoring')", next: "SELECT * FROM entries WHERE status='waiting' ORDER BY id LIMIT 1",
  scoring: "UPDATE entries SET status='scoring', tries=tries+1 WHERE id=?", back: "UPDATE entries SET status='waiting' WHERE status='scoring'", failed: "UPDATE entries SET status=? WHERE id=?",
  scored: "UPDATE entries SET status='scored', lasting=?, readable=?, detail=?, checked=?, led=? WHERE id=?",
  leftBehind: "UPDATE entries SET name='Withdrawn', agent=NULL, how='The person who sent this in has left.', person=NULL WHERE person=? AND led<>''", drop: 'DELETE FROM entries WHERE person=?', dropPerson: 'DELETE FROM people WHERE id=?',
}).map(([k, v]) => [k, db.prepare(v)]));
const best = { lasting: db.prepare("SELECT max(lasting) v FROM entries WHERE status='scored' AND checked=1 AND hidden=0"), readable: db.prepare("SELECT max(readable) v FROM entries WHERE status='scored' AND checked=1 AND hidden=0") };
const top = { lasting: db.prepare("SELECT * FROM entries WHERE status='scored' AND hidden=0 ORDER BY lasting DESC, id LIMIT 25"), readable: db.prepare(`SELECT * FROM entries WHERE status='scored' AND hidden=0 AND readable>=${READABLE_FROM} ORDER BY readable DESC, id LIMIT 25`) };
const hash = (s) => createHash('sha256').update(s).digest('hex'), token = () => randomBytes(32).toString('base64url');

// ---- scoring: one at a time, in a process of the lowest priority
let child = null;
function runScore(rule, set) {
  return new Promise((done, fail) => {
    child = spawn(process.execPath, [join(here, 'score-child.mjs')], { stdio: ['pipe', 'pipe', 'ignore'], env: { PATH: env.PATH, SCORE_KEY: env.SCORE_KEY, PAIRS_FIT: env.PAIRS_FIT || '', PAIRS_TEST: env.PAIRS_TEST || '' } });
    try { setPriority(child.pid, 19); } catch { /* it still runs */ }
    let out = ''; const stop = setTimeout(() => child?.kill('SIGKILL'), SCORE_LIMIT);
    child.stdout.on('data', (d) => { out += d; }); child.on('error', fail); child.stdin.on('error', () => {});
    child.on('close', (code) => { clearTimeout(stop); child = null; try { if (code !== 0) throw new Error('scorer ended with ' + code); done(JSON.parse(out)); } catch (e) { fail(e); } });
    child.stdin.end(JSON.stringify({ rule, set }));
  });
}
let busy = false;
async function work() {
  if (busy) return; busy = true;
  try {
    for (let e; (e = q.next.get());) {
      q.scoring.run(e.id);
      try {
        const rule = JSON.parse(e.rule), one = await runScore(rule, 'board'), lead = { lasting: best.lasting.get().v ?? -1, readable: Math.max(READABLE_FROM, best.readable.get().v ?? 0) };
        let { lasting, readable } = one, checked = 0;
        // Whoever would take a lead is scored again on other pairs, and keeps the lower of the two scores.
        if (e.kind === 'house' || lasting > lead.lasting || readable > lead.readable) { const two = await runScore(rule, 'check'); lasting = Math.min(lasting, two.lasting); readable = Math.min(readable, two.readable); checked = 1; }
        const led = [lasting > lead.lasting && 'lasting', readable > lead.readable && 'readable'].filter(Boolean).join();
        q.scored.run(lasting, readable, JSON.stringify({ equalEnds: one.equalEnds, aloneDiffers: one.aloneDiffers, rows: one.rows.map((r) => ({ quiet: r.quiet, differ: r.differ, right: r.right })) }), checked, led, e.id);
        console.log(`entry ${e.id} lasting ${lasting} readable ${readable}${led ? ' leads ' + led : ''}`);
      } catch (err) { console.error(`entry ${e.id} not scored: ${err.message}`); if (closing) break; q.failed.run(e.tries >= 2 ? 'failed' : 'waiting', e.id); }
    }
  } finally { busy = false; }
}
let closing = false;

// ---- the two entries of our own that everybody is measured against
const known = JSON.parse(readFileSync(join(here, '../known/lasting-73.json'), 'utf8'));
for (const [name, how, rule] of [["Today's rule", 'The last growth law of SpaceChild Morphogenesis, scm.e31.crowded 0.1.0.', BASELINE], ['Longest lasting at the start', 'Found by SpaceChild Labs in ten minutes of automatic search, looking only for lasting.', known]]) {
  const t = JSON.stringify(checkRule(rule)); if (!q.byDigest.get(hash(t))) q.add.run(null, 'house', name, null, how, t, hash(t), Date.now());
}
q.back.run();

// ---- requests
class Stop extends Error { constructor(status, message, more) { super(message); this.status = status; this.more = more; } }
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml' };
const files = new Map([...['public', '../src'].flatMap((d) => readdirSync(join(here, d)).map((f) => [d === 'public' ? '/' + f : '/src/' + f, join(here, d, f)])), ['/known.json', join(here, '../known/lasting-73.json')]]
  .map(([at, p]) => { const body = readFileSync(p); return [at, { body, type: TYPES[extname(p)] || 'application/octet-stream', tag: `"${hash(body).slice(0, 20)}"` }]; }));
files.set('/', files.get('/index.html'));
const SECURE = BASE.startsWith('https:'), cookie = (n, v, age, path = '/') => `${n}=${v}; Path=${path}; HttpOnly; SameSite=Lax; Max-Age=${age}${SECURE ? '; Secure' : ''}`;
const cookies = (req) => Object.fromEntries((req.headers.cookie || '').split(/; */).filter((c) => c.includes('=')).map((c) => [c.slice(0, c.indexOf('=')), c.slice(c.indexOf('=') + 1)]));
const HEAD = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Content-Security-Policy': "default-src 'none'; script-src 'self'; worker-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'", ...(SECURE ? { 'Strict-Transport-Security': 'max-age=31536000' } : {}) };
const seen = new Map(); setInterval(() => { seen.clear(); q.oldSessions.run(Date.now()); }, 6e4).unref();
const slow = (who, most) => { const n = (seen.get(who) || 0) + 1; seen.set(who, n); if (n > most) throw new Stop(429, 'Too many requests. Wait a minute.'); };
async function body(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw new Stop(415, 'Send JSON, with Content-Type: application/json.');
  let t = '', n = 0; for await (const c of req) { n += c.length; if (n > 16384) throw new Stop(413, 'Too much: 16 KB at most.'); t += c.toString('latin1'); }
  try { const v = JSON.parse(Buffer.from(t, 'latin1').toString('utf8')); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch { /* said below */ }
  throw new Stop(400, 'That is not a JSON object.');
}
/** Who asks: { person, key } or null. A key works only where `keys` allows it; a browser must come from our own page to change anything. */
function who(req, { keys = false } = {}) {
  const bearer = /^Bearer (grow_[\w-]{43})$/.exec(req.headers.authorization || '');
  if (bearer) { const k = keys && q.key.get(hash(bearer[1])); if (!k) throw new Stop(401, 'That key is not valid here.'); q.keyUsed.run(Date.now(), k.id); return { person: q.person.get(k.person), key: k }; }
  if (req.headers.authorization) throw new Stop(401, 'Send the key as: Authorization: Bearer grow_...');
  const s = cookies(req).grow_session, row = s && q.session.get(hash(s), Date.now());
  if (!row) return null;
  if (req.method !== 'GET' && req.headers.origin !== BASE) throw new Stop(403, 'This has to come from the Growing Memory page.');
  return { person: q.person.get(row.person), key: null };
}
const need = (w) => { if (!w) throw new Stop(401, 'Sign in first.'); return w; };
// Letters, digits, plain punctuation and spaces; nothing invisible, nothing that turns the direction of text.
const line = (v, lo, hi, what) => { const s = typeof v === 'string' ? v.normalize('NFC').replace(/\s+/g, ' ').trim() : ''; if ([...s].length < lo || [...s].length > hi || /[\p{C}\p{Zl}\p{Zp}]/u.test(s)) throw new Stop(400, `${what}: ${lo} to ${hi} characters.`); return s; };
const nameOf = (v, what) => { const s = line(v, 2, 40, what); if (/https?:|www\.|@|space ?child|^today's rule$|^withdrawn$/i.test(s)) throw new Stop(400, `${what}: please choose another one, without links or our own names.`); return s; };
const round = (v) => (v === null ? null : Math.round(v * 10) / 10);
const forAll = (e) => ({ id: e.id, name: e.name, kind: e.kind, agent: e.agent, at: e.at, lasting: round(e.lasting), readable: round(e.readable), led: e.led ? e.led.split(',') : [], checked: !!e.checked, open: e.kind === 'house' || e.led !== '' });
const forOwner = (e) => ({ ...forAll(e), status: e.status, hidden: !!e.hidden, how: e.how, detail: e.detail ? JSON.parse(e.detail) : null });
const left = (p) => { const t = q.today.get(p.id, Date.now() - DAY); return { left: Math.max(0, PER_DAY - t.n), again: t.n >= PER_DAY ? t.first + DAY : null }; };

const api = {
  'GET /api/board': () => ({ lasting: top.lasting.all().map(forAll), readable: top.readable.all().map(forAll), readableFrom: READABLE_FROM, waiting: q.waiting.get().n, prize: env.PRIZE || null }),
  'GET /api/me': (req) => { const w = who(req); if (!w) return { in: false }; return { in: true, name: w.person.name, perDay: PER_DAY, ...left(w.person), entries: q.mine.all(w.person.id).map(forOwner), keys: q.keys.all(w.person.id) }; },
  'POST /api/enter': async (req) => {
    const w = need(who(req, { keys: true })), b = await body(req), agent = w.key ? true : b.agent !== undefined && b.agent !== null && b.agent !== '';
    let rule; try { rule = checkRule(b.rule); } catch (e) { throw new Stop(400, 'The rule: ' + e.message + '.'); }
    const how = line(b.how, 10, 600, 'How you found it'), name = b.name === undefined && w.person.name ? w.person.name : nameOf(b.name, 'Your name on the board'), by = agent ? nameOf(b.agent ?? w.key?.label, "The agent's name") : null;
    const text = JSON.stringify(rule), digest = hash(text);
    if (q.byDigest.get(digest)) throw new Stop(409, 'This exact rule has been entered before.');
    if (q.nameTaken.get(name, w.person.id)) throw new Stop(409, 'Somebody else uses that name.');
    const l = left(w.person); if (!l.left) throw new Stop(429, `That was ${PER_DAY} entries in 24 hours. The next one is possible at ${new Date(l.again).toISOString()}.`, { again: l.again });
    if (q.waiting.get().n >= WAITING_MOST) throw new Stop(503, 'Many rules are waiting to be scored. Try again in an hour.');
    if (name !== w.person.name) { if (w.key && w.person.name) throw new Stop(403, 'A key cannot change the name on the board.'); q.name.run(name, w.person.id); }
    const id = Number(q.add.run(w.person.id, agent ? 'agent' : 'person', name, by, how, text, digest, Date.now()).lastInsertRowid);
    work(); return { id, status: 'waiting', left: l.left - 1 };
  },
  'POST /api/keys': async (req) => { const w = need(who(req)), b = await body(req), label = nameOf(b.label, "The agent's name"); if (q.keys.all(w.person.id).length >= 5) throw new Stop(409, 'Five keys at most. Remove one first.'); const k = 'grow_' + token(); q.addKey.run(hash(k), w.person.id, label, Date.now()); return { key: k }; },
  'POST /api/keys/remove': async (req) => { const w = need(who(req)), b = await body(req); if (!Number.isInteger(b.id) || !q.endKey.run(b.id, w.person.id).changes) throw new Stop(404, 'No such key.'); return { ok: true }; },
  'POST /api/leave': async (req) => { const w = need(who(req)), b = await body(req); if (b.sure !== true) throw new Stop(400, 'Say {"sure": true}.'); db.exec('BEGIN'); try { q.leftBehind.run(w.person.id); q.drop.run(w.person.id); q.dropPerson.run(w.person.id); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } return { ok: true }; },
  'POST /api/out': (req, res) => { const s = cookies(req).grow_session; need(who(req)); q.endSession.run(hash(s)); res.setHeader('Set-Cookie', cookie('grow_session', '', 0)); return { ok: true }; },
};
async function signIn(req, res, url) {
  if (url.pathname === '/sso/start') {
    const state = token(), back = new URL(BASE + '/sso/callback'); back.searchParams.set('state', state);
    res.setHeader('Set-Cookie', cookie('grow_state', state, 900, '/sso')); res.writeHead(302, { Location: `${AUTH}/api/space-child-auth/sso/authorize?${new URLSearchParams({ subdomain: APP, callback: back.href })}`, 'Cache-Control': 'no-store' }); return res.end();
  }
  const had = Buffer.from(cookies(req).grow_state || ''), got = Buffer.from(url.searchParams.get('state') || ''), code = url.searchParams.get('code');
  const go = (to, extra = []) => { res.setHeader('Set-Cookie', [cookie('grow_state', '', 0, '/sso'), ...extra]); res.writeHead(302, { Location: to, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' }); res.end(); };
  if (!code || !had.length || had.length !== got.length || !timingSafeEqual(had, got)) return go('/?signin=again#enter');
  let id = null;
  try {
    const r = await fetch(`${AUTH}/api/space-child-auth/sso/token`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, subdomain: APP }), signal: AbortSignal.timeout(15000), redirect: 'error' });
    const d = await r.json(); if (r.ok && (typeof d.user?.id === 'string' || Number.isInteger(d.user?.id))) id = String(d.user.id); else console.error('sign-in refused with', r.status);
  } catch (e) { console.error('sign-in failed:', e.name); }
  if (!id || id.length > 100) return go('/?signin=failed#enter');
  // Only the account number is kept: no address, no real name, none of the tokens.
  const s = token(); q.addPerson.run(id, Date.now()); q.addSession.run(hash(s), id, Date.now() + SESSION); go('/#enter', [cookie('grow_session', s, SESSION / 1000)]);
}
const server = createServer(async (req, res) => {
  for (const [k, v] of Object.entries(HEAD)) res.setHeader(k, v);
  const json = (status, v) => { const t = JSON.stringify(v); res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(t) }); res.end(req.method === 'HEAD' ? undefined : t); };
  try {
    const url = new URL(req.url, 'http://x'), ip = req.headers['x-real-ip'] || req.socket.remoteAddress, method = req.method === 'HEAD' ? 'GET' : req.method;
    if (url.pathname === '/sso/start' || url.pathname === '/sso/callback') { if (method !== 'GET') throw new Stop(405, 'GET only.'); slow('s' + ip, 20); return await signIn(req, res, url); }
    if (url.pathname.startsWith('/api/')) {
      slow('a' + ip, 120);
      const one = /^\/api\/(entry|rule)\/(\d{1,9})$/.exec(url.pathname);
      if (one && method === 'GET') {
        const e = q.entry.get(Number(one[2])), w = who(req, { keys: true }), own = e && w && e.person === w.person.id;
        if (!e || (!own && (e.hidden || !forAll(e).open))) throw new Stop(404, 'No such entry, or its rule is not public.');
        return json(200, one[1] === 'rule' ? JSON.parse(e.rule) : { ...(own ? forOwner(e) : { ...forAll(e), how: e.how, detail: e.detail ? JSON.parse(e.detail) : null }), rule: JSON.parse(e.rule) });
      }
      const f = api[method + ' ' + url.pathname]; if (!f) throw new Stop(404, 'No such address. See /llms.txt.');
      return json(200, await f(req, res));
    }
    if (url.pathname === '/healthz') return json(200, { ok: true, waiting: q.waiting.get().n });
    const f = files.get(url.pathname); if (!f || method !== 'GET') { res.writeHead(f ? 405 : 404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end(f ? 'GET only.\n' : 'Nothing here. The page is at /, and /llms.txt tells agents how to enter.\n'); }
    const h = { 'Content-Type': f.type, ETag: f.tag, 'Cache-Control': 'no-cache' }; if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, h); return res.end(); }
    res.writeHead(200, { ...h, 'Content-Length': f.body.length }); res.end(req.method === 'HEAD' ? undefined : f.body);
  } catch (e) {
    if (res.headersSent) return res.destroy(); if (!(e instanceof Stop)) console.error('error at', req.url.split('?')[0], e);
    if (e.status === 413) res.setHeader('Connection', 'close'); json(e.status || 500, { error: e instanceof Stop ? e.message : 'Something went wrong here. It has been noted.', ...e.more });
  }
});
server.requestTimeout = 20000; server.headersTimeout = 10000;
server.listen(PORT, env.HOST || '127.0.0.1', () => { console.log(`growing-memory at ${BASE}, port ${PORT}`); work(); });
for (const s of ['SIGTERM', 'SIGINT']) process.on(s, () => { closing = true; child?.kill('SIGKILL'); server.close(); server.closeAllConnections(); q.back.run(); db.close(); process.exit(0); });
