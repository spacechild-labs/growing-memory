#!/usr/bin/env node
// node score.mjs [rule.json] [--quick] [--track lasting|readable --out score.json]
// The pairs come from GROWING_MEMORY_KEY. Without it they are practice pairs, which anyone can remake.
import { readFileSync, writeFileSync } from 'node:fs';
import { checkRule } from './src/rule.mjs';
import { score } from './src/score.mjs';
const args = process.argv.slice(2), take = (f) => { const i = args.indexOf(f); return i < 0 ? null : args.splice(i, 2)[1]; };
const out = take('--out'), track = take('--track') || 'lasting', quick = args.includes('--quick'), file = args.find((a) => !a.startsWith('--')) || 'rule.json';
if (!['lasting', 'readable'].includes(track)) throw new Error('--track is lasting or readable');
const text = readFileSync(file, 'utf8');
if (text.length > 8192) throw new Error('a rule file is at most 8192 characters');
const s = score(checkRule(JSON.parse(text)), { key: process.env.GROWING_MEMORY_KEY || 'practice', ...(quick ? { fit: 100, test: 100 } : { fit: 1000, test: 2000 }) });
const pct = (v) => (100 * v).toFixed(1).padStart(6);
console.log('quiet ticks   look different   cells apart   read correctly (50 is guessing)');
for (const r of s.rows) console.log(String(r.quiet).padStart(11), pct(r.differ).padStart(16), r.cells.toFixed(1).padStart(13), pct(r.right).padStart(16));
console.log(`both end the same: ${pct(s.equalEnds)} (at least 99)   differ with no meeting: ${pct(s.aloneDiffers)} (at most 1)`);
console.log(`lasting ${s.lasting.toFixed(2)}   readable ${s.readable.toFixed(2)}${s.pass ? '' : ` (a gate failed; without gates ${s.raw.lasting} and ${s.raw.readable})`}${process.env.GROWING_MEMORY_KEY ? '' : '   on practice pairs'}`);
if (out) writeFileSync(out, JSON.stringify({ score: s[track], metrics: { lasting: s.lasting, readable: s.readable, equalEnds: s.equalEnds, aloneDiffers: s.aloneDiffers, rows: s.rows } }, null, 1) + '\n');
