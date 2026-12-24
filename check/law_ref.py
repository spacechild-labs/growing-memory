"""A second engine in another language, written from the rules in README.md and not translated line by line.
Reads lines {"rule":..., "feeds":[[tick,port,amount]...], "ticks":n}; prints the sha256 of all frames of each."""
import hashlib, json, sys
STEP = [(1, 0), (0, 1), (-1, 0), (0, -1)]
PORTS = {1: (3, 3), 2: (4, 3), 3: (3, 4), 4: (4, 4)}

class Node:
    __slots__ = ("res", "bonds", "head", "young")
    def __init__(self, res, head): self.res, self.bonds, self.head, self.young = res, set(), head, False

def order(p): return p[1] * 8 + p[0]
def side(p, d): return (p[0] + STEP[d][0], p[1] + STEP[d][1])
def inside(p): return 0 <= p[0] < 8 and 0 <= p[1] < 8

def advance(board, feeds, rule):
    busy = lambda p: sum(1 for d in range(4) if not inside(side(p, d)) or side(p, d) in board)
    def give(p, n): board[p].res = min(31, board[p].res + n)
    for port, n in feeds: give(PORTS[port], n)
    # flow
    owed = dict.fromkeys(board, 0)
    def pays(a, b):
        k = len(board[a].bonds)
        return board[a].res > 0 and board[a].res - board[b].res >= rule["flow"]["diff"][k] and board[a].res >= rule["flow"]["keep"][k]
    for p, n in board.items():
        for d in n.bonds:
            q = side(p, d)
            if pays(p, q): owed[p] -= 1; owed[q] += 1
    if all(board[p].res + v >= 0 for p, v in owed.items()):
        for p, v in owed.items(): give(p, v)
    # sprout
    s, claims = rule["sprout"], {}
    for p, n in board.items():
        n.young = False
        need = s["min"][len(n.bonds)][busy(p)]
        if need < 0 or n.res < max(need, 1 + s["gift"]): continue
        h = 0 if n.head == 4 else n.head
        free = [(busy(side(p, d)), i, d) for i, d in enumerate((h + t) % 4 for t in s["turns"]) if inside(side(p, d)) and side(p, d) not in board]
        if free and min(free)[0] <= s["crowd"]: claims.setdefault(side(p, min(free)[2]), []).append((-n.res, order(p), p, min(free)[2]))
    for cell, want in claims.items():
        _, _, p, d = min(want)
        board[p].res -= 1 + s["gift"]; board[p].bonds.add(d)
        board[cell] = Node(s["gift"], d); board[cell].bonds.add((d + 2) % 4); board[cell].young = True
    # capture
    wants = {}
    for p, n in board.items():
        m = rule["capture"][len(n.bonds)]
        if m < 0: continue
        near = [(board[side(p, d)].res, d) for d in range(4) if side(p, d) in board and board[side(p, d)].head != 4 and d not in n.bonds and n.res - board[side(p, d)].res >= max(1, m)]
        if near: wants.setdefault(side(p, min(near)[1]), []).append((-n.res, order(p), p, min(near)[1]))
    for q in sorted(wants, key=order):
        _, _, p, d = min(wants[q])
        if p in wants: continue
        for k in list(board[q].bonds): board[side(q, k)].bonds.discard((k + 2) % 4)
        board[q].bonds = {(d + 2) % 4}; board[p].bonds.add(d); board[q].head = d; board[q].young = True
    # retreat
    gone = [p for p, n in board.items() if n.head != 4 and not n.young and len(n.bonds) <= 1 and n.res <= rule["retreat"][len(n.bonds)][busy(p)]]
    for p in sorted(gone, key=order):
        n = board.pop(p)
        for d in n.bonds: board[side(p, d)].bonds.discard((d + 2) % 4); give(side(p, d), n.res)

def text(board):
    cells = [board.get((c % 8, c // 8)) for c in range(64)]
    return "|".join(",".join(str(f(n) if n else e) for n in cells) for f, e in ((lambda n: n.res, -1), (lambda n: sum(1 << d for d in n.bonds), 0), (lambda n: n.head, -1)))

for line in sys.stdin:
    j = json.loads(line); board = {p: Node(0, 4) for p in PORTS.values()}; h = hashlib.sha256()
    for t in range(j["ticks"]):
        advance(board, [f[1:] for f in j["feeds"] if f[0] == t], j["rule"]); h.update((text(board) + "\n").encode())
    print(h.hexdigest())
