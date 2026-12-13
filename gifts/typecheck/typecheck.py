#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""
typecheck — validate a composition before you run it.

You have a pipeline in mind: A | B | C. Before you run it, this tells you —
decidably, with no side effects — whether it typechecks: does each stage EMIT
what the next one ACCEPTS. It catches "you piped a sink into a transform" at
declare-time, as a clear per-hop verdict, instead of as a confusing runtime
error three stages deep.

THE TYPE MODEL (flat, five verbs)
    source    ∅ -> JSONL      emits, never accepts   (ignores stdin)
    transform JSONL -> JSONL   emits and accepts
    filter    JSONL -> JSONL'  emits and accepts
    fold      JSONL -> agg     emits and accepts
    sink      JSONL -> ∅       accepts, never emits   (no pipeable stdout)

THE GATE (decidable, total)
    A can feed B  iff  EMITS(A) and ACCEPTS(B)
    EMITS(v)   = v != "sink"       (a sink produces no pipeable stdout)
    ACCEPTS(v) = v != "source"     (a source ignores its stdin)
Plus the endpoint rule: a mid-pipeline stage that does not ACCEPT (a source in
a non-first position) is an error — it ignores the stream handed to it; and a
mid-pipeline stage that does not EMIT (a sink before the end) is an error — it
swallows the stream the downstream stage needs.

PORTS (v3) — how data reaches a stage, declared apart from what it does
    A manifest entry may carry  port: {in: ..., out: ...}  beside port_verb,
    which keeps the role. in is one of stdin | argv | file | repo | none; out is
    one of stdout-jsonl | stdout-text | file | none. A declared field decides:
        ACCEPTS  iff  in == "stdin"
        EMITS    iff  out is "stdout-jsonl" or "stdout-text"
    A field not declared falls back to the role (each field on its own), so a
    manifest with no port reads exactly as v2 did, byte for byte. A port with an
    unknown key or value is UNRESOLVED and fails — never guessed.
    A hop whose head declares stdout-text carries text, not JSON lines; it still
    typechecks (stdin declares no format), and its verdict says whether the tail
    reads text is unproven — the record layer this gift never claims.

