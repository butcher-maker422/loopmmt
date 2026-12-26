#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""The battery for next-when-answered. Expected answers were worked out by hand from each small log, never from the gift.
Run: python3 test_next-when-answered.py"""
import datetime
import importlib.util
import json
import os
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
GIFT = os.path.join(HERE, "next-when-answered.py")
spec = importlib.util.spec_from_file_location("next_when_answered", GIFT)
gift = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gift)
Ask = gift.Ask


def day(n):
    return "2026-12-%02d" % n


class WhatSomebodyMayHold(unittest.TestCase):
    def test_everybody_starts_with_one(self):
        self.assertEqual(gift.may_hold([], 10), 1)

    def test_each_answer_is_one_more_up_to_five(self):
        self.assertEqual([gift.may_hold([Ask(1, answered=2)] * n, 10) for n in range(7)], [1, 2, 3, 4, 5, 5, 5])

    def test_the_most_is_yours_to_say(self):
        self.assertEqual([gift.may_hold([Ask(1, answered=2)] * 9, 10, most) for most in (1, 3, 20)], [1, 3, 10])

    def test_letting_one_go_by_goes_back_to_one(self):
        self.assertEqual(gift.may_hold([Ask(1, answered=2)] * 4 + [Ask(3, due=5)], 10), 1)

    def test_its_day_has_to_be_over(self):
        asks = [Ask(1, answered=2), Ask(3, due=10)]
        self.assertEqual([gift.may_hold(asks, now) for now in (10, 11)], [2, 1])

    def test_an_answer_on_the_last_day_is_in_time(self):
        self.assertEqual(gift.may_hold([Ask(1, due=5, answered=5)], 10), 2)

    def test_a_late_answer_starts_them_again_at_two(self):
        self.assertEqual(gift.may_hold([Ask(1, answered=2)] * 4 + [Ask(3, due=5, answered=8)], 10), 2)

    def test_an_answer_the_day_another_goes_by_came_first(self):
        gone = Ask(1, due=5, withdrawn=9)
        self.assertEqual([gift.may_hold([gone, Ask(2, answered=when)], 10) for when in (5, 6)], [1, 2])

    def test_only_the_last_one_let_go_by_counts(self):
        asks = [Ask(1, due=3, withdrawn=4), Ask(4, answered=5), Ask(5, due=8, withdrawn=9), Ask(9, answered=10)]
        self.assertEqual(gift.may_hold(asks, 12), 2)

    def test_taking_one_back_earns_nothing(self):
        self.assertEqual(gift.may_hold([Ask(1, withdrawn=2)] * 3, 10), 1)

    def test_taking_one_back_in_time_costs_nothing(self):
        self.assertEqual(gift.may_hold([Ask(1, answered=1), Ask(1, due=5, withdrawn=5)], 10), 2)

    def test_no_due_day_is_never_let_go_by(self):
        self.assertEqual(gift.may_hold([Ask(1, answered=2), Ask(1)], 10**6), 2)

    def test_what_has_not_happened_yet_is_not_read(self):
        asks = [Ask(1, answered=8), Ask(1, due=9, answered=12)]
        self.assertEqual([gift.may_hold(asks, now) for now in (7, 8, 10, 12)], [1, 2, 1, 2])

    def test_one_not_sent_yet_is_not_held(self):
        self.assertEqual([gift.is_open(Ask(5, answered=8), now) for now in (4, 5, 7, 8)], [False, True, True, False])


class WhoseTurn(unittest.TestCase):
    def test_one_each_and_round_again(self):
        self.assertEqual(gift.turns(["a", "a", "b", "b", "c"], lambda _name: 2), [0, 2, 4, 1, 3])

    def test_nobody_goes_past_their_room(self):
        self.assertEqual(gift.turns(["a", "a", "b", "b"], {"a": 1, "b": 2}.get), [0, 2, 3])

    def test_the_first_ten_are_a_fair_ten(self):
        first = gift.turns(["flood"] * 50 + ["sam", "ann"], lambda _name: 5)[:3]
        self.assertEqual(first, [0, 50, 51])

    def test_nobody_never_goes(self):
        self.assertEqual(gift.turns([None, "a", None], lambda _name: 5), [1])

    def test_more_held_than_allowed_is_no_room(self):
        self.assertEqual(gift.turns(["a"] * 5, lambda _name: -3), [])


class AtTheCommandLine(unittest.TestCase):
    def ask(self, log, queue, *options, now=day(20), away=None):
        with tempfile.TemporaryDirectory() as room:
            for name, rows in (("log", log), ("queue", queue)):
                with open(os.path.join(room, name), "w", encoding="utf-8") as fh:
                    fh.write("".join((row if isinstance(row, str) else json.dumps(row)) + "\n" for row in rows))
            if away is not None:
                with open(os.path.join(room, "away"), "w", encoding="utf-8") as fh:
                    fh.write(away)
                options += ("--away", "away")
            done = subprocess.run([sys.executable, GIFT, "--log", "log", *(["--now", now] if now else []), *options, "queue"],
                                  cwd=room, capture_output=True, text=True, timeout=30)
            return done.returncode, done.stdout, done.stderr

    def refused(self, log, queue, *options, says, **more):
        code, out, err = self.ask(log, queue, *options, **more)
        self.assertEqual((code, out), (2, ""))
        self.assertIn(says, err)

    def test_the_ones_to_send_come_out_as_they_went_in(self):
        odd = '{"z": 1,  "to":"sam" }'
        self.assertEqual(self.ask([], [odd, odd])[:2], (0, odd + "\n"))

    def test_the_count_says_what_the_rest_wait_for(self):
        queue = [{"to": "dara"}, {"to": "dara"}, {"to": "sam"}, {"to": None}, {"to": "ann", "id": "A1"}]
        log = [{"to": "ann", "id": "A1", "sent": day(1)}]
        self.assertEqual(self.ask(log, queue, away="sam\n")[2], "next-when-answered: 1 to send; 4 wait (1 for an answer, "
                         "1 for somebody who's away, 1 for a name, 1 already sent)\n")

    def test_held_prints_every_one_that_waits(self):
        code, out, _err = self.ask([], [{"to": "a", "n": 1}, {"to": "a", "n": 2}, {"n": 3}], "--held")
        self.assertEqual((code, [json.loads(line)["n"] for line in out.splitlines()]), (0, [2, 3]))

    def test_people_is_a_sentence_each_by_name(self):
        log = [{"to": "dara", "sent": day(1), "answered": day(2)}, {"to": "dara", "sent": day(3)}, {"to": "bo", "sent": day(1), "due": day(5)}]
        out = self.ask(log, [{"to": "sam"}], "--people", away="sam\n")[1]
        self.assertEqual(out.splitlines(), [
            "bo may hold 1 and holds 1: no room. 0 answered, 1 let go by.",
            "dara may hold 2 and holds 1: room for 1. 1 answered, 0 let go by.",
            "sam may hold 1 and holds 0: away: nothing now. 0 answered, 0 let go by."])

    def test_somebody_who_is_away_has_no_room_in_the_record_either(self):
        said = json.loads(self.ask([], [{"to": "sam"}, {"to": "ann"}], "--json", away="sam\n")[1])
        self.assertEqual([(name, said["people"][name]["room"]) for name in ("ann", "sam")], [("ann", 1), ("sam", 0)])

    def test_within_gives_a_due_day_to_what_has_none(self):
        log = [{"to": "a", "sent": day(1), "answered": day(1)}, {"to": "a", "sent": day(2)}]
        self.assertEqual([len(self.ask(log, [{"to": "a"}] * 2, *more)[1].splitlines()) for more in ((), ("--within", "18"), ("--within", "17"))], [1, 1, 0])

    def test_an_away_list_with_strangers_and_blank_lines_is_fine(self):
        self.assertEqual(self.ask([], [{"to": "a"}, {"to": "b"}], away="nobody\n\r\nb\r\n")[1], '{"to": "a"}\n')

    def test_today_is_today_unless_you_say(self):
        yesterday = (datetime.date.today() - datetime.timedelta(1)).isoformat()
        log = [{"to": "a", "sent": "2020-01-01", "answered": "2020-01-02"}, {"to": "a", "sent": "2020-01-01", "due": yesterday}]
        self.assertEqual(self.ask(log, [{"to": "a"}], now=None)[1], "")

    def test_the_same_files_print_the_same_bytes(self):
        log = [{"to": name, "sent": day(1), "answered": day(3)} for name in "edcba"]
        queue = [{"to": name} for name in "abcde"] * 3
        self.assertEqual(len({self.ask(log, queue, "--json") for _ in range(4)}), 1)

    def test_a_name_that_is_a_number_is_one_person(self):
        log = [{"to": 42, "sent": day(1)}, {"to": "7", "sent": day(1)}]
        self.assertEqual(self.ask(log, [{"to": "42"}, {"to": 7}, {"to": 8}])[1], '{"to": 8}\n')

    def test_the_same_id_twice_in_one_queue_goes_once(self):
        log = [{"to": "a", "sent": day(1), "answered": day(2)}]
        self.assertEqual(self.ask(log, [{"to": "a", "id": "B"}, {"to": "a", "id": "B"}, {"to": "a", "id": "C"}])[1],
                         '{"to": "a", "id": "B"}\n{"to": "a", "id": "C"}\n')

    def test_a_queue_from_a_pipe(self):
        with tempfile.NamedTemporaryFile("w", suffix=".jsonl") as log:
            done = subprocess.run([sys.executable, GIFT, "--log", log.name], input='{"to":"a"}\n{"to":"a"}\n', capture_output=True, text=True)
        self.assertEqual((done.returncode, done.stdout), (0, '{"to":"a"}\n'))

    def test_a_log_and_a_queue_cannot_share_a_pipe(self):
        done = subprocess.run([sys.executable, GIFT, "--log", "-"], input="", capture_output=True, text=True)
        self.assertEqual((done.returncode, done.stdout), (2, ""))

    def test_a_line_that_was_cut_off_stops_it_and_is_named(self):
        self.refused([{"to": "a", "sent": day(1)}, '{"to":"a","sent":"2026-12-0'], [{"to": "b"}], says="the log, line 2 isn't JSON")

    def test_a_log_of_events_is_told_what_a_log_is(self):
        self.refused([{"to": "a", "id": 1, "sent": day(1)}, {"to": "a", "id": 1, "answered": day(2)}], [], says='line 2 has no "sent"')

    def test_an_ask_open_twice_is_refused_and_both_lines_are_named(self):
        self.refused([{"to": "a", "id": "A1", "sent": day(1)}, {"to": "b", "id": "A1", "sent": day(2)}], [], says='line 2: "A1" is open already, from the log, line 1')

    def test_an_ask_that_ended_may_be_sent_again(self):
        log = [{"to": "a", "id": "A1", "sent": day(1), "answered": day(2)}, {"to": "a", "id": "A1", "sent": day(3), "answered": day(4)}]
        self.assertEqual(self.ask(log, [{"to": "a", "id": "A1"}])[1], '{"to": "a", "id": "A1"}\n')

    def test_an_end_before_the_beginning_is_refused(self):
        for name in ("due", "answered", "withdrawn"):
            self.refused([{"to": "a", "sent": day(5), name: day(4)}], [], says="it's %s before it was sent" % name)

    def test_both_ends_at_once_is_refused(self):
        self.refused([{"to": "a", "sent": day(1), "answered": day(2), "withdrawn": day(2)}], [], says="Not both")

    def test_dates_and_numbers_do_not_mix(self):
        self.refused([{"to": "a", "sent": 5}], [], says="dates and whole numbers don't mix")
        self.refused([{"to": "a", "sent": 5}], [], now=None, says="--now N")

    def test_what_is_no_day_is_refused(self):
        for said in ("2026-02-30", "soon", True, 1.5, {"d": 1}):
            self.refused([{"to": "a", "sent": said}], [], says="is no day")
        self.refused([], [], now="soon", says="is no day")

    def test_what_is_no_name_is_refused(self):
        for said in (True, 1.5, ["a"]):
            self.refused([], [{"to": said}], says="the queue, line 1: %s is no name" % json.dumps(said))
        self.refused([{"sent": day(1)}], [], says="nobody was sent it")
        self.refused([{"to": "a", "sent": day(1)}], [], "--key", "lane", says='has no "lane"')

    def test_a_queue_line_that_is_no_object_is_refused(self):
        self.refused([], ['"a"'], says="the queue, line 1 isn't a JSON object")

    def test_a_file_that_is_not_there_is_refused(self):
        self.refused([], [], "--away", "nowhere", says="nowhere")

    def test_bad_usage_is_two(self):
        for options in (("--up-to", "0"), ("--within", "-1"), ("--within", "x"), ("--held", "--json"), ("--huh",)):
            self.assertEqual(self.ask([], [], *options)[:2], (2, ""), options)

    def test_help_and_selftest(self):
        said = subprocess.run([sys.executable, GIFT, "--help"], capture_output=True, text=True)
        self.assertEqual(said.returncode, 0)
        self.assertIn("counts answers and can't weigh them", said.stdout)
        self.assertEqual(subprocess.run([sys.executable, GIFT], capture_output=True).returncode, 2)
        self.assertEqual(subprocess.run([sys.executable, GIFT, "--selftest"], capture_output=True, text=True).stdout, "SELFTEST GREEN\n")


if __name__ == "__main__":
    unittest.main()
