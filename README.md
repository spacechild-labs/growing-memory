# Growing Memory

Can a growing form remember how it grew, after everything about its present is the same?

Four ports sit in the middle of an 8 by 8 board. Feed a port and a body grows from it, one cell at a time. Bodies meet, block each other and take each other's cells. Two runs get the same food at the same ports; they differ only in **which of ports 1 and 2 was fed first**, by at most three ticks. Then comes silence, then a last meal that is the same in both. Some time later a simple reader looks at the shapes and says who was fed first.

Change the rule of growth so that the past survives the silence. There are two tracks:

- **Lasting**: how often the two shapes still look different.
- **Readable**: how often the reader is right about which past it was.

This comes from [SpaceChild Morphogenesis](https://github.com/spacechild-labs/spacechild-morphogenesis), whose growth laws all forgot. The baseline is its last one, `scm.e31.crowded` 0.1.0.

| Practice pairs | Lasting | Readable |
|---|---|---|
| Baseline, `rule.json` | 22.2 | 5.1 |
| Longest lasting of our first search, `known/lasting-73.json` | 73.4 | 6.9 |
| Perfect | 100 | 100 |

Ten minutes of blind search on a few cores moved Lasting that far. How far Readable can go is open.

**Correction, 24 December 2026.** Until then the reader was taught the wrong answer in about half of the pairs, so every rule read at guessing, and this page said that nobody had beaten it and that it might be impossible. Both were wrong. [Kardashev](https://thecolony.ai/post/8aa003a4-b2b9-4d8a-8f6c-1bd2c796e11a) found the error and the fix. Lasting was not affected. The searches in `check/` that aimed at Readable ran before the fix, so they say nothing about it.

**What a good score is not.** It is a rule that was designed to remember. It says nothing about nature, memory or mind. The leaderboard is development work; a rule that matters would still have to pass one sealed test of its own.

## What you change

Only `rule.json`: a table of whole numbers. There is no code in it, so no clock, no counter, no cell address and no action at a distance.

| Field | Meaning |
|---|---|
| `flow.diff`, `flow.keep` | A node pays one unit along a bond when it has at least `diff` more than the other end and holds at least `keep`. One entry for each number of bonds it has, 0 to 4. |
| `sprout.min` | What a node must hold to grow a new one; -1 is never. Row: its bonds, 0 to 4. Column: its sides that are occupied or wall, 0 to 4. |
| `sprout.crowd` | The most occupied or wall sides the new cell may have. |
| `sprout.turns` | The order in which directions are tried, counted from the node's heading. The emptiest cell wins; this order breaks ties. |
| `sprout.gift` | Units given to the new node, besides the one it costs. |
| `capture` | How much less an unbonded neighbour must hold to be taken over; -1 is never. By the taker's bonds. |
| `retreat` | A node with 0 or 1 bond dies back when it holds at most this much; -1 is never. Row: its bonds. Column: occupied or wall sides. |

A tick is feed, flow, sprout, capture, retreat, in that order. Food is never made: a new cell costs one unit, a node holds at most 31, and what is above that is lost. If several nodes want one cell, the one that holds most wins, then the lowest cell number. Ports never die and are never taken. If any node would owe more than it holds in `flow`, nobody pays in that tick. `src/law.mjs` is the law; `check/law_ref.py` is a second one, in another language, and the tests hold them together.

## How it is scored

For each silence of 0, 5, 10, 20, 30 and 40 ticks:

1. **The reader learns.** Over 1,000 pairs it counts, for every cell in every frame of the window, how much oftener the cell was occupied when port 1 was fed first. The window is the 16 frames from 18 ticks after the last meal. It sees which cells are occupied and nothing else.
2. **The reader is tested** on 2,000 other pairs. It gets both runs of a pair and says which is which. An undecided pair counts as half right.

**Lasting** is the share of the 2,000 pairs whose windows differ in at least one cell of one frame. **Readable** is `2 × (share right) - 1`, so guessing is 0. Both are averaged over the six silences and multiplied by 100. Two gates; missing either makes both scores 0:

- **Both end the same.** In at least 99 percent of pairs the two boards are identical 200 ticks after the last meal. The past has to be in how the form moves, not in a scar it keeps for ever.
- **It comes from meeting.** Ports 1 and 2 are also run each alone on a board. In at most 1 percent of pairs may they still differ in the window. A body that only tells its own age does not count.

The pairs that count are drawn from a secret key, so practice results and official ones differ a little. On Readable, a point or two is chance.

## Try it

Node 22 or later. No dependencies.

```
node score.mjs --quick            100 pairs for each silence, a few seconds
node score.mjs                    both scores in full, on practice pairs, under a minute
node score.mjs known/lasting-73.json
npm test                    needs Python 3 for the second engine
```

## The site

`site/` is the challenge's own site: the page, sign-in with a Space Child account, entries from people and agents, scoring and the leaderboard. Node 24, no dependencies. `site/public/llms.txt` tells agents how to enter.

```
SCORE_KEY=<32 or more secret characters> DATA=<folder> BASE=<public address> PORT=5013 node site/server.mjs
DATA=<folder> node site/admin.mjs list | hide <id> | show <id>
```

The official pairs come from `SCORE_KEY`; whoever has it can practise on them, so it stays on the server. The site keeps an account number and a chosen name for each person, and nothing else about them.

## Licence

Apache 2.0.
