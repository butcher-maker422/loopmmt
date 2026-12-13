#!/usr/bin/env python3
"""Mutation-bitten tests for map.py.

Each test asserts a specific behavior; the suite is proven to go RED under a
planted mutation (see test_mutation_is_detected) so a no-op test can't pass green.
Run: python3 test_map.py
"""
import io
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import map as M  # noqa: E402


def _manifest(entries):
    fd, path = tempfile.mkstemp(suffix=".json")
    with os.fdopen(fd, "w") as f:
        json.dump({"gifts": entries}, f)
    return path


class TestPortGate(unittest.TestCase):
    def test_emits_gate(self):
        # everything but sink emits
        self.assertTrue(M.EMITS("source"))
        self.assertTrue(M.EMITS("transform"))
        self.assertTrue(M.EMITS("filter"))
        self.assertTrue(M.EMITS("fold"))
        self.assertFalse(M.EMITS("sink"))

    def test_accepts_gate(self):
        # everything but source accepts
        self.assertFalse(M.ACCEPTS("source"))
        self.assertTrue(M.ACCEPTS("transform"))
        self.assertTrue(M.ACCEPTS("filter"))
        self.assertTrue(M.ACCEPTS("fold"))
        self.assertTrue(M.ACCEPTS("sink"))


class TestComposeMap(unittest.TestCase):
    def setUp(self):
        # 1 of each of 4 verbs; hand-computed answer = 7 composable ordered pairs
        self.decl = [("s", "source"), ("t", "transform"), ("f", "filter"), ("k", "sink")]

    def test_pair_count_hand_computed(self):
        cm = M.compose_map(self.decl)
        self.assertEqual(len(cm["pairs"]), 7)

    def test_closed_form_matches_enumeration(self):
        cm = M.compose_map(self.decl)
        self.assertEqual(cm["closed_form"], len(cm["pairs"]))
        self.assertTrue(cm["closed_form_matches"])

    def test_source_feeds_all_acceptors_no_fan_in(self):
        cm = M.compose_map(self.decl)
        self.assertEqual(cm["fan_out"]["s"], 3)   # feeds t, f, k
        self.assertNotIn("s", cm["fan_in"])        # source is fed by nobody

    def test_sink_fed_by_all_emitters_no_fan_out(self):
        cm = M.compose_map(self.decl)
        self.assertEqual(cm["fan_in"]["k"], 3)     # fed by s, t, f
        self.assertNotIn("k", cm["fan_out"])       # sink feeds nobody

    def test_no_self_pairs(self):
        cm = M.compose_map(self.decl)
        for a, b in cm["pairs"]:
            self.assertNotEqual(a, b)

    def test_density(self):
        cm = M.compose_map(self.decl)
        # 7 composable / 12 ordered = 0.5833...
        self.assertAlmostEqual(cm["density"], 7 / 12, places=4)


class TestDeclarationHonesty(unittest.TestCase):
    def test_undeclared_excluded_not_guessed(self):
        path = _manifest([
            {"slug": "a", "port_verb": "source"},
            {"slug": "b"},                       # no port_verb
            {"slug": "c", "port_verb": "bogus"},  # invalid
        ])
        declared, undeclared = M.load_declared(path)
        os.unlink(path)
        self.assertEqual([d[0] for d in declared], ["a"])
        self.assertEqual(set(undeclared), {"b", "c"})

    def test_summary_reports_undeclared_count(self):
        path = _manifest([
            {"slug": "a", "port_verb": "source"},
            {"slug": "b"},
        ])
        declared, undeclared = M.load_declared(path)
        os.unlink(path)
        cm = M.compose_map(declared)
        rec = M.summary_record(cm, undeclared)
        self.assertEqual(rec["undeclared_count"], 1)
        self.assertIn("b", rec["undeclared"])

    def test_summary_carries_semantic_unproven_flag(self):
        cm = M.compose_map([("a", "source"), ("b", "sink")])
        rec = M.summary_record(cm, [])
        self.assertIn("UNPROVEN", rec["semantic_layer"])