WHAT THIS IS A STRIP OF
    An internal tree-spec validator (AGPL-3.0) carried a subtype relation `<:` +
    type lattice + conformance check (conformsTo, seeded FLAT: SUBTYPE_EDGES={},
    so it is nominal equality on day one) and an emit/accept edge-compatibility
    gate. This gift keeps conformsTo as the flat lattice SEAM — a
    future variance edge slots into SUBTYPE_EDGES without rewriting the gate —
    and keeps the emit/accept gate, applied to the ADJACENT pairs of one linear
    pipeline (the walk A->B->C) rather than to a whole DAG. Re-licensed MIT,
    stdlib-only (the ancestor's yaml dep and tree-YAML machinery are dropped).
    It re-states the ~3-line gate rather than importing `map`: gifts are
    standalone — pipes all the way down, MIT, zero-dep — so they never import
    each other; the canonical port-verb roster keeps them consistent.

WHAT IT DELIBERATELY DOES NOT DO (the honesty flag — a build requirement)
    typecheck validates the PORT type, NOT the record shape. An {event}-emitting
    stage piped into a {file}-expecting stage typechecks CLEAN here and still
    fails at runtime, because the ports agree (both JSONL) even though the
    records don't fit. The ancestor's V17/V18 schema-affinity heuristic (which
    only ever WARNed) is exactly that record-shape layer, and it is DROPPED on
    purpose: this gift claims port-compatibility and flags record-shape as
    UNPROVEN — it never asserts semantic fit.

LOOPS (the trace)
    A pipeline element may be a bounded loop of one stage: slug*N, or
    slug*N:closed for a fold closed under its own I/O (e.g. life-fold). The
    `loop` gift's rule, restated: transform/filter loopable; fold only :closed;
    source/sink never; 1 <= N <= 1,000,000, and a missing N is refused. A loop
    takes on its stage's port-verb. The manifest may be JSON or JSON Lines.

USAGE
    typecheck check --pipeline A,B,C --manifest gifts-manifest.json
        Walk the declared pipeline; per-hop verdict JSONL + a summary line.
        Exit 3 if any hop (or endpoint) is bad, 0 if the whole pipeline is clean.
    typecheck text  --pipeline A,B,C --manifest gifts-manifest.json
        The same check, human-readable.
    typecheck --port
        Print typecheck's own port-verb (filter) as one JSON-line and exit.
    typecheck --selftest
        Run the built-in checks and exit 0/1.

The manifest is any JSON list of entries (or an object with a
'gifts'/'tools'/'entries' list); each entry carries a 'slug' and a 'port_verb'
— the same shape `map` and `port` read. A slug named in the pipeline but absent
from the manifest, or present with no valid port_verb, is reported as
UNRESOLVED and fails the check — never guessed.
"""
import argparse
import json
import sys

VALID_VERBS = {"source", "transform", "filter", "fold", "sink"}
VALID_INS = ("stdin", "argv", "file", "repo", "none")
VALID_OUTS = ("stdout-jsonl", "stdout-text", "file", "none")
PIPE_OUTS = {"stdout-jsonl": "jsonl", "stdout-text": "text"}  # an out that a pipe carries, and what it carries

# -------------------------------------------------------------------
# THE SUBTYPE RELATION (<:), seeded FLAT — the kept lattice seam.
# Zero edges at seed, so conformsTo is bit-for-bit nominal equality on day one.
# Variance is added LATER by adding edges here — never by rewriting the gate.
# -------------------------------------------------------------------
SUBTYPE_EDGES = {}  # requiredVerb -> set(subVerbs). EMPTY at seed (discrete order).


def subtypes(required):
    """Declared subtypes of `required`. Empty at seed."""
    return SUBTYPE_EDGES.get(required, set())


def conformsTo(candidate, required):
    """Total, decidable subtype operator. At seed (no edges) this is exactly
    nominal equality:
        required == ""                  -> True   (no constraint)
        candidate == required           -> True   (nominal match)
        candidate in subtypes(required) -> True   (lattice edge; none at seed)
    """
    if required == "":
        return True
    if candidate == required:
        return True
    return candidate in subtypes(required)


def EMITS(v):
    """A stage produces pipeable stdout iff it is not a sink."""
    return v != "sink"


def ACCEPTS(v):
    """A stage consumes stdin iff it is not a source."""
    return v != "source"


def load_verbs(path):
    """Return {slug: port_verb} for every manifest entry with a valid port_verb (load_manifest's first half)."""
    return load_manifest(path)[0]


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


def load_manifest(path):
    """Return ({slug: port_verb}, {slug: port}) for the manifest's entries.

    verbs holds every entry with a valid port_verb; ports holds every entry that
    declares a port at all, malformed or not (the walk refuses a malformed one).

    Accepts a bare JSON list of entries or an object with a
    'gifts'/'tools'/'entries' list. Raises ValueError if no entry list can be
    found — never guesses the shape. An entry with no valid port_verb is simply
    absent from the map, so a pipeline naming it reports UNRESOLVED.
    """
    with open(path) as f:
        text = f.read()
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        # JSON Lines: one object per line (the house manifest's own shape). Every
        # line must parse; a line that is not JSON is an error, never skipped.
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

    verbs = {}
    ports = {}
    for e in entries:
        slug = e.get("slug")
        pv = e.get("port_verb")
        if pv in VALID_VERBS:
            verbs[slug] = pv
        if "port" in e:
            ports[slug] = e["port"]
    return verbs, ports


MAX_PASSES = 1_000_000


def parse_element(element):
    """A pipeline element is a slug, or a bounded loop of one: slug*N or slug*N:closed.

    Returns (slug, loop, error). loop is None for a plain stage, else {"passes": N, "closed": bool}.
    The rule is the `loop` gift's, restated (gifts never import each other)."""
    if "*" not in element:
        return element, None, None
    slug, _, rest = element.partition("*")
    count, _, flag = rest.partition(":")
    if not slug:
        return element, None, "a loop needs a stage before '*'"
    if flag not in ("", "closed"):
        return slug, None, f"unknown loop flag '{flag}' (only ':closed')"
    if not count.isdigit():
        return slug, None, "a loop needs a bound: slug*N with N from 1 to %d — an unbounded loop is refused" % MAX_PASSES
    passes = int(count)
    if passes < 1 or passes > MAX_PASSES:
        return slug, None, "the loop bound must be from 1 to %d" % MAX_PASSES
    return slug, {"passes": passes, "closed": flag == "closed"}, None


def loop_refusal(verb, loop):
    """Why a resolved stage cannot be looped, or None. Only a stage that accepts what it emits can be fed back."""
    if verb == "source":
        return "a source takes no input, so it cannot be looped"
    if verb == "sink":
        return "a sink emits nothing, so it cannot be looped"
    if verb == "fold" and not loop["closed"]:
        return "a fold narrows to an aggregate; loop it only if closed under its own I/O (slug*N:closed)"
    return None


def stage_accepts(verb, port):
    """(accepts, basis): a declared `in` decides (stdin only); else the role does."""
    if port and "in" in port:
        return port["in"] == "stdin", "port"
    return ACCEPTS(verb), "role"


def stage_emits(verb, port):
    """(emits, carries, basis): a declared `out` decides (a stdout out only); else the role does.
    carries is what the pipe gets — "jsonl", "text", or None when nothing is emitted."""
    if port and "out" in port:
        carries = PIPE_OUTS.get(port["out"])
        return carries is not None, carries, "port"
    emits = EMITS(verb)
    return emits, ("jsonl" if emits else None), "role"


def typecheck_pipeline(pipeline, verbs, ports=None):
    """Walk a declared pipeline and check every adjacent pair + the endpoints.

    pipeline : ordered list of slugs [A, B, C]
    verbs    : {slug: port_verb} resolved from the manifest
    ports    : {slug: port} — the declared ports (v3); a stage with none reads by its role

    Returns (hops, ok):
      hops : list of per-hop verdict dicts, in pipeline order. Two kinds:
             - {"kind": "stage", ...}  one per stage: its resolved verb, its
               endpoint role, and whether that role is valid at its position.
             - {"kind": "hop", ...}    one per adjacent pair (A->B): the gate.
      ok   : True iff every stage resolved AND every endpoint role is valid AND
             every hop passes the emit/accept gate.
    """
    ports = ports or {}
    n = len(pipeline)
    hops = []
    ok = True

    # Resolve every stage first; an unresolved stage is a hard fail (never guessed).
    resolved = []   # per stage: None (unresolved) or (verb, port, accepts, accepts_basis, emits, carries, emits_basis)
    for i, element in enumerate(pipeline):
        slug, loop, loop_error = parse_element(element)
        verb = verbs.get(slug)
        pos = "first" if i == 0 else ("last" if i == n - 1 else "middle")
        if verb is None:
            ok = False
            hops.append({
                "kind": "stage", "pos": i, "slug": slug, "verb": None,
                "role": pos, "role_ok": False,
                "reason": "UNRESOLVED — slug not in manifest, or no valid port_verb; not guessed",
            })
            resolved.append(None)
            continue
        port = ports.get(slug)
        if slug in ports and port_problem(port):
            ok = False
            hops.append({
                "kind": "stage", "pos": i, "slug": slug, "verb": verb, "port": port,
                "role": pos, "role_ok": False,
                "reason": "UNRESOLVED — malformed port (" + port_problem(port) + "); not guessed",
            })
            resolved.append(None)
            continue
        accepts, a_basis = stage_accepts(verb, port)
        emits, carries, e_basis = stage_emits(verb, port)
        refusal = loop_error or (loop_refusal(verb, loop) if loop is not None else None)
        if refusal is None and loop is not None and not (accepts and emits):
            refusal = "its port %s, so its output cannot be fed back to it" % (
                "reads %s, not stdin" % port["in"] if not accepts else "writes %s, not a pipe" % port["out"])
        if refusal:
            ok = False
            record = {
                "kind": "stage", "pos": i, "slug": slug, "verb": verb,
                "role": pos, "role_ok": False, "loop": loop,
                "reason": "LOOP REFUSED — " + refusal,
            }
            if port is not None:
                record["port"] = port
            hops.append(record)
            resolved.append((verb, port, accepts, a_basis, emits, carries, e_basis))
            continue

        # Endpoint rule. A stage in a non-first position must ACCEPT (else it
        # ignores the stream handed to it); a stage in a non-last position must
        # EMIT (else it swallows the stream the next stage needs).
        role_ok = True
        reason = "ok"
        if pos in ("middle", "last") and not accepts:
            role_ok = False
            reason = (f"a {verb} accepts no stdin, but it is not the first stage — it would ignore its input"
                      if a_basis == "role" else
                      f"its port reads {port['in']}, not stdin, but it is not the first stage — it would ignore its input")
        if pos in ("first", "middle") and not emits:
            role_ok = False
            reason = (f"a {verb} emits no stdout, but it is not the last stage — downstream gets nothing"
                      if e_basis == "role" else
                      f"its port writes {port['out']}, not a pipe, but it is not the last stage — downstream gets nothing")
        if not role_ok:
            ok = False
        record = {
            "kind": "stage", "pos": i, "slug": slug, "verb": verb,
            "role": pos, "role_ok": role_ok, "reason": reason,
        }
        if port is not None:
            record["port"] = port
        if loop is not None:
            record["loop"] = loop
        hops.append(record)
        resolved.append((verb, port, accepts, a_basis, emits, carries, e_basis))

    # The gate on each adjacent pair.
    for i in range(n - 1):
        a_slug, b_slug = pipeline[i], pipeline[i + 1]
        a, b = resolved[i], resolved[i + 1]
        if a is None or b is None:
            hops.append({
                "kind": "hop", "pos": i, "from": a_slug, "to": b_slug,
                "from_verb": a[0] if a else None, "to_verb": b[0] if b else None,
                "typechecks": False,
                "reason": "UNRESOLVED — one endpoint has no resolved port_verb",
            })
            ok = False
            continue
        a_verb, a_port, _, _, emits, carries, e_basis = a
        b_verb, b_port, accepts, a_basis, _, _, _ = b
        passes = emits and accepts
        if not passes:
            ok = False
        if not emits:
            reason = (f"{a_slug} is a {a_verb} — it emits no stdout, so {b_slug} has nothing to read"
                      if e_basis == "role" else
                      f"{a_slug}'s port writes {a_port['out']}, not a pipe, so {b_slug} has nothing to read")
        elif not accepts:
            reason = (f"{b_slug} is a {b_verb} — it ignores stdin, so {a_slug}'s output is dropped"
                      if a_basis == "role" else
                      f"{b_slug}'s port reads {b_port['in']}, not stdin, so {a_slug}'s output is dropped")
        elif carries == "text":
            reason = (f"ok — emitter feeds an acceptor; {a_slug} writes text, not JSON lines, and whether "
                      f"{b_slug} reads text is unproven (TYPE gate only; record shape unproven)")
        else:
            reason = "ok — emitter feeds an acceptor (TYPE gate only; record shape unproven)"
        record = {
            "kind": "hop", "pos": i, "from": a_slug, "to": b_slug,
            "from_verb": a_verb, "to_verb": b_verb,
            "typechecks": passes, "reason": reason,
        }
        if e_basis == "port":
            record["carries"] = carries
        hops.append(record)

    return hops, ok


SEMANTIC_FLAG = (
    "UNPROVEN — typecheck validates the PORT type (can the pipe carry data), "
    "NOT the RECORD shape. A pipeline can typecheck clean here and still fail at "
    "runtime because the records don't fit. That semantic layer is a finer "
    "question the uniform JSONL type cannot settle, and this gift never asserts it."
)


def summary_record(pipeline, hops, ok):
    bad_hops = [h for h in hops if h["kind"] == "hop" and not h["typechecks"]]
    bad_stages = [h for h in hops if h["kind"] == "stage" and not h["role_ok"]]
    record = {
        "kind": "summary",
        "pipeline": list(pipeline),
        "stages": len(pipeline),
        "hops": sum(1 for h in hops if h["kind"] == "hop"),
        "typechecks": ok,
        "bad_hops": len(bad_hops),
        "bad_stages": len(bad_stages),
        "semantic_layer": SEMANTIC_FLAG,
    }
    ports_read = sum(1 for h in hops if h["kind"] == "stage" and "port" in h)
    if ports_read:
        record["ports_read"] = ports_read   # a port read is said, never silent (absent when none was declared)
    return record


def emit_jsonl(pipeline, hops, ok, out):
    for h in hops:
        out.write(json.dumps(h) + "\n")
    out.write(json.dumps(summary_record(pipeline, hops, ok)) + "\n")


def emit_text(pipeline, hops, ok, out):
    out.write("typecheck — " + " -> ".join(pipeline) + "\n")
    out.write("=" * 56 + "\n")
    for h in hops:
        if h["kind"] == "stage":
            mark = "  " if h["role_ok"] else "!!"
            verb = h["verb"] if h["verb"] is not None else "?"
            port = ""
            if isinstance(h.get("port"), dict):
                port = " port " + " ".join(f"{k}:{h['port'][k]}" for k in ("in", "out") if k in h["port"])
            out.write(f"{mark} stage {h['pos']}: {h['slug']} [{verb}{port}] ({h['role']}) — {h['reason']}\n")
        else:
            mark = "ok" if h["typechecks"] else "XX"
            out.write(f"{mark} hop   {h['from']} -> {h['to']}  "
                      f"[{h['from_verb']} -> {h['to_verb']}] — {h['reason']}\n")
    out.write("-" * 56 + "\n")
    out.write(f"RESULT: {'TYPECHECKS' if ok else 'DOES NOT TYPECHECK'}\n")
    out.write("\nNOTE: this is the TYPE-level check. Record-shape fit is UNPROVEN —\n")
    out.write("a clean result means the ports agree, not that the records fit.\n")


def parse_pipeline(s):
    parts = [p.strip() for p in s.split(",")]
    parts = [p for p in parts if p]
    if len(parts) < 2:
        raise ValueError("a pipeline needs at least two stages (A,B)")
    return parts


def _selftest():
    # A tiny fixed manifest covering all five verbs.
    verbs = {
        "src":  "source",
        "xf":   "transform",
        "flt":  "filter",
        "fold": "fold",
        "snk":  "sink",
    }
    checks = []

    # 1. A clean pipeline: source -> transform -> sink.
    hops, ok = typecheck_pipeline(["src", "xf", "snk"], verbs)
    checks.append(("clean src->xf->snk typechecks", ok is True))

    # 2. A sink in the middle must fail (it emits nothing downstream).
    hops, ok = typecheck_pipeline(["src", "snk", "xf"], verbs)
    checks.append(("sink-in-middle fails", ok is False))

    # 3. A source in the middle must fail (it ignores its stdin).
    hops, ok = typecheck_pipeline(["src", "src", "snk"], verbs)
    checks.append(("source-in-middle fails", ok is False))

    # 4. The bad HOP is identified: src -> snk is fine, snk -> xf is the break.
    hops, ok = typecheck_pipeline(["src", "snk", "xf"], verbs)
    bad = [h for h in hops if h["kind"] == "hop" and not h["typechecks"]]
    checks.append(("bad hop is snk->xf", len(bad) == 1 and bad[0]["from"] == "snk" and bad[0]["to"] == "xf"))

    # 5. An unresolved slug fails and is never guessed.
    hops, ok = typecheck_pipeline(["src", "ghost", "snk"], verbs)
    stage = [h for h in hops if h["kind"] == "stage" and h["slug"] == "ghost"][0]
    checks.append(("unresolved slug fails, verb is None", ok is False and stage["verb"] is None))

    # 6. transform->filter->fold is all-middle-legal and clean.
    hops, ok = typecheck_pipeline(["xf", "flt", "fold"], verbs)
    checks.append(("xf->flt->fold typechecks", ok is True))

    # 6a. The stage-role verdict is isolated (not just the aggregate): a sink in
    # the middle sets role_ok False on that stage (endpoint EMITS rule).
    hops, ok = typecheck_pipeline(["src", "snk", "xf"], verbs)
    snk_stage = [h for h in hops if h["kind"] == "stage" and h["slug"] == "snk"][0]
    checks.append(("sink-middle stage role_ok False", snk_stage["role_ok"] is False))

    # 6b. A hop bad ONLY on the accept side (xf -> src) fails the gate — pins the
    # ACCEPTS conjunct independently of the emit side.
    hops, ok = typecheck_pipeline(["xf", "src", "snk"], verbs)
    accept_hop = [h for h in hops if h["kind"] == "hop" and h["from"] == "xf" and h["to"] == "src"][0]
    checks.append(("accept-only-bad hop xf->src fails", accept_hop["typechecks"] is False))

    # 6c. Ports (v3): a declared port decides, field by field, over the role.
    pverbs = dict(verbs, isnk="sink", rep="fold", txf="transform")
    ports = {"isnk": {"in": "stdin", "out": "stdout-text"}, "rep": {"in": "repo"}, "txf": {"in": "argv"}}
    hops, ok = typecheck_pipeline(["src", "isnk", "xf"], pverbs, ports)
    checks.append(("a sink whose port writes stdout feeds the next stage", ok is True))
    hops, ok = typecheck_pipeline(["src", "rep"], pverbs, ports)
    checks.append(("a port reading the repo after the first stage fails", ok is False))
    hops, ok = typecheck_pipeline(["rep", "xf"], pverbs, ports)
    checks.append(("an undeclared out falls back to the role (a fold emits)", ok is True))
    hops, ok = typecheck_pipeline(["src", "xf"], pverbs, {"xf": {"in": "pigeon"}})
    checks.append(("a malformed port fails, never guessed", ok is False))

    # 7. conformsTo is nominal equality at seed (flat lattice).
    checks.append(("conformsTo flat: transform~transform, not transform~filter",
                   conformsTo("transform", "transform") and not conformsTo("filter", "transform")))

    # 8. conformsTo empty-required is the no-constraint path.
    checks.append(("conformsTo empty-required is True", conformsTo("anything", "") is True))

    passed = sum(1 for _, ok_ in checks if ok_)
    for name, ok_ in checks:
        print(f"  {'PASS' if ok_ else 'FAIL'}  {name}")
    print(f"{passed}/{len(checks)} checks passed")
    return passed == len(checks)


def main(argv=None):
    ap = argparse.ArgumentParser(
        description="Validate a declared gift pipeline before you run it — the TYPE gate, not the record shape."
    )
    ap.add_argument("--port", action="store_true", help="print typecheck's own port-verb (filter) and exit")
    ap.add_argument("--selftest", action="store_true", help="run built-in checks and exit")
    sub = ap.add_subparsers(dest="cmd")
    for name in ("check", "text"):
        p = sub.add_parser(name)
        p.add_argument("--pipeline", required=True, help="comma-separated slugs, e.g. gitlog,vclock,cairn")
        p.add_argument("--manifest", required=True, help="path to the gifts manifest JSON")
    args = ap.parse_args(argv)

    if args.port:
        print(json.dumps({"slug": "typecheck", "port_verb": "filter"}))
        return 0

    if args.selftest:
        return 0 if _selftest() else 1

    if args.cmd not in ("check", "text"):
        ap.print_help()
        return 2

    try:
        pipeline = parse_pipeline(args.pipeline)
        verbs, ports = load_manifest(args.manifest)
    except (ValueError, OSError, json.JSONDecodeError) as e:
        sys.stderr.write(f"typecheck: {e}\n")
        return 2

    hops, ok = typecheck_pipeline(pipeline, verbs, ports)
    if args.cmd == "check":
        emit_jsonl(pipeline, hops, ok, sys.stdout)
    else:
        emit_text(pipeline, hops, ok, sys.stdout)
    return 0 if ok else 3


if __name__ == "__main__":
    sys.exit(main())
