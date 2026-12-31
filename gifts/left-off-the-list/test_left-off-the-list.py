#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""python3 test_left-off-the-list.py: exit 0 all hold, 1 one doesn't"""
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
TOOL = os.path.join(HERE, "left-off-the-list.py")
sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("left_off_the_list", TOOL)
L = importlib.util.module_from_spec(spec)
spec.loader.exec_module(L)

BIRDS = ["wren", "robin", "crow", "blue-jay", "jay", "owl"]
ALL = "wren robin crow blue-jay jay owl"


class Lists(unittest.TestCase):
    def go(self, files, names=BIRDS, **more):
        return {r["file"]: r for r in L.left_off(names, sorted(files.items()), **more)}

    def test_a_list_that_stopped_growing_is_found_without_being_told_where_it_is(self):
        got = self.go({"page.html": ALL, "search.json": "wren robin crow", "poem.txt": "an owl sat"})
        self.assertEqual((got["search.json"]["left_off"], got["search.json"]["wrong"]), (["blue-jay", "jay", "owl"], "nobody's said why"))
        self.assertIsNone(got["page.html"]["wrong"])
        self.assertNotIn("poem.txt", got)

    def test_a_name_inside_a_longer_one_is_not_that_name(self):
        got = self.go({"a": "wren robin crow owl blue-jay owls crowbar"})["a"]
        self.assertEqual(got["left_off"], ["jay"])
        self.assertEqual(self.go({"a": "wren robin crow owls crowbar"})["a"]["named"], 3)

    def test_leaving_some_off_on_purpose_needs_a_reason(self):
        files = {"front.html": "wren robin crow"}
        self.assertIsNone(self.go(files, sheet={"partial": {"front.html": "three we like"}})["front.html"]["wrong"])
        for sheet in ({"partial": {"front.html": " "}}, {"partial": {"front.html": None}}):
            with self.assertRaises(L.Unusable):
                self.go(files, sheet=sheet)

    def test_a_list_that_has_to_be_whole_is_told_on_when_it_is_empty_or_gone(self):
        got = self.go({"search.json": "nothing here", "other": ALL}, sheet={"whole": ["search.json", "sitemap.xml"]})
        self.assertEqual((got["search.json"]["named"], got["search.json"]["wrong"]), (0, "it's meant to name everybody"))
        self.assertEqual(got["sitemap.xml"]["wrong"], "the sheet speaks of it and it isn't there")

    def test_somebody_who_left_the_collection_is_still_on_a_list(self):
        page = " ".join("birds/%s/" % b for b in BIRDS + ["dodo", "index"])
        ways = ("birds/{}/",)
        self.assertEqual(self.go({"a": page}, ways=ways, sheet={"whole": ["a"], "also": ["index"]})["a"]["wrong"], "it names somebody who isn't in the collection")
        self.assertEqual(self.go({"a": page}, ways=ways)["a"]["strangers"], ["dodo", "index"])
        self.assertIsNone(self.go({"a": page}, ways=ways, sheet={"whole": ["a"], "also": ["index", "dodo"]})["a"]["wrong"])

    def test_only_the_way_you_say_counts(self):
        files = {"a": ALL + " birds/wren/ birds/robin/ birds/crow/birds/owl/"}
        self.assertEqual(self.go(files, ways=("birds/{}/",))["a"]["named"], 4)
        self.assertEqual(self.go(files, ways=("birds/{}/", '"{}"'))["a"]["named"], 4)
        self.assertEqual(self.go({"a": '"wren","robin" birds/crow/'}, ways=("birds/{}/", '"{}"'))["a"]["named"], 3)

    def test_two_names_side_by_side_share_what_is_between_them(self):
        self.assertEqual(self.go({"a": "/wren/robin/crow/"}, ways=("/{}/",))["a"]["named"], 3)

    def test_how_many_make_a_list(self):
        many = ["n%d" % i for i in range(41)]
        self.assertEqual(list(self.go({"four": " ".join(many[:4]), "five": " ".join(many[:5])}, names=many)), ["five"])
        self.assertEqual(list(self.go({"two": "wren robin"})), [])
        self.assertEqual(list(self.go({"two": "wren robin"}, least=2)), ["two"])

    def test_names_with_spaces_and_dots_in_them(self):
        names = ["Good Year", "Good", "v1.2", "Too Few"]
        got = self.go({"a": "Good Year, v1.2 and Too Few"}, names=names)["a"]
        self.assertEqual(got["left_off"], ["Good"])

    def test_a_star_stands_for_a_whole_family_of_files(self):
        files = {"old/jan.html": "wren robin crow", "old/feb.html": "wren robin owl"}
        got = self.go(files, sheet={"partial": {"old/*": "as it was that month"}})
        self.assertEqual([r["wrong"] for r in got.values()], [None, None])

    def test_a_sheet_that_makes_no_sense_is_refused(self):
        for sheet in ({"whole": "a"}, {"partial": ["a"]}, {"hole": []}, {"whole": ["a"], "partial": {"a": "why"}}):
            with self.assertRaises(L.Unusable):
                self.go({"a": ALL}, sheet=sheet)
        for more in ({"names": []}, {"ways": ("birds/",)}, {"ways": ("{}{}",)}):
            with self.assertRaises(L.Unusable):
                self.go({"a": ALL}, **more)

    def test_the_collection_can_be_lines_or_json(self):
        self.assertEqual(L.names_in("b\n\n a \r\nb\n"), ["a", "b"])
        self.assertEqual(L.names_in(' ["b", "a"]'), ["a", "b"])
        for bad in ("[1]", "[oops"):
            with self.assertRaises(L.Unusable):
                L.names_in(bad)

    def test_from_a_terminal(self):
        with tempfile.TemporaryDirectory() as home:
            def put(name, text, how="w"):
                os.makedirs(os.path.dirname(os.path.join(home, name)), exist_ok=True)
                with open(os.path.join(home, name), how) as out:
                    out.write(text)
            put("birds.txt", "\n".join(BIRDS))
            put("site/all.html", ALL)
            put("site/search.json", "wren robin crow owl")
            put("site/.git/packed", "wren robin crow")
            put("site/photo.png", b"\0wren robin crow", "wb")
            run = lambda *a, **k: subprocess.run([sys.executable, TOOL] + list(a), capture_output=True, text=True, cwd=home, **k)
            r = run("birds.txt")
            self.assertEqual(r.returncode, 3, r.stderr)
            self.assertIn("SHORT  site/search.json · names 4 of 6, nobody's said why: blue-jay, jay", r.stdout)
            self.assertIn("6 in the collection · 2 lists · 1 left somebody off by accident", r.stdout)
            self.assertEqual(json.loads(run("birds.txt", "--json", "--in", "site").stdout)["bad"], ["search.json"])
            self.assertEqual(run("birds.txt", "--skip", "site/s*").returncode, 0)
            self.assertEqual(run("-", "--in", "site", input=ALL.replace(" ", "\n")).returncode, 3)
            put("sheet.json", json.dumps({"partial": {"site/search.json": "four for now"}}))
            r = run("birds.txt", "--sheet", "sheet.json")
            self.assertEqual((r.returncode, "part   site/search.json · names 4 of 6: four for now" in r.stdout), (0, True))
            self.assertEqual([run(*a).returncode for a in ((), ("no.txt",), ("birds.txt", "--in", "no"), ("birds.txt", "--sheet", "birds.txt"))], [2, 2, 2, 2])
            self.assertIn("EDGE: left-off-the-list", run("--help").stdout)


if __name__ == "__main__":
    unittest.main()
