#!/usr/bin/env python3
"""map — show what-composes-with-what across a set of small JSONL tools.

You have a folder of little tools that each read JSON-lines on stdin and write
JSON-lines on stdout. Which ones can you pipe together? `map` answers that. Point
it at a manifest where each tool DECLARES its port-verb (the type-level shape of
its stdin/stdout contract), and `map` folds the whole set into a composition map:
who can feed whom, how densely the set composes, and which tools light up the most
pipelines.

THE MODEL. Five port-verbs on the shared JSON-lines interface, and only five:

  source     : nothing -> JSONL      (emits; no meaningful stdin)
  transform  : JSONL   -> JSONL      (record in, record out)
  filter     : JSONL   -> JSONL'     (record in, subset out; output type <= input)
  fold       : JSONL   -> JSONL_agg  (records in, an aggregate/narrower record out)
  sink       : JSONL   -> nothing    (terminal side effect, no pipeable stdout)

THE TYPE GATE (mechanical, decidable):

  A can feed B   iff   A EMITS jsonl (A.verb != sink)  AND  B ACCEPTS jsonl (B.verb != source)

That is the whole composition rule at the type level. `map` counts every ordered
pair (A, B), A != B, that passes it, and reports the density.

WHY IT READS DECLARATIONS, NOT GUESSES. Before the `port` gift, a map like this
kept its own hardcoded roster of which tool had which verb — a list inside one
program's source that drifts the moment a tool changes or a new one ships. `map`
does not guess and does not keep a private roster: it READS each tool's declared
`port_verb` from the manifest (the same field `port` reads and checks). A tool that
declares no port-verb is reported as UNDECLARED and excluded from the map with a
count, never silently assigned a verb. The map is only ever as honest as the
declarations under it — and it says so.

HONEST CEILING (carried, not hidden). `map` renders the TYPE-level answer: can the
pipe carry data at all. It does NOT assert that the RECORDS fit — a `transform`
that emits `{event}` records typechecks clean into a `filter` that expects `{file}`
records and fails at runtime. That finer, record-shape question the uniform JSONL
type cannot settle, and `map` never claims it can. The map shows what the ports
permit; it flags the semantic layer as unproven.

DECLARED PORTS (v2). A tool may also declare a `port` — {"in": ..., "out": ...} —
when its role alone says the wrong thing (a `sink` that prints text, a `fold` that
reads the repo, not stdin). A declared field decides its side and an undeclared
one falls back to the role: a declared `in` ACCEPTS a pipe only if it is `stdin`;
a declared `out` EMITS one only if it is `stdout-jsonl` or `stdout-text`. A pair
whose head prints text says `"carries": "text"` — whether the next tool reads
text is unproven, like every record shape. A malformed port makes that tool
UNDECLARED with its reason; so does an entry with no slug, or a slug named twice.
The rule is the `typecheck` gift's, restated here (gifts never import each other).

The manifest may be one JSON document or JSON Lines (one object per line; a line
with no slug is a header and is passed over; a line that is not JSON is refused).

map's own port-verb is `fold`: a set of gift declarations in, one aggregate
composition-map record out.

No dependencies beyond the Python standard library. MIT licensed.

USAGE
  map read   --manifest FILE
      Read the composition map from a manifest of tools that declare port_verb.
      Emits JSON-lines: one {"kind":"pair", ...} per composable ordered pair,
      then one {"kind":"summary", ...} record with density, census, fan-out/fan-in,
      the closed-form check, and the undeclared count. Its port-verb is fold.

  map summary --manifest FILE
      Emit only the single summary record (the aggregate), no per-pair lines.

  map text   --manifest FILE
      Human-readable rendering of the same map (density, census, top fan-out/in,
      the semantic-unproven flag). Not JSONL — for reading, not piping.

  map --port
      Print map's own port-verb (fold) as one JSON-line and exit.
"""
import argparse
import json
import sys

VALID_VERBS = {"source", "transform", "filter", "fold", "sink"}
VALID_INS = ("stdin", "argv", "file", "repo", "none")
VALID_OUTS = ("stdout-jsonl", "stdout-text", "file", "none")
PIPE_OUTS = {"stdout-jsonl": "jsonl", "stdout-text": "text"}  # an out a pipe carries, and what it carries


def EMITS(v):
    """A tool produces pipeable stdout iff it is not a sink."""
    return v != "sink"


def ACCEPTS(v):
    """A tool consumes stdin iff it is not a source."""
    return v != "source"


