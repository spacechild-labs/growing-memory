// Scores a rule on practice pairs, away from the page's own thread.
import { score, QUIET } from '/src/score.mjs';
onmessage = (m) => { for (const q of QUIET) postMessage(score(m.data, { key: 'practice', fit: 60, test: 60, quiets: [q] })); };
