# map

**Show what-composes-with-what across a folder of small JSONL tools.**

You have a set of little command-line tools that each read JSON-lines on stdin
and write JSON-lines on stdout. Some can be piped together; some can't. `map`
folds the whole set into a composition map: who can feed whom, how densely the
set composes, and which tools light up the most pipelines.

```
$ python3 map.py text --manifest gifts-manifest.json
Composition map — 144 tool(s) with a declared port-verb
========================================================
composable ordered pairs (A can feed B): 16247 / 20592
composition density: 78.9%
closed-form check |E|*|A|-|E∩A| = 16247  (matches: True)
verb census: {'fold': 34, 'transform': 55, 'sink': 12, 'source': 19, 'filter': 24}
declared ports read: 5 (a declared in/out decides its side over the role)
prints text, not JSON lines: conflict, grain, iso-sink, porch (whether the next tool reads text is unproven)
...
```

## The model

Every tool declares one **port-verb** — the type-level shape of its stdin/stdout
contract on the shared JSON-lines interface. Five verbs, and only five:

| verb        | contract                       | meaning                                  |
|-------------|--------------------------------|------------------------------------------|
| `source`    | nothing → JSONL                | emits; no meaningful stdin               |
| `transform` | JSONL → JSONL                  | record in, record out                    |
| `filter`    | JSONL → JSONL′ (output ⊆ input)| record in, a subset out                  |
| `fold`      | JSONL → JSONL_agg              | records in, an aggregate/narrower record |
| `sink`      | JSONL → nothing                | terminal side effect, no pipeable stdout |

The composition rule at the type level is one line:

> **A can feed B** ⇔ A **emits** (A.verb ≠ `sink`) **and** B **accepts** (B.verb ≠ `source`).

`map` counts every ordered pair (A, B), A ≠ B, that passes it, and reports the
density: composable pairs over total possible pairs.

## It reads declarations, it does not guess

`map` does not keep its own hardcoded list of which tool has which verb. It
**reads** each tool's declared `port_verb` from the manifest — the same field the
companion `port` tool reads and checks. A tool that declares no port-verb is
reported as **undeclared** and excluded from the map, with a count. It is never
silently assigned a verb. The map is only ever as honest as the declarations
beneath it, and it says so.

## Declared ports (v2)

A role is a good default and sometimes the wrong word. A `sink` may still print a
report; a `fold` may read the repository, not stdin. A tool can say so with a
`port`:

```json
{"slug": "iso-sink", "port_verb": "sink", "port": {"in": "stdin", "out": "stdout-text"}}
{"slug": "worklog",  "port_verb": "fold", "port": {"in": "repo"}}
```

A declared field decides its side; an undeclared one falls back to the role.
`in` accepts a pipe only if it is `stdin`; `out` feeds one only if it is
`stdout-jsonl` or `stdout-text`. A pair whose head prints text says
`"carries": "text"` — whether the next tool reads text is unproven, like every
record shape. A port that is not an object, or names an unknown key or value,
makes that tool **undeclared**, with its reason. The rule is the same one the
`typecheck` and `conductor` gifts use.

## One name, one tool

An entry that is not an object, or has no `slug`, is undeclared as `<entry N>`.
A slug named twice is undeclared every time it appears — `map` never picks which
twin is real, and never lets a tool feed itself. The summary's
`undeclared_reasons` says why, when the reason is anything but a missing verb.

## The honest ceiling

`map` renders the **type**-level answer: can the pipe carry data at all. It does
**not** assert that the **records** fit. A `transform` that emits `{event}` records
type-checks clean into a `filter` that expects `{file}` records — and fails at
runtime. That finer, record-shape question the uniform JSONL type cannot settle,
and `map` never claims it can. It flags the semantic layer as *unproven* in every
rendering.

`map`'s own port-verb is `fold`: a set of gift declarations in, one aggregate
composition-map record out.

## Usage

```
map read    --manifest FILE   # JSONL: one {"kind":"pair",...} per composable pair, then a {"kind":"summary",...}
map summary --manifest FILE   # just the summary record (the aggregate)
map text    --manifest FILE   # human-readable rendering (not JSONL)
map --port                    # print map's own port-verb (fold)
```

The manifest may be a bare JSON list of entries, an object with a
`gifts` / `tools` / `entries` list, or JSON Lines (one object per line; a line
with no `slug` is a header and is passed over; a line that is not JSON is
refused). Each entry needs a `slug` and (to appear on the map) a `port_verb`.
A manifest `map` cannot read exits 2 with `map: <why>` on stderr.

## Requirements

Python 3, standard library only. No dependencies.

## License

MIT. See `LICENSE`.
