import * as R1 from '/src/rule.mjs';
import * as L1 from '/src/law.mjs';
import * as P1 from '/src/pairs.mjs';
import * as S1 from '/src/score.mjs';
const $ = (i) => document.getElementById(i), copyOf = (r) => JSON.parse(JSON.stringify(r)), E = { ...R1, ...L1, ...P1, ...S1 }, F = E.OPEN, base = E.checkRule(E.BASELINE), long = E.checkRule(await (await fetch('/known.json')).json());
const S = { mine: copyOf(long), which: 'base', quiet: 10, n: 3, past: [], result: null };
const rules = () => ({ base, long, mine: S.mine });
let sim, at = 0, rest = 0, playing = !matchMedia('(prefers-reduced-motion:reduce)').matches;

function simulate() {
  const p = E.pair('show/' + S.n, S.quiet), rule = rules()[S.which], end = p.last + 50;
  const side = (feeds) => { const b = E.makeBoard(), out = []; for (let t = 0; t <= end; t++) { E.tick(b, feeds.filter((f) => f[0] === t).map((f) => [f[1], f[2]]), rule); out.push({ res: b.res.slice(), link: b.link.slice(), head: b.head.slice(), fed: feeds.filter((f) => f[0] === t).map((f) => f[1]) }); } return out; };
  sim = { p, end, a: side(p.a), b: side(p.b) };
  sim.apart = sim.a.map((f, t) => { let n = 0; for (let c = 0; c < 64; c++) n += (f.res[c] >= 0) !== (sim.b[t].res[c] >= 0); return n; });
  const one = p.a.find((f) => f[1] === 1)[0] < p.a.find((f) => f[1] === 2)[0];
  $('capA').textContent = `body ${one ? 1 : 2} first`; $('capB').textContent = `body ${one ? 2 : 1} first`;
  $('trace').setAttribute('aria-valuemax', end); at = Math.min(at, end); draw();
}
function board(cv, f, g) {
  const w = cv.clientWidth, d = devicePixelRatio || 1; if (!w) return;
  if (cv.width !== Math.round(w * d)) cv.width = cv.height = Math.round(w * d);
  const x = cv.getContext('2d'), u = w / 8; x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, w, w);
  const X = (c) => ((c & 7) + .5) * u, Y = (c) => ((c >> 3) + .5) * u;
  x.fillStyle = '#4a3672'; for (let c = 0; c < 64; c++) if (f.res[c] < 0) { x.beginPath(); x.arc(X(c), Y(c), 1.6, 0, 7); x.fill(); }
  x.lineCap = 'round'; x.lineWidth = u * .3; x.strokeStyle = '#0090b8';
  for (let c = 0; c < 64; c++) for (let k = 0; k < 2; k++) if (f.link[c] >> k & 1) { const q = c + (k ? 8 : 1); x.beginPath(); x.moveTo(X(c), Y(c)); x.lineTo(X(q), Y(q)); x.stroke(); }
  for (let c = 0; c < 64; c++) {
    const here = f.res[c] >= 0, there = g.res[c] >= 0; if (!here && !there) continue;
    const r = u * (.24 + .16 * Math.min(1, Math.max(0, f.res[c]) / 14));
    if (!here) { x.strokeStyle = '#d957f2'; x.lineWidth = 2; x.setLineDash([3, 4]); x.beginPath(); x.arc(X(c), Y(c), u * .3, 0, 7); x.stroke(); x.setLineDash([]); continue; }
    x.fillStyle = there ? '#00d4ff' : '#d957f2'; x.beginPath(); x.arc(X(c), Y(c), f.head[c] === 4 ? u * .4 : r, 0, 7); x.fill();
    if (f.head[c] === 4) { x.fillStyle = '#07202a'; x.font = `700 ${Math.max(11, u * .42)}px "Space Grotesk",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; const p = E.PORTS.indexOf(c) + 1; x.fillText(p, X(c), Y(c) + 1);
      if (f.fed.includes(p)) { x.strokeStyle = '#ffcf33'; x.lineWidth = 3; x.beginPath(); x.arc(X(c), Y(c), u * .48, 0, 7); x.stroke(); } }
  }
}
function draw() {
  board($('A'), sim.a[at], sim.b[at]); board($('B'), sim.b[at], sim.a[at]);
  const cv = $('trace'), w = cv.clientWidth, h = 96, d = devicePixelRatio || 1, x = cv.getContext('2d'); if (!w) return;
  cv.width = Math.round(w * d); cv.height = h * d; x.setTransform(d, 0, 0, d, 0, 0);
  const s = w / (sim.end + 1), L = sim.p.last, q = S.quiet, band = (a, b, c) => { x.fillStyle = c; x.fillRect(a * s, 22, (b - a) * s, h - 22); };
  band(0, 12, '#2c1c4e'); band(12, 12 + q, '#170d28'); band(12 + q, L + 1, '#2c1c4e'); band(L + F, L + F + E.FRAMES, '#3d2a08');
  x.font = '500 13px "Space Grotesk",sans-serif'; x.textBaseline = 'middle'; const tag = (t, a, c, al = 'left') => { x.fillStyle = c; x.textAlign = al; x.fillText(t, a * s, 11); };
  tag('Meals', 0, '#b9aed2'); if (q >= 10) tag('Silence', 12 + q / 2, '#b9aed2', 'center'); if (w > 420) tag('Last meal', 13 + q, '#b9aed2'); tag('The reader looks', L + F + E.FRAMES / 2, '#ffcf33', 'center');
  const top = Math.max(4, ...sim.apart); sim.apart.forEach((n, t) => { if (!n) return; const k = (h - 28) * n / top; x.fillStyle = '#d957f2'; x.fillRect(t * s + .5, h - k, Math.max(1, s - 1), k); });
  x.fillStyle = '#fff'; x.fillRect((at + .5) * s - 1, 18, 2, h - 18); cv.setAttribute('aria-valuenow', at);
  const n = sim.apart[at], win = sim.apart.slice(L + F, L + F + E.FRAMES), seen = win.some(Boolean);
  const say = document.createElement('span'), b = document.createElement('b'); b.textContent = n ? `${n} ${n === 1 ? 'cell differs' : 'cells differ'}` : 'No difference';
  say.append(`Tick ${at}. `, b, at < L + F ? (n ? ' right now (magenta).' : ' right now.') : at < L + F + E.FRAMES ? ' while the reader looks.' : seen ? '. The past was still showing when the reader looked.' : '. By the time the reader looked, the past was gone.');
  $('now').replaceChildren(say);
}
$('quiet').innerHTML = E.QUIET.map((q) => `<option value="${q}">${q ? q + ' quiet ticks' : 'No silence'}</option>`).join('');
const seek = (e) => { const r = $('trace').getBoundingClientRect(); at = Math.max(0, Math.min(sim.end, Math.floor((e.clientX - r.left) / r.width * (sim.end + 1)))); pause(); draw(); };
const pause = (v = false) => { playing = v; $('play').textContent = v ? 'Pause' : 'Play'; };
$('trace').onpointerdown = (e) => { $('trace').setPointerCapture(e.pointerId); seek(e); }; $('trace').onpointermove = (e) => { if (e.buttons) seek(e); };
$('trace').onkeydown = (e) => { const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!k) return; e.preventDefault(); pause(); at = Math.max(0, Math.min(sim.end, at + k)); draw(); };
$('play').onclick = () => { if (at >= sim.end) at = 0; pause(!playing); }; $('other').onclick = () => { S.n++; at = 0; simulate(); };
$('quiet').onchange = (e) => { S.quiet = +e.target.value; at = 0; simulate(); }; $('which').onchange = (e) => { S.which = e.target.value; at = 0; simulate(); };
setInterval(() => { if (!playing || document.hidden) return; if (at < sim.end) { at++; draw(); rest = 0; } else if (++rest > 22) { rest = 0; at = 0; S.n++; simulate(); } }, 130);

// the table
const B5 = ['0', '1', '2', '3', '4'], perms = []; (function f(a, r) { r.length ? r.forEach((x) => f([...a, x], r.filter((y) => y !== x))) : perms.push(a); })([], [0, 1, 2, 3]);
const cell = (p, lo, hi, l) => `<input id="${p.replace(/\./g, '-')}" data-p="${p}" inputmode="numeric" autocomplete="off" data-lo="${lo}" data-hi="${hi}" aria-label="${l}">`;
const block = (t, why, rows, head, names, lo) => `<fieldset><legend>${t}</legend><div class="why">${why}</div><div class="grid"><span>${head}</span>${B5.map((n) => `<span class="c">${n}</span>`).join('')}${rows.map((p, i) => `<span>${names[i]}</span>${B5.map((_, k) => cell(p + '.' + k, lo[i], 31, `${t}, ${names[i]}, ${k}`)).join('')}`).join('')}</div></fieldset>`;
const way = ['ahead', 'right', 'back', 'left'];
$('form').innerHTML = block('Grow', 'Food a cell needs before it grows a neighbour. Across: how many of its four sides are taken. Down: its bonds.', B5.map((b) => 'sprout.min.' + b), 'Sides taken', B5.map((b) => b + (b === '1' ? ' bond' : ' bonds')), [-1, -1, -1, -1, -1])
 + `<fieldset class="few"><label>Most crowded spot allowed${cell('sprout.crowd', 1, 4, 'Most crowded spot allowed')}</label><label>Food given to a new cell${cell('sprout.gift', 0, 8, 'Food given to a new cell')}</label><label>Which way first<select id="turns">${perms.map((p) => `<option value="${p}">${p.map((d) => way[d]).join(', ')}</option>`).join('')}</select></label></fieldset>`
 + block('Die back', 'A loose end dies when it holds this much food or less. Across: sides taken.', ['retreat.0', 'retreat.1'], 'Sides taken', ['0 bonds', '1 bond'], [-1, -1])
 + block('Take over, and share', 'Take over: how much poorer a neighbour must be. Share: how much poorer the other end must be, and what a cell keeps for itself. Across: its bonds.', ['capture', 'flow.diff', 'flow.keep'], 'Bonds', ['Take over', 'Share when', 'Keep'], [-1, 1, 0]);
const get = (o, p) => p.split('.').reduce((v, k) => v[k], o), put = (o, p, v) => { const k = p.split('.'), l = k.pop(); get(o, k.join('.') || '')[l] = v; };
const root = (o, p) => (p ? get(o, p) : o), set = (o, p, v) => { const k = p.split('.'), l = k.pop(); root(o, k.join('.'))[l] = v; };
const fields = [...$('form').querySelectorAll('input')];
function show() { for (const i of fields) { const v = get(S.mine, i.dataset.p); i.value = v; i.classList.remove('bad'); i.classList.toggle('moved', v !== get(base, i.dataset.p)); } $('turns').value = String(S.mine.sprout.turns); $('undo').disabled = !S.past.length; }
function change(f) { S.past.push(copyOf(S.mine)); if (S.past.length > 100) S.past.shift(); f(S.mine); S.result = null; show(); result(); S.which = $('which').value = 'mine'; at = 0; simulate(); }
$('form').onsubmit = (e) => e.preventDefault();
$('form').onchange = (e) => {
  const i = e.target; if (i.id === 'turns') return change((r) => { r.sprout.turns = i.value.split(',').map(Number); });
  const t = i.value.trim().replace('−', '-'), v = Number(t);
  if (!/^-?\d{1,2}$/.test(t) || v < +i.dataset.lo || v > +i.dataset.hi) { i.classList.add('bad'); i.title = `A whole number from ${i.dataset.lo} to ${i.dataset.hi}`; $('out').textContent = `That box takes a whole number from ${i.dataset.lo} to ${i.dataset.hi}.`; return; }
  change((r) => set(r, i.dataset.p, v));
};
$('undo').onclick = () => { S.mine = S.past.pop(); S.result = null; show(); result(); simulate(); };
$('preset').onchange = (e) => { const k = e.target.value; if (k) change(() => { S.mine = copyOf(rules()[k]); }); e.target.value = ''; };
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(JSON.stringify(S.mine, null, 1)); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = "Couldn't copy"; } setTimeout(() => { $('copy').textContent = 'Copy the rule'; }, 1600); };

// the scorer, in a worker
let worker = null;
function result() {
  const r = S.result, el = $('out');
  if (!r) { el.innerHTML = ''; return marks(); }
  const mean = (f) => r.rows.reduce((n, x) => n + f(x), 0) / r.rows.length, done = r.rows.length === 6, ends = r.ends / r.rows.length, alone = r.alone / r.rows.length, pass = ends >= .99 && alone <= .01;
  r.lasting = pass ? 100 * mean((x) => x.differ) : 0; r.readable = pass ? Math.max(0, 100 * mean((x) => 2 * x.right - 1)) : 0; r.done = done;
  const old = [79, 42, 11, 1, 0, 0];
  el.innerHTML = `<div class="bars">${E.QUIET.map((q, i) => { const x = r.rows[i], v = x ? Math.round(100 * x.differ) : 0; return `<span>${q} quiet</span><span class="bar"><i style="width:${v}%"></i><u style="left:${old[i]}%"></u></span><span>${x ? v + '%' : '…'}</span>`; }).join('')}</div><p class="soft" style="font-size:15px">Pairs that still look different. The gold line is today's rule.</p>`
    + (done ? `<div class="big"><div><strong>${r.lasting.toFixed(0)}</strong>Lasting</div><div><strong>${r.readable.toFixed(0)}</strong>Readable</div></div><p style="margin-top:12px">${!pass ? (ends < .99 ? 'Score 0: the two forms don\'t end up the same, so this rule keeps a permanent scar.' : 'Score 0: a body remembers on its own, without meeting another.') : r.readable > 12 ? 'Readable above guessing on so few pairs may be luck. Score it in full with the code.' : 'Both checks passed. With this few pairs, expect several points of luck either way.'}</p>` : '<p>Scoring…</p>');
  marks();
}
$('run').onclick = () => {
  worker?.terminate(); worker = new Worker('/scorer.js', { type: 'module' }); S.result = { rows: [], ends: 0, alone: 0 }; const r = S.result; result();
  worker.onmessage = (m) => { if (S.result !== r) return worker.terminate(); r.rows.push(m.data.rows[0]); r.ends += m.data.equalEnds; r.alone += m.data.aloneDiffers; result(); };
  worker.onerror = () => { $('out').textContent = "The scorer couldn't start in this browser."; }; worker.postMessage(S.mine);
};
let B = null;
const el = (tag, cls, ...kids) => { const n = document.createElement(tag); if (cls) n.className = cls; n.append(...kids); return n; };
const day = (t) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
function use(id, name) { return async () => { const r = await call('/api/rule/' + id); if (r.error) return; change(() => { S.mine = E.checkRule(r); }); $('rule').scrollIntoView(); $('out').textContent = `This is now the rule of “${name}”. Change it and score it.`; }; }
function marks() {
  if (!B) return;
  for (const [box, k] of [['L', 'lasting'], ['R', 'readable']]) {
    const rows = B[k].map((e) => { const s = el('small', '', e.kind === 'house' ? 'From SpaceChild Labs' : e.kind === 'agent' ? `Found by an AI agent, ${e.agent}. ${day(e.at)}` : `Found by a person. ${day(e.at)}`); if (e.open) { const b = el('button', 'link', 'Try this rule'); b.onclick = use(e.id, e.name); s.append('. ', b); } return [e[k], el('li', '', el('span', '', e.name), el('b', '', e[k].toFixed(1)), s)]; });
    const y = S.result?.done && S.result; if (y && (k === 'lasting' || y.readable >= B.readableFrom)) rows.push([y[k], el('li', 'you', el('span', '', 'Your rule'), el('b', '', y[k].toFixed(1)), el('small', '', 'Practice pairs on this device'))]);
    $(box).replaceChildren(...(rows.length ? rows.sort((a, b) => b[0] - a[0]).map((x) => x[1]) : [el('li', '', el('span', '', 'Nobody yet'), el('b', '', '–'), el('small', '', 'The first rule to reach 5 leads.'))]));
  }
  $('prize').hidden = !B.prize; $('prize').textContent = B.prize || '';
}
const call = async (at, body) => { try { const r = await fetch(at, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); return await r.json(); } catch { return { error: "The site can't be reached. Check your connection and try again." }; } };
const loadBoard = async () => { const b = await call('/api/board'); if (!b.error) { B = b; marks(); } };

// entering
let me = { in: false }, timer = 0;
const say = (t, bad) => { $('say').textContent = t; $('say').classList.toggle('bad', !!bad); };
const STATUS = { waiting: 'Waiting to be scored', scoring: 'Being scored now', failed: "Couldn't be scored. It doesn't count for today; please try again." };
async function loadMe() {
  const m = await call('/api/me'); if (m.error) return; const first = !me.in; me = m;
  $('out-side').hidden = me.in; $('send').hidden = $('in-side').hidden = !me.in; if (!me.in) return;
  if (first) $('name').value = me.name || '';
  $('left').textContent = me.left ? `${me.left} of ${me.perDay} left in 24 hours` : `None left. The next at ${new Date(me.again).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`; $('sendit').disabled = !me.left;
  $('mine').replaceChildren(...(me.entries.length ? me.entries.map((e) => { const s = el('small', '', e.status === 'scored' ? `${e.led.length ? 'Has led ' + e.led.join(' and ') + '. ' : ''}${e.detail.equalEnds < .99 ? "Score 0: the forms don't end up the same. " : e.detail.aloneDiffers > .01 ? 'Score 0: a body remembers on its own. ' : ''}Readable ${e.readable < 5 ? 'no better than guessing' : e.readable.toFixed(1)}. ${e.how}` : STATUS[e.status]); return el('li', '', el('span', '', `No. ${e.id}, ${day(e.at)}${e.agent ? ', ' + e.agent : ''}`), el('b', '', e.status === 'scored' ? e.lasting.toFixed(1) : '…'), s); }) : [el('li', '', el('span', 'soft', 'None yet.'))]));
  $('keys').replaceChildren(...me.keys.map((k) => { const b = el('button', 'link', 'Remove'); b.onclick = async () => { await call('/api/keys/remove', { id: k.id }); loadMe(); }; return el('li', '', el('span', '', k.label), b, el('small', '', `Made ${day(k.made)}. ${k.used ? 'Last used ' + day(k.used) : 'Not used yet'}.`)); }));
  clearTimeout(timer); if (me.entries.some((e) => e.status === 'waiting' || e.status === 'scoring')) timer = setTimeout(async () => { await loadMe(); loadBoard(); }, 8000);
}
$('signin').onclick = () => { save(); location.href = '/sso/start'; };
$('jump').onclick = () => $('rule').scrollIntoView(); $('toenter').onclick = () => $('enter').scrollIntoView();
$('isagent').onchange = (e) => { $('agentrow').hidden = !e.target.checked; };
$('send').onsubmit = async (e) => {
  e.preventDefault(); if ($('isagent').checked && !$('agent').value.trim()) return say("Give the agent's name.", true);
  $('sendit').disabled = true; say('Sending…'); const r = await call('/api/enter', { rule: S.mine, how: $('how').value, name: $('name').value, ...($('isagent').checked ? { agent: $('agent').value } : {}) });
  $('sendit').disabled = false; if (r.error) return say(r.error, true); $('how').value = ''; save(); say(`Entry ${r.id} is in. Scoring takes about a minute; this page updates by itself.`); loadMe();
};
$('newkey').onclick = async () => {
  const r = await call('/api/keys', { label: $('keyname').value }); if (r.error) return $('fresh').replaceChildren(el('p', 'say bad', r.error)); $('keyname').value = '';
  const c = el('button', '', 'Copy the key'); c.onclick = async () => { try { await navigator.clipboard.writeText(r.key); c.textContent = 'Copied'; } catch { c.textContent = "Couldn't copy"; } };
  $('fresh').replaceChildren(el('p', '', 'Copy it now. It is shown only once.'), el('code', 'key', r.key), c); loadMe();
};
$('signout').onclick = async () => { await call('/api/out', {}); location.reload(); };
$('leave').onclick = async (e) => { if (e.target.dataset.sure !== '1') { e.target.dataset.sure = '1'; e.target.textContent = 'Really delete? Press again'; setTimeout(() => { e.target.dataset.sure = ''; e.target.textContent = 'Leave and delete my entries'; }, 5000); return; } const r = await call('/api/leave', { sure: true }); if (r.error) return say(r.error, true); location.reload(); };
const pic = (s) => `<svg viewBox="0 0 150 90" aria-hidden="true">${s}</svg>`, dot = (x, y, c = '#00d4ff', r = 9) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`;
$('steps').innerHTML = [
  [pic([0, 1, 2, 3, 4].map((i) => [0, 1, 2].map((k) => `<rect x="${8 + i * 27}" y="${8 + k * 27}" width="22" height="22" rx="4" fill="${i === 3 && k === 1 ? '#ffcf33' : '#3b2a5c'}"/>`).join('')).join('')), 'You send a table', 'People and AI agents can both enter, five times a day.'],
  [pic(`<path d="M20 45h38M92 45h38" stroke="#0090b8" stroke-width="9" stroke-linecap="round"/>${dot(20, 45)}${dot(58, 45)}${dot(92, 45)}${dot(130, 45)}${dot(75, 18, '#d957f2')}`), 'It is scored on secret pairs', 'Thousands of forms nobody has seen. Whoever would take the lead is scored again on others, and keeps the lower score.'],
  [pic(`<rect x="10" y="52" width="34" height="30" fill="#3b2a5c"/><rect x="58" y="34" width="34" height="48" fill="#0090b8"/><rect x="106" y="10" width="34" height="72" fill="#00d4ff"/>`), 'A better score takes the lead', "The rule is published with its finder's name and how it was found, so others can build on it."],
  [pic(`<rect x="38" y="36" width="74" height="46" rx="6" fill="#d957f2"/><path d="M52 36V26a23 23 0 0 1 46 0v10" fill="none" stroke="#d957f2" stroke-width="9"/>${dot(75, 58, '#0b0613', 7)}`), 'The best gets one sealed test', 'New cases, one attempt, and the result is published whatever it says.'],
].map(([s, h, p]) => `<div>${s}<h3>${h}</h3><p>${p}</p></div>`).join('');
$('next').innerHTML = [['Heal', 'Cut away part of a form. Can its rule grow the missing part back, and stop when it is whole?'], ['Read the shape, not the size', 'Two pasts leave forms with the same number of cells and bonds. Can the arrangement alone tell them apart?'], ['Remember through a signal', 'Can the past survive when the food that carried it has all been used up, by motion alone?']].map(([h, p]) => `<div><h3 style="font-size:20px">${h}</h3><p class="soft">${p}</p></div>`).join('');

const save = () => { try { localStorage.setItem('grow', JSON.stringify({ mine: S.mine, which: S.which, quiet: S.quiet, past: S.past.slice(-20), how: $('how').value })); } catch { /* it works without */ } };
try { const d = JSON.parse(localStorage.getItem('grow')); if (d) { S.mine = E.checkRule(d.mine); S.which = ['base', 'long', 'mine'].includes(d.which) ? d.which : 'base'; S.quiet = E.QUIET.includes(d.quiet) ? d.quiet : 10; S.past = (d.past || []).map(E.checkRule); $('how').value = d.how || ''; } } catch { /* start afresh */ }
addEventListener('pagehide', save);
$('which').value = S.which; $('quiet').value = S.quiet; pause(playing); show(); simulate(); loadBoard(); loadMe();
const back = new URLSearchParams(location.search).get('signin'); if (back) { say(back === 'again' ? 'That sign-in took too long or was started elsewhere. Please try once more.' : "Signing in didn't work. Please try once more in a minute.", true); history.replaceState(null, '', '/#enter'); }
if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
new ResizeObserver(() => sim && draw()).observe($('trace'));
document.fonts?.ready.then(() => sim && draw());
