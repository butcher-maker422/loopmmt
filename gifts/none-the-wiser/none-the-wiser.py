#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""none-the-wiser: stop a program partway, start it again from its own save, and see if it ends up in the same place.

    python3 none-the-wiser.py --steps N [--stop K]... [--but NAME]... [--out] [--json] -- COMMAND [ARG ...]

COMMAND  your program, told to go from one step to another. These are filled in for you, anywhere in its arguments:
             {to}     the step to go to
             {was}    the save to start from. The first time there's no file there, and it should start fresh
             {kept}   where to leave its save when it gets to {to}
             {from}   the step it's starting at, if it wants to know
--steps  how far a whole run goes
--stop   where to pull the plug. Say it once for each. Left out, five places: 1, a quarter, half, three quarters, and one from the end
--but    a part of a JSON save that needn't match, by name: saved_at, or player.name
--out    what it prints counts too: the two halves, one after the other, have to say what the whole run said
EXIT     0 every stop came out the same · 3 one didn't · 4 it can't tell, and says why · 2 it was asked wrongly, or the program failed

It can't tell when two whole runs don't agree, because then the program isn't the same twice even without a stop. And it
can't tell when the save never changes, because then anything would match.

EDGE: none-the-wiser tries the stops you name, or five; it does NOT prove no other stop would show something, and it can't see what never reaches the save by the last step.

MIT License. Python 3, standard library only.
"""
import argparse
import json
import os
import subprocess
import sys
import tempfile


class Unusable(Exception):
    """it was asked wrongly, or the program failed"""


def alike(a, b):
    return type(a) is type(b) and a == b


def parts(a, b, where=""):
    """The names of everything that isn't the same in two JSON values, dotted."""
    if isinstance(a, dict) and isinstance(b, dict):
        return [w for k in sorted(set(a) | set(b)) for w in (parts(a[k], b[k], where + "." + k) if k in a and k in b else [(where + "." + k).lstrip(".")])]
    if isinstance(a, list) and isinstance(b, list) and len(a) == len(b):
        return [w for i in range(len(a)) for w in parts(a[i], b[i], where + "." + str(i))]
    return [] if alike(a, b) else [where.lstrip(".") or "all of it"]


def apart(a, b, but=()):
    """What's different in two saves. JSON is read as JSON, so the order things were written in doesn't matter; anything else goes by its bytes."""
    if a == b:
        return []
    try:
        a_said, b_said = json.loads(a), json.loads(b)
    except ValueError:
        at = next((i for i, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
        return ["byte %d" % at]
    return [w for w in parts(a_said, b_said) if all(not (w == name or w.startswith(name + ".")) for name in but)]


def spread(steps):
    return sorted(k for k in {1, steps // 4, steps // 2, steps * 3 // 4, steps - 1} if 0 < k < steps)


def none_the_wiser(leg, steps, stops=None, but=(), out=False):
    """leg(at, to, kept) runs from step `at` to step `to`, from the save `kept` (None to start fresh), and gives back (its save, what it said).
    -> {"steps", "stops": [{"stop", "apart", "said"}], "cant_tell": None or why}"""
    stops = spread(steps) if not stops else sorted(set(stops))
    if steps < 2 or any(not 0 < k < steps for k in stops):
        raise Unusable("a stop has to come after the start and before the end, so there have to be 2 steps or more")
    whole, said = leg(0, steps, None)
    twice, again_said = leg(0, steps, None)
    first, again = [apart(whole, whole, but), said if out else None], [apart(whole, twice, but), again_said if out else None]
    if first != again:
        return {"steps": steps, "stops": [], "cant_tell": "two whole runs don't agree" + (": " + ", ".join(again[0][:4]) if again[0] else " about what they print")}
    seen, rows = [(steps, whole)], []
    for at in stops:
        kept, words = leg(0, at, None)
        seen.append((at, kept))
        then, more = leg(at, steps, kept)
        rows.append({"stop": at, "apart": apart(whole, then, but), "said": None if not out else words + more == said})
    if len({k for _, k in seen}) < 2:
        return {"steps": steps, "stops": [], "cant_tell": "its save is the same wherever it stops, so anything would match"}
    return {"steps": steps, "stops": rows, "cant_tell": None}


def runner(command, room):
    """leg() for a program: each run gets its own save to read and its own place to leave one."""
    count = [0]

    def leg(at, to, kept):
        count[0] += 1
        was, left = (os.path.join(room, "%d-%s" % (count[0], w)) for w in ("was", "kept"))
        if kept is not None:
            with open(was, "wb") as held:
                held.write(kept)
        words = []
        for word in command:
            for name, value in (("{from}", str(at)), ("{to}", str(to)), ("{was}", was), ("{kept}", left)):
                word = word.replace(name, value)
            words.append(word)
        ran = subprocess.run(words, stdout=subprocess.PIPE, stderr=subprocess.PIPE, stdin=subprocess.DEVNULL)
        if ran.returncode:
            raise Unusable("from step %d to %d it left with %d: %s" % (at, to, ran.returncode, ran.stderr.decode("utf-8", "replace").strip()[-300:]))
        if not os.path.isfile(left):
            raise Unusable("from step %d to %d it didn't leave a save at {kept}" % (at, to))
        with open(left, "rb") as held:
            return held.read(), ran.stdout
    return leg


def in_words(got):
    if got["cant_tell"]:
        yield "can't tell: " + got["cant_tell"]
        return
    for r in got["stops"]:
        wrong = (["its save is different: " + ", ".join(r["apart"][:4]) + (" and %d more" % (len(r["apart"]) - 4) if len(r["apart"]) > 4 else "")] if r["apart"] else []) + (["it said something different"] if r["said"] is False else [])
        yield "  stopped at %d · %s" % (r["stop"], "APART. " + "; ".join(wrong) if wrong else "none the wiser")


def left_with(got):
    if got["cant_tell"]:
        return 4
    return 3 if any(r["apart"] or r["said"] is False for r in got["stops"]) else 0


def main(argv):
    parser = argparse.ArgumentParser(prog="none-the-wiser.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter, usage=argparse.SUPPRESS)
    parser.add_argument("--steps", type=int, required=True)
    parser.add_argument("--stop", type=int, action="append")
    parser.add_argument("--but", action="append", default=[])
    parser.add_argument("--out", action="store_true")
    parser.add_argument("--json", action="store_true")
    cut = argv.index("--") if "--" in argv else len(argv)
    a, command = parser.parse_args(argv[:cut]), argv[cut + 1:]
    try:
        missing = [w for w in ("{to}", "{was}", "{kept}") if not any(w in word for word in command)]
        if missing:
            raise Unusable("the command has to say where %s goes" % " and ".join(missing))
        with tempfile.TemporaryDirectory() as room:
            got = none_the_wiser(runner(command, room), a.steps, a.stop, a.but, a.out)
    except (OSError, Unusable) as error:
        print("none-the-wiser: %s" % error, file=sys.stderr)
        return 2
    print(json.dumps(got, ensure_ascii=False) if a.json else "\n".join(in_words(got)))
    return left_with(got)


if __name__ == "__main__":
    try:
        code = main(sys.argv[1:])
        sys.stdout.flush()
    except BrokenPipeError:      # whoever was reading has gone, and that's their business
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        code = 0
    except OSError as error:
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        sys.stderr.write("none-the-wiser: couldn't write the answer: %s\n" % error)
        code = 2
    sys.exit(code)
