#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""left-off-the-list: every file that names a lot of a collection but not all of it, and who it left off.

    python3 left-off-the-list.py NAMES [--in FOLDER] [--as "items/{}/"] [--at-least N] [--sheet SHEET.json] [--skip GLOB] [--json]

NAMES    the whole collection: a file with a name on each line, or a JSON list of them. - reads it from standard input.
FOLDER   where to look; this one if you don't say. Nobody has to tell it which files are lists. It finds them by what they name.
--as     how a name's written when it counts, with {} for the name. Say it once for each way. Left out, a name counts wherever it stands alone.
--at-least  a file naming this many is a list. Left out, a tenth of the collection, and never under 3.
SHEET    {"whole": ["search.json"], "partial": {"front.html": "six we picked"}, "also": ["index"]}
         whole: has to be there and name everything. partial: leaves some off on purpose, and here's why. also: names that turn up and aren't members.
         A file is said by its path from FOLDER, and * and ? work.
EXIT     0 no list leaves anybody off by accident · 3 one does · 2 it was asked wrongly

EDGE: left-off-the-list knows who a file names; it does NOT know if what it says about them is right, or see a list that names fewer than --at-least unless the sheet says it's one.

MIT License. Python 3, standard library only.
"""
import argparse
import fnmatch
import json
import os
import re
import sys

NEVER = (".git", "node_modules", "__pycache__")


class Unusable(Exception):
    """it was asked wrongly"""


def names_in(text):
    """The collection, from lines or from a JSON list."""
    if text.lstrip().startswith("["):
        try:
            names = json.loads(text)
        except ValueError as error:
            raise Unusable("the names aren't a JSON list: %s" % error)
        if not all(isinstance(n, str) for n in names):
            raise Unusable("every name in the list has to be a word")
    else:
        names = text.split("\n")
    return sorted({n.strip() for n in names if n.strip()})


def reader(names, ways=("{}",)):
    """-> look(text) -> (who's named, who's named and isn't a member). A name inside a longer one doesn't count."""
    members, looks = set(names), []
    letters = "".join(sorted(set("".join(names)) | set("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")))
    spaced = any(c.isspace() for c in letters)
    any_word = "[" + re.escape("".join(c for c in letters if not c.isspace())) + "]"
    one_of = "|".join(re.escape(n) for n in sorted(names, key=lambda n: (-len(n), n)))
    for way in ways:
        if way.count("{}") != 1:
            raise Unusable("--as says where the name goes, with one {}: %s" % way)
        before, after = way.split("{}")
        # With a space in some name there's no telling where a stranger's name stops, so only members are looked for
        looks.append((re.compile((re.escape(before) or "(?<!%s)" % any_word) + "(?=(" + (one_of if spaced else any_word + "+") + ")" + (re.escape(after) or "(?!%s)" % any_word) + ")"), bool(before or after) and not spaced))

    def look(text):
        found, strangers = set(), set()
        for pattern, tells in looks:
            for said in pattern.finditer(text):
                if said.group(1) in members:
                    found.add(said.group(1))
                elif tells:
                    strangers.add(said.group(1))
        return found, strangers
    return look


def left_off(names, files, ways=("{}",), least=None, sheet=None):
    """files: (path, text) pairs. -> [{"file", "named", "left_off", "strangers", "said", "why", "wrong"}] for every list, by path."""
    if not names:
        raise Unusable("there's nobody in the collection")
    sheet = sheet or {}
    whole, partial, also = sheet.get("whole", []), sheet.get("partial", {}), set(sheet.get("also", []))
    if not isinstance(sheet, dict) or set(sheet) - {"whole", "partial", "also"} or not isinstance(whole, list) or not isinstance(partial, dict):
        raise Unusable("a sheet has whole, a list, and partial, each with its why")
    if any(not isinstance(why, str) or not why.strip() for why in partial.values()):
        raise Unusable("a list that leaves some off on purpose has to say why")
    if set(whole) & set(partial):
        raise Unusable("it can't be whole and partial: %s" % " ".join(sorted(set(whole) & set(partial))))
    least = max(3, -(-len(names) // 10)) if least is None else least
    look, rows, met = reader(names, ways), [], set()
    says = lambda path, where: next((w for w in where if fnmatch.fnmatchcase(path, w)), None)
    for path, text in files:
        must, may = says(path, whole), says(path, partial)
        met |= {must, may}
        found, strangers = look(text)
        if len(found) < least and must is None and may is None:
            continue
        missing, strangers = sorted(set(names) - found), sorted(strangers - also)
        wrong = None
        if missing and must is not None:
            wrong = "it's meant to name everybody"
        elif missing and may is None:
            wrong = "nobody's said why"
        elif strangers and must is not None:
            wrong = "it names somebody who isn't in the collection"
        rows.append({"file": path, "named": len(found), "left_off": missing, "strangers": strangers,
                     "said": "whole" if must is not None else "partial" if may is not None else None, "why": partial.get(may), "wrong": wrong})
    for way in list(whole) + list(partial):
        if way not in met:
            rows.append({"file": way, "named": 0, "left_off": list(names), "strangers": [], "said": "whole" if way in whole else "partial", "why": partial.get(way), "wrong": "the sheet speaks of it and it isn't there"})
    return sorted(rows, key=lambda r: r["file"])


def read_folder(folder, skip=()):
    for here, folders, files in os.walk(folder):
        folders[:] = sorted(f for f in folders if f not in NEVER)
        for name in sorted(files):
            path = os.path.join(here, name)
            said = os.path.relpath(path, folder).replace(os.sep, "/")
            if any(fnmatch.fnmatchcase(said, s) for s in skip) or not os.path.isfile(path):
                continue
            with open(path, "rb") as held:
                raw = held.read()
            if b"\0" not in raw[:4096]:      # a picture names nobody
                yield said, raw.decode("utf-8", "replace")


def in_words(row, whole):
    some = ", ".join(row["left_off"][:4]) + (" and %d more" % (len(row["left_off"]) - 4) if len(row["left_off"]) > 4 else "")
    if row["wrong"]:
        return "SHORT  %s · names %d of %d, %s%s" % (row["file"], row["named"], whole, row["wrong"], ": " + (some or ", ".join(row["strangers"][:4])))
    return "whole  %s · %d" % (row["file"], row["named"]) if not row["left_off"] else "part   %s · names %d of %d: %s" % (row["file"], row["named"], whole, row["why"])


def main(argv):
    parser = argparse.ArgumentParser(prog="left-off-the-list.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter, usage=argparse.SUPPRESS)
    parser.add_argument("names")
    parser.add_argument("--in", dest="folder", default=".")
    parser.add_argument("--as", dest="ways", action="append")
    parser.add_argument("--at-least", type=int)
    parser.add_argument("--sheet")
    parser.add_argument("--skip", action="append", default=[])
    parser.add_argument("--json", action="store_true")
    a = parser.parse_args(argv)
    try:
        if a.names == "-":
            names = names_in(sys.stdin.read())
        else:
            with open(a.names, encoding="utf-8") as held:
                names = names_in(held.read())
        sheet = None
        if a.sheet:
            with open(a.sheet, encoding="utf-8") as held:
                sheet = json.load(held)
        if not os.path.isdir(a.folder):
            raise Unusable("there's no folder %s" % a.folder)
        own = {os.path.relpath(p, a.folder).replace(os.sep, "/") for p in (a.names, a.sheet) if p and p != "-"}
        rows = left_off(names, read_folder(a.folder, list(a.skip) + sorted(own)), a.ways or ("{}",), a.at_least, sheet)
    except (OSError, ValueError, Unusable) as error:
        print("left-off-the-list: %s" % error, file=sys.stderr)
        return 2
    bad = [r["file"] for r in rows if r["wrong"]]
    if a.json:
        print(json.dumps({"names": len(names), "lists": rows, "bad": bad}, ensure_ascii=False))
    else:
        for row in rows:
            print("  " + in_words(row, len(names)))
        print("%d in the collection · %d lists · %d left somebody off by accident" % (len(names), len(rows), len(bad)))
    return 3 if bad else 0


if __name__ == "__main__":
    try:
        code = main(sys.argv[1:])
        sys.stdout.flush()
    except BrokenPipeError:      # whoever was reading has gone, and that's their business
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        code = 0
    except OSError as error:
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        sys.stderr.write("left-off-the-list: couldn't write the answer: %s\n" % error)
        code = 2
    sys.exit(code)
