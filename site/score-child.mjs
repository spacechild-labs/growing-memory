// Scores one rule in its own process, so that a long run never holds up the site and can be stopped.
import { checkRule } from '../src/rule.mjs';
import { score } from '../src/score.mjs';
let text = '';
for await (const part of process.stdin) text += part;
const { rule, set } = JSON.parse(text), n = Number(process.env.PAIRS_TEST) || 2000;
process.stdout.write(JSON.stringify(score(checkRule(rule), { key: `${process.env.SCORE_KEY}/${set}`, fit: Number(process.env.PAIRS_FIT) || 1000, test: n })));