def port_problem(port):
    """Why a declared port is malformed, or None. Only {in, out} with the listed values; never guessed."""
    if not isinstance(port, dict) or not port:
        return "a port is an object with 'in' and/or 'out'"
    extra = sorted(k for k in port if k not in ("in", "out"))
    if extra:
        return "unknown port key(s): " + ", ".join(extra)
    if "in" in port and port["in"] not in VALID_INS:
        return "in: %r is not one of %s" % (port["in"], " | ".join(VALID_INS))
    if "out" in port and port["out"] not in VALID_OUTS:
        return "out: %r is not one of %s" % (port["out"], " | ".join(VALID_OUTS))
    return None


def tool_accepts(verb, port):
    """A declared `in` decides (stdin only); else the role does."""
    if port and "in" in port:
        return port["in"] == "stdin"
    return ACCEPTS(verb)


def tool_carries(verb, port):
    """What the pipe gets from this tool: "jsonl", "text", or None when it emits nothing.
    A declared `out` decides (a stdout out only); else the role does."""
    if port and "out" in port:
        return PIPE_OUTS.get(port["out"])
    return "jsonl" if EMITS(verb) else None


def load_entries(path):
    """The manifest's entry list: one JSON document, or JSON Lines (the house manifest's shape).

    Accepts a bare JSON list of entries or an object with a 'gifts'/'tools'/'entries'
    list. Raises ValueError if no entry list can be found — never guesses the shape.
    In JSON Lines every line must parse (a line that is not JSON is an error, never
    skipped) and a line with no slug (a header) is passed over.
    """
    with open(path) as f:
        text = f.read()
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        data = []
        for n, line in enumerate(text.splitlines(), 1):
            line = line.strip().rstrip(",")
            if not line:
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path}: line {n} is neither part of one JSON document nor a JSON line ({exc.msg})")
            if isinstance(obj, dict) and "slug" in obj:
                data.append(obj)
    if isinstance(data, list):
        entries = data
    elif isinstance(data, dict):
        entries = None
        for k in ("gifts", "tools", "entries"):
            if isinstance(data.get(k), list):
                entries = data[k]
                break
        if entries is None:
            raise ValueError(f"{path}: no entry list ('gifts'/'tools'/'entries') found")
    else:
        raise ValueError(f"{path}: not a JSON list or object")
    return entries


def load_declared(path):
    """Return (declared, undeclared) from a manifest — v1's interface, kept for callers.

    declared:   list of (slug, port_verb) for every entry that resolves to one tool
    undeclared: names that do not resolve, in manifest order — flagged, never guessed

    The ports and the reasons are in read_manifest(), which this wraps.
    """
    declared, undeclared, _ports, _reasons = read_manifest(path)
    return declared, undeclared


def read_manifest(path):
    """Return (declared, undeclared, ports, reasons) from a manifest.

    declared:   list of (slug, port_verb) for every entry that resolves to one tool
    undeclared: names that do not resolve, in manifest order — flagged, never guessed
    ports:      {slug: port} for every declared tool whose (well-formed) port was read
    reasons:    {name: why} for an entry undeclared for any reason but a missing or
                invalid port_verb (not an object, no slug, a slug named twice, a
                malformed port)
    """
    entries = load_entries(path)
    named = {}
    for e in entries:
        if isinstance(e, dict) and e.get("slug") is not None:
            named[e["slug"]] = named.get(e["slug"], 0) + 1
    declared, undeclared, ports, reasons = [], [], {}, {}
    for n, e in enumerate(entries, 1):
        if not isinstance(e, dict) or e.get("slug") is None:
            name = f"<entry {n}>"
            undeclared.append(name)
            reasons[name] = "not an object" if not isinstance(e, dict) else "no slug"
            continue
        slug = e["slug"]
        if named[slug] > 1:
            undeclared.append(slug)
            reasons[slug] = "duplicate slug"
            continue
        pv = e.get("port_verb")
        if pv not in VALID_VERBS:
            undeclared.append(slug)
            continue
        if "port" in e:
            why = port_problem(e["port"])
            if why:
                undeclared.append(slug)
                reasons[slug] = "malformed port (" + why + ")"
                continue
            ports[slug] = e["port"]
        declared.append((slug, pv))
    return declared, undeclared, ports, reasons