class TestReadEmitsJSONL(unittest.TestCase):
    def test_read_emits_pairs_then_summary(self):
        cm = M.compose_map([("s", "source"), ("k", "sink")])
        buf = io.StringIO()
        M.emit_read(cm, [], buf)
        lines = [json.loads(x) for x in buf.getvalue().strip().split("\n")]
        self.assertEqual(lines[0]["kind"], "pair")
        self.assertEqual(lines[0]["from"], "s")
        self.assertEqual(lines[0]["to"], "k")
        self.assertEqual(lines[-1]["kind"], "summary")

    def test_own_port_is_fold(self):
        out = io.StringIO()
        saved = sys.stdout
        try:
            sys.stdout = out
            M.main(["--port"])
        finally:
            sys.stdout = saved
        self.assertEqual(json.loads(out.getvalue())["port_verb"], "fold")


class TestManifestShapes(unittest.TestCase):
    def test_bare_list_manifest(self):
        fd, path = tempfile.mkstemp(suffix=".json")
        with os.fdopen(fd, "w") as f:
            json.dump([{"slug": "a", "port_verb": "source"}], f)
        declared, _ = M.load_declared(path)
        os.unlink(path)
        self.assertEqual(declared, [("a", "source")])

    def test_no_entry_list_raises(self):
        fd, path = tempfile.mkstemp(suffix=".json")
        with os.fdopen(fd, "w") as f:
            json.dump({"nope": 1}, f)
        with self.assertRaises(ValueError):
            M.load_declared(path)
        os.unlink(path)


def _write(text):
    fd, path = tempfile.mkstemp(suffix=".json")
    with os.fdopen(fd, "w") as f:
        f.write(text)
    return path


def _run_main(argv):
    out, err = io.StringIO(), io.StringIO()
    so, se = sys.stdout, sys.stderr
    try:
        sys.stdout, sys.stderr = out, err
        code = M.main(argv)
    finally:
        sys.stdout, sys.stderr = so, se
    return code, out.getvalue(), err.getvalue()


class TestV2HouseManifest(unittest.TestCase):
    """v2 (S12.2143): the house manifest is JSON Lines; map reads it (Blueprint B3.2.1, B6.1)."""
    def test_json_lines_manifest_with_a_header_line_is_read(self):
        lines = [{"_comment": "header, no slug"}, {"slug": "s", "port_verb": "source"}, {"slug": "k", "port_verb": "sink"}]
        path = _write("\n".join(json.dumps(x) for x in lines) + "\n")
        declared, undeclared, ports, reasons = M.read_manifest(path)
        os.unlink(path)
        self.assertEqual(sorted(declared), [("k", "sink"), ("s", "source")])
        self.assertEqual((undeclared, ports, reasons), ([], {}, {}))

    def test_a_line_that_is_not_json_is_refused_with_exit_2(self):
        path = _write('{"slug": "s", "port_verb": "source"}\nnot json\n')
        code, out, err = _run_main(["summary", "--manifest", path])
        os.unlink(path)
        self.assertEqual((code, out), (2, ""))
        self.assertTrue(err.startswith("map: ") and "line 2" in err)

    def test_a_document_with_no_entry_list_is_refused_with_exit_2_not_a_traceback(self):
        path = _write('{"nope": 1}')
        code, out, err = _run_main(["read", "--manifest", path])
        os.unlink(path)
        self.assertEqual((code, out), (2, ""))
        self.assertIn("no entry list", err)


