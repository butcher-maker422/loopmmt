#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""stands-on: hand it a list of things and what each one rests on, and it names whatever isn't held up.

    python3 stands-on.py [--ground ID]... [FILE]        one JSON object a line, from FILE or stdin
    python3 stands-on.py --selftest | --help

A line in:   {"id": "claim 3", "on": ["test 9"]}         it rests on test 9, and falls if test 9 does
             {"id": "shelf", "on": ["pin a", "pin b"], "need": "any"}      one of them is enough
             {"id": "test 9", "ground": true}            the floor: it needs nothing under it
--ground ID says the same of an id that needn't be in the list.

A line out, for each thing that isn't held up, in the order you gave them:
             {"id": "claim 3", "why": "under", "by": ["test 9"]}
  nothing    it rests on nothing, and it isn't the floor
  missing    what it rests on (by) isn't in the list
  ring       it and the things in `by` hold each other up, and nothing holds them
  under      it's only up there because of the things in `by`, and they aren't held up
Fix the first three and the fourth looks after itself.

Exit 0: everything stands. 1: something doesn't. 2: the list couldn't be read, and stderr says which line.

THE EDGE: stands-on believes your list. It says whether there's a way down to the floor, never whether what's down there is strong enough.
Every other key on a line is left alone. Reads what it's given, writes only its answer, opens no connection, keeps nothing.
"""
import json
import sys


def read(lines):
    """Lines of text -> the rows. Raises ValueError, naming the line, when one can't be read."""
    rows, seen = [], set()
    for n, line in enumerate(lines, 1):
        if not line.strip():
            continue
        try:
            row = json.loads(line)
        except ValueError:
            raise ValueError("line %d isn't JSON" % n)
        if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row["id"]:
            raise ValueError("line %d has no id" % n)
        on = row.get("on", [])
        if not isinstance(on, list) or not all(isinstance(u, str) and u for u in on):
            raise ValueError("line %d: on is a list of ids" % n)
        if row.get("need", "all") not in ("all", "any"):
            raise ValueError("line %d: need is all or any" % n)
        if not isinstance(row.get("ground", False), bool):
            raise ValueError("line %d: ground is true or false" % n)
        if row["id"] in seen:
            raise ValueError("line %d: %s is in the list twice" % (n, row["id"]))
        seen.add(row["id"])
        rows.append({"id": row["id"], "on": list(dict.fromkeys(on)), "any": row.get("need") == "any", "ground": row.get("ground", False)})
    return rows


def held(rows, ground=()):
    """The ids that are held up, worked from the floor upward: a thing is up once enough of what's under it is."""
    up, above, wants = [], {}, {}
    for r in rows:
        if r["ground"] or r["id"] in ground:
            up.append(r["id"])
            continue
        wants[r["id"]] = 1 if r["any"] else len(r["on"])
        for u in r["on"]:
            above.setdefault(u, []).append(r["id"])
    listed = {r["id"] for r in rows}
    up += [g for g in dict.fromkeys(ground) if g not in listed]
    good = set(up)
    while up:
        for t in above.get(up.pop(), []):
            wants[t] -= 1
            if wants[t] == 0:
                good.add(t)
                up.append(t)
    return good


def rings(under):
    """{id: [ids]} -> {id: which ring it's in}, for the ids that are in one. Tarjan's, without recursion, so a long list is no trouble."""
    index, low, stack, on_stack, out, count = {}, {}, [], set(), {}, 0
    for root in under:
        if root in index:
            continue
        work = [(root, iter(under[root]))]
        index[root] = low[root] = count
        count += 1
        stack.append(root)
        on_stack.add(root)
        while work:
            node, rest = work[-1]
            for u in rest:
                if u not in index:
                    index[u] = low[u] = count
                    count += 1
                    stack.append(u)
                    on_stack.add(u)
                    work.append((u, iter(under[u])))
                    break
                if u in on_stack:
                    low[node] = min(low[node], index[u])
            else:
                work.pop()
                if work:
                    low[work[-1][0]] = min(low[work[-1][0]], low[node])
                if low[node] == index[node]:
                    group = set()
                    while node not in group:
                        u = stack.pop()
                        on_stack.discard(u)
                        group.add(u)
                    if len(group) > 1 or node in under[node]:
                        out.update(dict.fromkeys(group, node))
    return out


def hanging(rows, ground=()):
    """The rows and the floor -> [{id, why, by}], one for each thing that isn't held up, in the order given."""
    good, listed = held(rows, ground), {r["id"] for r in rows}
    bad = [r for r in rows if r["id"] not in good]
    names = {r["id"] for r in bad}
    ring = rings({r["id"]: [u for u in r["on"] if u in names] for r in bad})
    members = {}
    for r in bad:
        if r["id"] in ring:
            members.setdefault(ring[r["id"]], []).append(r["id"])
    out = []
    for r in bad:
        missing = [u for u in r["on"] if u not in listed and u not in good]
        if not r["on"]:
            why, by = "nothing", []
        elif missing:
            why, by = "missing", missing
        elif r["id"] in ring:
            why, by = "ring", [m for m in members[ring[r["id"]]] if m != r["id"]]
        else:
            why, by = "under", [u for u in r["on"] if u in names]
        out.append({"id": r["id"], "why": why, "by": by})
    return out


def selftest():
    rows = read(['{"id":"roof","on":["wall"]}', '{"id":"wall","on":["floor"]}', '{"id":"kite","on":["string"]}', '{"id":"a","on":["b"]}', '{"id":"b","on":["a"]}'])
    want = [{"id": "kite", "why": "missing", "by": ["string"]}, {"id": "a", "why": "ring", "by": ["b"]}, {"id": "b", "why": "ring", "by": ["a"]}]
    ok = hanging(rows, ["floor"]) == want
    print("stands-on selftest: " + ("GREEN" if ok else "RED"))
    return 0 if ok else 1


def main(argv):
    ground, files = [], []
    words = iter(argv)
    for w in words:
        if w in ("--help", "-h"):
            print(__doc__.strip())
            return 0
        if w == "--selftest":
            return selftest()
        if w == "--ground":
            g = next(words, None)
            if not g:
                print("stands-on: --ground wants an id", file=sys.stderr)
                return 2
            ground.append(g)
        elif w.startswith("--"):
            print("stands-on: no such option: " + w, file=sys.stderr)
            return 2
        else:
            files.append(w)
    if len(files) > 1:
        print("stands-on: one list at a time", file=sys.stderr)
        return 2
    try:
        if files:
            with open(files[0], "rb") as fh:
                text = fh.read()
        else:
            text = sys.stdin.buffer.read()
        rows = read(text.decode("utf-8").split("\n"))
    except (OSError, ValueError) as e:
        print("stands-on: %s" % ("the list isn't UTF-8" if isinstance(e, UnicodeDecodeError) else e), file=sys.stderr)
        return 2
    out = hanging(rows, ground)
    sys.stdout.buffer.write("".join(json.dumps(o, ensure_ascii=False) + "\n" for o in out).encode("utf-8", "backslashreplace"))
    return 1 if out else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