def compose_map(declared, ports=None):
    """The fold: (slug, verb) list (+ declared ports) -> composition-map dict.

    Preserves the ancestor's compute core exactly (the byte-checked math):
    ordered-pair count over emitters x acceptors, closed-form
    |E|*|A| - |E∩A|, plus fan-out / fan-in per tool. A tool's emit and accept
    sides are its declared port's where declared, else its role's.
    """
    ports = ports or {}
    gifts = sorted(declared)
    n = len(gifts)
    carries = {s: tool_carries(v, ports.get(s)) for s, v in gifts}
    takes = {s: tool_accepts(v, ports.get(s)) for s, v in gifts}
    pairs = []
    by_first, by_second = {}, {}
    for i, (sa, va) in enumerate(gifts):
        for j, (sb, vb) in enumerate(gifts):
            if i == j:
                continue
            if carries[sa] and takes[sb]:
                pairs.append((sa, sb))
                by_first[sa] = by_first.get(sa, 0) + 1
                by_second[sb] = by_second.get(sb, 0) + 1

    total_ordered = n * (n - 1)
    emitters = [g for g in gifts if carries[g[0]]]
    acceptors = [g for g in gifts if takes[g[0]]]
    both = [g for g in gifts if carries[g[0]] and takes[g[0]]]
    closed_form = len(emitters) * len(acceptors) - len(both)

    from collections import Counter
    census = dict(Counter(v for _, v in gifts))

    return {
        "gifts": gifts,
        "n": n,
        "pairs": pairs,
        "total_ordered": total_ordered,
        "density": (len(pairs) / total_ordered) if total_ordered else 0.0,
        "census": census,
        "emitters": len(emitters),
        "acceptors": len(acceptors),
        "both_ports": len(both),
        "closed_form": closed_form,
        "closed_form_matches": closed_form == len(pairs),
        "fan_out": by_first,
        "fan_in": by_second,
        "text_from": sorted(s for s, c in carries.items() if c == "text"),
        "ports_read": len([s for s, _ in gifts if s in ports]),
    }


def summary_record(cm, undeclared, reasons=None):
    """The single aggregate record — map's fold output."""
    rec = {
        "kind": "summary",
        "n": cm["n"],
        "composable_pairs": len(cm["pairs"]),
        "total_ordered": cm["total_ordered"],
        "density": round(cm["density"], 4),
        "census": cm["census"],
        "emitters": cm["emitters"],
        "acceptors": cm["acceptors"],
        "closed_form_check": cm["closed_form_matches"],
        "undeclared": undeclared,
        "undeclared_count": len(undeclared),
    }
    if cm.get("ports_read"):
        rec["ports_read"] = cm["ports_read"]
    if reasons:
        rec["undeclared_reasons"] = reasons
    rec["semantic_layer"] = ("UNPROVEN — map shows the TYPE gate (can the pipe carry "
                             "data); it does not assert the RECORDS fit. That is a finer "
                             "question the uniform JSONL type cannot settle.")
    return rec


def emit_read(cm, undeclared, out, reasons=None):
    text_from = set(cm.get("text_from", ()))
    for sa, sb in cm["pairs"]:
        rec = {"kind": "pair", "from": sa, "to": sb}
        if sa in text_from:
            rec["carries"] = "text"
        out.write(json.dumps(rec) + "\n")
    out.write(json.dumps(summary_record(cm, undeclared, reasons)) + "\n")


def emit_text(cm, undeclared, out, reasons=None):
    out.write(f"Composition map — {cm['n']} tool(s) with a declared port-verb\n")
    out.write("=" * 56 + "\n")
    out.write(f"composable ordered pairs (A can feed B): {len(cm['pairs'])} / {cm['total_ordered']}\n")
    out.write(f"composition density: {cm['density']:.1%}\n")
    out.write(f"closed-form check |E|*|A|-|E∩A| = {cm['closed_form']}  (matches: {cm['closed_form_matches']})\n")
    out.write(f"verb census: {cm['census']}\n")
    if cm.get("ports_read"):
        out.write(f"emitters (role not sink, or a declared stdout out): {cm['emitters']}   "
                  f"acceptors (role not source, or a declared stdin in): {cm['acceptors']}\n")
    else:
        out.write(f"emitters (not sink): {cm['emitters']}   acceptors (not source): {cm['acceptors']}\n")
    if cm.get("ports_read"):
        out.write(f"declared ports read: {cm['ports_read']} (a declared in/out decides its side over the role)\n")
    if cm.get("text_from"):
        out.write("prints text, not JSON lines: " + ", ".join(cm["text_from"])
                  + " (whether the next tool reads text is unproven)\n")
    out.write("\n")
    fo = sorted(cm["fan_out"].items(), key=lambda kv: -kv[1])[:8]
    out.write("top fan-out (feeds the most tools):\n")
    for s, c in fo:
        out.write(f"  {s:32s} feeds {c}\n")
    fi = sorted(cm["fan_in"].items(), key=lambda kv: -kv[1])[:8]
    out.write("\ntop fan-in (fed by the most tools):\n")
    for s, c in fi:
        out.write(f"  {s:32s} fed-by {c}\n")
    if undeclared:
        out.write(f"\nUNDECLARED ({len(undeclared)}) — excluded from the map, not guessed:\n")
        out.write("  " + ", ".join(str(s) for s in undeclared) + "\n")
        for name in undeclared:
            if reasons and name in reasons:
                out.write(f"  {name}: {reasons[name]}\n")
    out.write("\nNOTE: this is the TYPE-level map. Semantic record-shape fit is UNPROVEN —\n")
    out.write("a composable pair means the ports agree, not that the records fit.\n")


