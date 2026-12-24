// A growth rule is a small table of whole numbers. It cannot hold code, a clock, a cell address or a counter.
export const BASELINE = Object.freeze({
  schema: 'growing-memory/rule/0.1',
  // A node pays one unit along a bond when it has at least `diff` more than the other end and at least `keep`
  // itself. One entry for each number of bonds the payer has, 0 to 4.
  flow: { diff: [2, 2, 2, 2, 2], keep: [0, 1, 2, 3, 4] },
  // A node may grow a neighbour when it holds at least this much; -1 is never.
  // Row: its bonds, 0 to 4. Column: how many of its four sides are occupied or wall, 0 to 4.
  sprout: { min: [[2, 2, 2, 2, 2], [2, 2, 2, 2, 2], [2, 2, 2, 2, 2], [2, 2, 2, 2, 2], [2, 2, 2, 2, 2]],
    crowd: 1,             // the most occupied or wall sides the new cell may have, 1 to 4
    turns: [0, 1, 3, 2],  // the order of directions, counted from the node's heading
    gift: 0 },            // units handed to the new node, on top of the one it costs
  // A node may take over an unbonded neighbour that holds at least this much less; -1 is never. By its bonds.
  capture: [1, 1, 1, 1, 1],
  // A node with 0 or 1 bond dies back when it holds at most this much; -1 is never.
  // Row: its bonds, 0 or 1. Column: occupied or wall sides, 0 to 4.
  retreat: [[1, 1, 1, 1, 1], [1, 1, 1, 1, 1]],
});
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const keys = (o, want, at) => {
  if (o === null || typeof o !== 'object' || Array.isArray(o)) throw new Error(at + ' is an object');
  const k = Object.keys(o).sort().join();
  if (k !== want.slice().sort().join()) throw new Error(at + ' has exactly the fields ' + want.join(', '));
};
const list = (a, n, lo, hi, at) => {
  if (!Array.isArray(a) || a.length !== n || !a.every((v) => int(v, lo, hi))) throw new Error(`${at} is ${n} whole numbers from ${lo} to ${hi}`);
  return a.map((v) => v + 0);
};
/** The rule, checked and copied; anything outside the format is refused. */
export function checkRule(r) {
  keys(r, ['schema', 'flow', 'sprout', 'capture', 'retreat'], 'the rule');
  if (r.schema !== BASELINE.schema) throw new Error('schema is ' + BASELINE.schema);
  keys(r.flow, ['diff', 'keep'], 'flow'); keys(r.sprout, ['min', 'crowd', 'turns', 'gift'], 'sprout');
  if (!Array.isArray(r.sprout.min) || r.sprout.min.length !== 5) throw new Error('sprout.min has 5 rows');
  if (!Array.isArray(r.retreat) || r.retreat.length !== 2) throw new Error('retreat has 2 rows');
  const turns = list(r.sprout.turns, 4, 0, 3, 'sprout.turns');
  if (new Set(turns).size !== 4) throw new Error('sprout.turns has each of 0, 1, 2, 3 once');
  if (!int(r.sprout.crowd, 1, 4)) throw new Error('sprout.crowd is 1 to 4');
  if (!int(r.sprout.gift, 0, 8)) throw new Error('sprout.gift is 0 to 8');
  return {
    schema: r.schema,
    flow: { diff: list(r.flow.diff, 5, 1, 31, 'flow.diff'), keep: list(r.flow.keep, 5, 0, 31, 'flow.keep') },
    sprout: { min: r.sprout.min.map((x, i) => list(x, 5, -1, 31, 'sprout.min row ' + i)), crowd: r.sprout.crowd, turns, gift: r.sprout.gift },
    capture: list(r.capture, 5, -1, 31, 'capture'),
    retreat: r.retreat.map((x, i) => list(x, 5, -1, 31, 'retreat row ' + i)),
  };
}