class TestV2DeclaredPorts(unittest.TestCase):
    """v2: a declared in/out decides its side over the role, field by field (B3.2.2; typecheck v3's rule)."""
    def setUp(self):
        self.decl = [("lat", "fold"), ("iso", "sink"), ("porch", "transform"), ("wl", "fold"), ("src", "source")]
        self.ports = {"iso": {"in": "stdin", "out": "stdout-text"}, "porch": {"in": "stdin", "out": "stdout-text"},
                      "wl": {"in": "repo"}}

    def test_a_declared_in_other_than_stdin_is_fed_by_nobody(self):
        cm = M.compose_map(self.decl, self.ports)
        self.assertFalse([p for p in cm["pairs"] if p[1] == "wl"])

    def test_an_undeclared_out_falls_back_to_the_role(self):
        cm = M.compose_map(self.decl, self.ports)
        self.assertIn(("wl", "porch"), cm["pairs"])

    def test_a_sink_that_declares_a_text_out_feeds_and_its_pairs_carry_text(self):
        cm = M.compose_map(self.decl, self.ports)
        self.assertIn(("iso", "porch"), cm["pairs"])
        buf = io.StringIO()
        M.emit_read(cm, [], buf)
        recs = [json.loads(x) for x in buf.getvalue().splitlines()]
        iso = [r for r in recs if r.get("from") == "iso"]
        self.assertTrue(iso and all(r["carries"] == "text" for r in iso))
        self.assertTrue(all("carries" not in r for r in recs if r.get("from") == "lat"))

    def test_a_declared_file_or_none_out_feeds_nobody(self):
        cm = M.compose_map([("w", "transform"), ("x", "transform"), ("t", "transform")],
                           {"w": {"out": "file"}, "x": {"out": "none"}})
        self.assertFalse([p for p in cm["pairs"] if p[0] in ("w", "x")])
        self.assertIn(("t", "w"), cm["pairs"])

    def test_the_closed_form_still_counts_the_pairs_with_ports(self):
        cm = M.compose_map(self.decl, self.ports)
        self.assertTrue(cm["closed_form_matches"])
        self.assertEqual(cm["closed_form"], len(cm["pairs"]))

    def test_a_malformed_port_makes_the_tool_undeclared_with_its_reason(self):
        path = _manifest([{"slug": "a", "port_verb": "transform", "port": {"in": "socket"}},
                          {"slug": "b", "port_verb": "transform", "port": "stdin"},
                          {"slug": "c", "port_verb": "transform", "port": {"err": "x"}},
                          {"slug": "d", "port_verb": "transform", "port": {}},
                          {"slug": "e", "port_verb": "transform"}])
        declared, undeclared, ports, reasons = M.read_manifest(path)
        os.unlink(path)
        self.assertEqual(declared, [("e", "transform")])
        self.assertEqual(undeclared, ["a", "b", "c", "d"])
        self.assertTrue(all(reasons[k].startswith("malformed port") for k in "abcd"))

    def test_no_port_means_no_new_summary_fields(self):
        rec = M.summary_record(M.compose_map([("a", "source"), ("b", "sink")]), [])
        self.assertNotIn("ports_read", rec)
        self.assertNotIn("undeclared_reasons", rec)


class TestV2OneNameOneTool(unittest.TestCase):
    """v2: an entry is one tool, named once (B3.2.6, B6.3)."""
    def test_every_occurrence_of_a_duplicated_slug_is_undeclared_and_never_pairs_with_itself(self):
        path = _manifest([{"slug": "a", "port_verb": "transform"}, {"slug": "a", "port_verb": "transform"},
                          {"slug": "b", "port_verb": "sink"}])
        declared, undeclared, _, reasons = M.read_manifest(path)
        os.unlink(path)
        self.assertEqual(declared, [("b", "sink")])
        self.assertEqual(undeclared, ["a", "a"])
        self.assertEqual(reasons, {"a": "duplicate slug"})

    def test_an_entry_with_no_slug_is_named_by_its_place_not_crashed_on(self):
        path = _manifest([{"slug": "a", "port_verb": "transform"}, {"port_verb": "sink"}, "loose"])
        code, out, _ = _run_main(["summary", "--manifest", path])
        os.unlink(path)
        rec = json.loads(out)
        self.assertEqual(code, 0)
        self.assertEqual(rec["undeclared"], ["<entry 2>", "<entry 3>"])
        self.assertEqual(rec["undeclared_reasons"], {"<entry 2>": "no slug", "<entry 3>": "not an object"})

    def test_load_declared_keeps_v1s_two_part_answer_for_callers(self):
        path = _manifest([{"slug": "a", "port_verb": "source"}])
        loaded = M.load_declared(path)
        os.unlink(path)
        self.assertEqual(loaded, ([("a", "source")], []))


class TestMutationIsDetected(unittest.TestCase):
    """Prove the suite is not a no-op: a planted mutation must break a test."""
    def test_mutation_is_detected(self):
        decl = [("s", "source"), ("t", "transform"), ("f", "filter"), ("k", "sink")]
        # Mutate EMITS to always-True (sink wrongly counted as an emitter).
        saved = M.EMITS
        try:
            M.EMITS = lambda v: True
            cm = M.compose_map(decl)
            # Under always-True EMITS: emitters=4, acceptors=3, both={t,f,k}=3,
            # so pairs = |E|*|A| - |E∩A| = 4*3 - 3 = 9, NOT the correct 7.
            self.assertNotEqual(len(cm["pairs"]), 7,
                                "mutation did not change the result — suite is a no-op")
            self.assertEqual(len(cm["pairs"]), 9)
        finally:
            M.EMITS = saved
        # Confirm restoration: the real function gives 7 again.
        self.assertEqual(len(M.compose_map(decl)["pairs"]), 7)


if __name__ == "__main__":
    unittest.main(verbosity=2)