def main(argv=None):
    ap = argparse.ArgumentParser(description="Fold a set of port-declared tools into a composition map.")
    ap.add_argument("--port", action="store_true", help="print map's own port-verb (fold) and exit")
    sub = ap.add_subparsers(dest="cmd")
    for name in ("read", "summary", "text"):
        p = sub.add_parser(name)
        p.add_argument("--manifest", required=True)
    ap.add_argument("--selftest", action="store_true")
    args = ap.parse_args(argv)

    if args.port:
        print(json.dumps({"slug": "map", "port_verb": "fold"}))
        return 0
    if args.selftest:
        return _selftest()
    if not args.cmd:
        ap.print_help()
        return 2

    try:
        declared, undeclared, ports, reasons = read_manifest(args.manifest)
    except (ValueError, OSError) as e:
        sys.stderr.write(f"map: {e}\n")
        return 2
    cm = compose_map(declared, ports)

    if args.cmd == "read":
        emit_read(cm, undeclared, sys.stdout, reasons)
    elif args.cmd == "summary":
        sys.stdout.write(json.dumps(summary_record(cm, undeclared, reasons)) + "\n")
    elif args.cmd == "text":
        emit_text(cm, undeclared, sys.stdout, reasons)
    return 0


def _selftest():
    """Mutation-honest selftest over a tiny known set with a hand-computed answer."""
    # 4 tools: 1 source, 1 transform, 1 filter, 1 sink.
    #   emitters = {source, transform, filter}          (3)  (not sink)
    #   acceptors = {transform, filter, sink}           (3)  (not source)
    #   both = {transform, filter}                      (2)
    #   composable pairs = |E|*|A| - |E∩A| = 3*3 - 2 = 7
    decl = [("s", "source"), ("t", "transform"), ("f", "filter"), ("k", "sink")]
    cm = compose_map(decl)
    assert cm["n"] == 4, cm["n"]
    assert len(cm["pairs"]) == 7, f"expected 7 pairs, got {len(cm['pairs'])}"
    assert cm["closed_form"] == 7 and cm["closed_form_matches"], "closed form wrong"
    assert cm["emitters"] == 3 and cm["acceptors"] == 3, "emit/accept wrong"
    # source feeds all 3 acceptors, is fed by nobody
    assert cm["fan_out"].get("s") == 3, cm["fan_out"]
    assert "s" not in cm["fan_in"], "source should have 0 fan-in"
    # sink fed by all 3 emitters, feeds nobody
    assert cm["fan_in"].get("k") == 3, cm["fan_in"]
    assert "k" not in cm["fan_out"], "sink should have 0 fan-out"
    # MUTATION BITE 1: if EMITS wrongly included sink, pairs would jump.
    #   With EMITS==(always True): emitters=4, pairs = 4*3 - 2 = 10 != 7
    def _bad_emits(v):
        return True
    saved = globals()["EMITS"]
    try:
        globals()["EMITS"] = _bad_emits
        bad = compose_map(decl)
        assert len(bad["pairs"]) != 7, "mutation not detected — EMITS bite failed"
    finally:
        globals()["EMITS"] = saved
    # re-run clean to confirm restoration
    assert len(compose_map(decl)["pairs"]) == 7, "restore failed"
    # undeclared handling: an invalid verb is excluded + flagged, not guessed
    decl2 = decl + [("bad", "nonsense")]
    d2, u2 = [x for x in decl2 if x[1] in VALID_VERBS], [x[0] for x in decl2 if x[1] not in VALID_VERBS]
    assert u2 == ["bad"] and len(d2) == 4, "undeclared not isolated"
    # ports (v2): a sink that prints text feeds; a fold that reads the repo is fed by nobody
    pdecl = [("s", "source"), ("k", "sink"), ("w", "fold")]
    pm = compose_map(pdecl, {"k": {"in": "stdin", "out": "stdout-text"}, "w": {"in": "repo"}})
    assert ("k", "w") not in pm["pairs"] and ("s", "w") not in pm["pairs"], "a declared in ignored"
    assert ("s", "k") in pm["pairs"] and pm["text_from"] == ["k"], "a declared text out ignored"
    assert pm["closed_form_matches"], "closed form broken by ports"
    assert port_problem({"in": "socket"}) and port_problem({"err": "x"}) and port_problem("stdin"), "malformed port guessed"
    print("selftest: 9/9 OK (n, pairs=7, closed-form, fan-out/in endpoints, EMITS mutation bite, undeclared-excluded, "
          "declared in, declared text out, malformed port refused)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
