#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""The as-of battery. Each test's name is the behaviour. After every test the working folder and git's own folder are the
same, and the temporary folder is empty."""
import os
import signal
import subprocess
import sys
import tempfile
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
GIFT = os.path.join(HERE, "as-of.py")
CLEAN = {name: value for name, value in os.environ.items() if not name.startswith("GIT_")}


def setUpModule():
    """A job put in the background by a shell is told to ignore Ctrl-C, and so is all it starts. These tests press it."""
    signal.signal(signal.SIGINT, signal.default_int_handler)


class Town(unittest.TestCase):
    """A repository of a few commits, with something unsaved on top."""

    def setUp(self):
        hold = tempfile.TemporaryDirectory()
        self.addCleanup(hold.cleanup)
        self.room = os.path.realpath(hold.name)
        self.repo, self.scratch = os.path.join(self.room, "town"), os.path.join(self.room, "scratch")
        os.makedirs(self.repo)
        os.mkdir(self.scratch)
        self.git("init", "-q", "-b", "main")

    def git(self, *words, at=None):
        return subprocess.run(["git", "-C", at or self.repo, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "protocol.file.allow=always",
                               *words], check=True, capture_output=True, text=True, env=CLEAN).stdout

    def put(self, name, words):
        whole = os.path.join(self.repo, name)
        os.makedirs(os.path.dirname(whole), exist_ok=True)
        with open(whole, "w", encoding="utf-8") as handle:
            handle.write(words)

    def keep(self, **files):
        for name, words in files.items():
            self.put(name.replace("__", "/").replace("_py", ".py"), words)
        self.git("add", "-A")
        self.git("commit", "-q", "-m", "a day")

    def picture(self):
        found = {}
        for top, _, names in os.walk(self.repo):
            for name in names:
                with open(os.path.join(top, name), "rb") as handle:
                    found[os.path.join(top, name)] = handle.read()
        return found

    def ask(self, *words, feed="", **how):
        before = self.picture()
        done = subprocess.run([sys.executable, GIFT, *words], cwd=how.pop("cwd", self.repo), input=feed, capture_output=True, text=True,
                              env=dict(CLEAN, TMPDIR=self.scratch), timeout=90)
        self.assertEqual(self.picture(), before, "the folder or git's own was touched")
        self.assertEqual(os.listdir(self.scratch), [], "something was left behind")
        return done


class WhatTheScriptSees(Town):
    def test_a_link_leads_to_the_old_file(self):
        self.put("real/a", "old\n")
        os.symlink("real", os.path.join(self.repo, "folder"))
        os.symlink("real/a", os.path.join(self.repo, "file"))
        self.keep(q_py="import os\nprint(os.readlink('file'), open('file').read(), open('folder/a').read())\n")
        self.keep(real__a="new\n")
        self.assertEqual(self.ask("HEAD~1", "--", "q.py").stdout, "real/a old\n old\n\n")

    def test_what_could_be_run_still_can_and_nothing_else(self):
        self.put("go", "#!/bin/sh\ncat word\n")
        self.put("word", "went\n")
        os.chmod(os.path.join(self.repo, "go"), 0o755)
        self.keep(q_py="import os, subprocess\nopen('go').read()\nprint(os.access('go', os.X_OK), os.stat('q.py').st_mode & 0o111)\n"
                       "print(subprocess.run(['./go'], capture_output=True, text=True).stdout)\n")
        self.assertEqual(self.ask("HEAD", "--", "q.py").stdout, "True 0\nwent\n\n")

    def test_a_submodule_is_an_empty_folder(self):
        other = os.path.join(self.room, "other")
        os.mkdir(other)
        self.git("init", "-q", at=other)
        self.git("commit", "-q", "--allow-empty", "-m", "x", at=other)
        self.keep(q_py="import os\nprint(os.path.isdir('sub') and os.listdir('sub'))\n")
        self.git("submodule", "add", "-q", other, "sub")
        self.keep(a="1")
        self.git("rm", "-q", "-f", "sub")
        self.keep(a="2")
        done = self.ask("-", "--", "q.py", feed="HEAD~2\nHEAD~1\nHEAD\n")
        self.assertEqual([line.split("\t")[1] for line in done.stdout.splitlines()], ["False", "[]", "False"], done.stderr)

    def test_a_database_is_the_old_database(self):
        import sqlite3
        for number in 1, 2:
            with sqlite3.connect(os.path.join(self.repo, "d.db")) as base:
                base.execute("create table if not exists t (n)")
                base.execute("insert into t values (?)", (number,))
            base.close()
            self.keep(q_py="import sqlite3\nb = sqlite3.connect('file:d.db?mode=ro', uri=True)\nprint(b.execute('select count(*) from t').fetchone())\n")
        self.assertEqual(self.ask("HEAD~1", "--", "q.py").stdout, "(1,)\n")

    def test_worker_processes_of_every_kind_read_whole_files(self):
        self.keep(fork="old\n", spawn="old\n", forkserver="old\n", q_py="import multiprocessing as m\ndef f(p):\n    return open(p).read()\nif __name__ == '__main__':\n"
                                  "    for kind in 'fork', 'spawn', 'forkserver':\n        with m.get_context(kind).Pool(2) as pool:\n"
                                  "            print(pool.map(f, [kind] * 3))\n")
        self.keep(fork="new\n", spawn="new\n", forkserver="new\n")
        self.assertEqual(self.ask("HEAD~1", "--", "q.py").stdout, "['old\\n', 'old\\n', 'old\\n']\n" * 3)

    def test_a_script_from_outside_the_folder_is_todays(self):
        self.keep(a="old\n")
        self.keep(a="new\n")
        outside = os.path.join(self.room, "q.py")
        with open(outside, "w", encoding="utf-8") as handle:
            handle.write("print(open('a').read())\n")
        self.assertEqual(self.ask("HEAD~1", "--", outside).stdout, "old\n\n")

    def test_it_is_told_which_commit_it_is(self):
        self.keep(q_py="import os\nprint(os.environ['AS_OF'], os.environ['PWD'] == os.getcwd())\n")
        self.assertEqual(self.ask("HEAD", "--", "q.py").stdout, self.git("rev-parse", "HEAD").strip() + " True\n")

    def test_what_it_runs_at_the_end_is_run(self):
        self.keep(q_py="import atexit, threading, time\natexit.register(print, 'last')\n"
                       "threading.Thread(target=lambda: (time.sleep(.2), print('thread'))).start()\nprint('first')\n")
        self.assertEqual(self.ask("HEAD", "--", "q.py").stdout, "first\nthread\nlast\n")

    def test_an_error_is_shown_as_the_scripts_own(self):
        self.keep(q_py="def f():\n    raise ValueError('mine')\nf()\n")
        said = self.ask("HEAD", "--", "q.py").stderr
        self.assertIn("ValueError: mine", said)
        self.assertNotIn("as-of.py", said)

    def test_a_repository_with_no_working_folder_answers_too(self):
        self.keep(q_py="print(open('a').read())\n", a="old\n")
        self.git("clone", "-q", "--bare", self.repo, os.path.join(self.room, "bare"))
        self.assertEqual(self.ask("HEAD", "--", "q.py", cwd=os.path.join(self.room, "bare")).stdout, "old\n\n")

    def test_it_works_from_a_second_worktree(self):
        self.keep(q_py="print(open('a').read())\n", a="old\n")
        self.keep(a="new\n")
        second = os.path.join(self.room, "second")
        self.git("worktree", "add", "-q", "--detach", second)
        self.assertEqual(self.ask("HEAD~1", "--", "q.py", cwd=second).stdout, "old\n\n")


    def test_a_size_is_true_before_anybody_opens_it_and_each_day_has_its_own(self):
        ask = "import os\nprint(os.path.getsize('a'), end=' ')\nprint(open('a').read().strip(), sorted(os.listdir('.'))[1:])\n"
        self.keep(a="1\n", q_py=ask, d__e="x")
        self.keep(a="22222\n")
        self.git("rm", "-q", "-r", "d")
        self.keep(a="333\n", b="new\n")
        self.put("a", "unsaved\n")
        done = self.ask("-", "--", "q.py", feed="HEAD~2\nHEAD~1\nHEAD\nHEAD~2\n")
        self.assertEqual([line.split("\t")[1] for line in done.stdout.splitlines()],
                         ["2 1 ['a', 'd', 'q.py']", "6 22222 ['a', 'd', 'q.py']", "4 333 ['a', 'b', 'q.py']", "2 1 ['a', 'd', 'q.py']"], done.stderr)

    def test_a_program_that_reads_history_does_not_wait_for_the_files(self):
        self.keep(a="x" * 50000, q_py="import os, subprocess\nsay = lambda *w: subprocess.run(['git', *w], capture_output=True, text=True).stdout\n"
                                      "print(say('-c', 'a.b=c', 'log', '--format=%s').strip(), os.stat('a').st_blocks)\n"
                                      "print(say('status', '--porcelain') or 'nothing changed', os.stat('a').st_blocks > 0)\n")
        self.keep(b="later")
        self.assertEqual(self.ask("HEAD~1", "--", "q.py").stdout, "a day 0\nnothing changed True\n")

    def test_now_brings_todays_version_of_a_folder_to_every_day(self):
        self.keep(a="1\n")
        self.keep(a="2\n", tool__q_py="print('kept')\n")
        self.put("tool/q.py", "import side\nprint(side.S, open('a').read().strip())\n")
        self.put("tool/side.py", "S = 'today'\n")
        done = self.ask("--now", "tool", "-", "--", "tool/q.py", feed="HEAD~1\nHEAD\n")
        self.assertEqual([line.split("\t")[1] for line in done.stdout.splitlines()], ["today 1", "today 2"], done.stderr)


class OnlyLooks(Town):
    def test_every_way_of_changing_the_past_is_refused_and_none_elsewhere(self):
        self.keep(a="old\n", q_py="import os, tempfile\nd = os.open('.', os.O_RDONLY)\nhere = {'dir_fd': d}\nboth = {'src_dir_fd': d, 'dst_dir_fd': d}\n"
                                  "def go(f, *a, **k):\n    try:\n        f(*a, **k)\n        print(f.__name__, 'did it')\n    except PermissionError:\n"
                                  "        print('refused', end=' ')\n"
                                  "for how in 'w', 'a', 'r+':\n    go(open, 'a', how)\n"
                                  "with tempfile.TemporaryDirectory() as t:\n    open(t + '/a', 'w').close()\n    go(os.rename, t + '/a', 'b')\n    os.chdir(t)\n"
                                  "    for f, a, k in ((os.remove, ['a'], here), (os.mkdir, ['m'], here), (os.rename, ['a', 'b'], both), (os.chmod, ['a', 0], here),\n"
                                  "                    (os.symlink, ['a', 'l'], here), (os.link, ['a', 'l'], both)):\n        go(f, *a, **k)\n"
                                  "    os.chdir('/')\nprint(os.path.exists(t))\n")
        done = self.ask("HEAD", "--", "q.py")
        self.assertEqual(done.stdout, "refused " * 10 + "False\n", done.stderr)

    def test_a_link_out_of_the_past_and_a_folder_by_number_do_not_get_round_it(self):
        self.keep(a="old\n", q_py="import os, sys\nos.symlink(os.path.abspath('a'), sys.argv[1] + '/l')\nd = os.open('.', os.O_RDONLY)\n"
                                  "os.chdir('/')\nfor go in (lambda: open(sys.argv[1] + '/l', 'w'), lambda: os.open('a', os.O_WRONLY, dir_fd=d)):\n"
                                  "    try:\n        go()\n        print('wrote')\n    except PermissionError:\n        print('refused')\n"
                                  "print(os.read(os.open('a', os.O_RDONLY, dir_fd=d), 9))\nos.remove(sys.argv[1] + '/l')\n")
        self.assertEqual(self.ask("HEAD", "--", "q.py", self.room).stdout, "refused\nrefused\nb'old\\n'\n")

    def test_what_a_program_did_to_one_day_is_gone_the_next(self):
        self.keep(a="1\n", b="b\n", q_py="import os\nprint(sorted(os.listdir('.'))[1:], open('a').read().strip())\nimport sys; sys.stdout.flush()\n"
                                        "os.system('rm b; echo ruined > a; mkdir -p x/y')\n")
        self.keep(c="c\n")
        done = self.ask("-", "--", "q.py", feed="HEAD~1\nHEAD\n")
        self.assertEqual([line.split("\t")[1] for line in done.stdout.splitlines()], ["['a', 'b', 'q.py'] 1", "['a', 'b', 'c', 'q.py'] 1"])


class HowItEnds(Town):
    def slow(self):
        self.keep(q_py="import time, sys\ntry:\n    print('up', flush=True)\n    time.sleep(30)\nexcept KeyboardInterrupt:\n    print('heard', flush=True)\n    time.sleep(.6)\n    print('tidied', flush=True)\n")
        child = subprocess.Popen([sys.executable, GIFT, "HEAD", "--", "q.py"], cwd=self.repo, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                                 text=True, env=dict(CLEAN, TMPDIR=self.scratch), start_new_session=True)
        self.assertEqual(child.stdout.readline(), "up\n")
        return child

    def test_asked_to_stop_it_stops_the_script_and_leaves_nothing(self):
        for number in signal.SIGTERM, signal.SIGHUP:
            with self.subTest(number=number):
                child = self.slow()
                began = time.monotonic()
                child.send_signal(number)
                child.communicate(timeout=20)
                self.assertEqual((child.returncode, os.listdir(self.scratch)), (128 + number, []))
                self.assertLess(time.monotonic() - began, 10)
                self.put("again", str(number))

    def test_control_c_reaches_the_script_first(self):
        child = self.slow()
        os.killpg(child.pid, signal.SIGINT)
        said, _ = child.communicate(timeout=20)
        self.assertEqual((said, child.returncode, os.listdir(self.scratch)), ("heard\ntidied\n", 130, []))

    def test_control_c_just_as_the_script_ends_is_still_control_c(self):
        self.keep(q_py="print('done')\n")
        late = ("import os, runpy, sys\nreal = os.waitpid\n"
                "def waitpid(*a):\n    got = real(*a)\n    if sys._getframe(1).f_code.co_name == 'ask':\n        os.waitpid = real\n        raise KeyboardInterrupt\n    return got\n"
                "os.waitpid = waitpid\nsys.argv = sys.argv[1:]\nrunpy.run_path(sys.argv[0], run_name='__main__')\n")
        done = subprocess.run([sys.executable, "-c", late, GIFT, "HEAD", "--", "q.py"], cwd=self.repo, capture_output=True, text=True, env=dict(CLEAN, TMPDIR=self.scratch))
        self.assertEqual((done.stdout, done.stderr, done.returncode, os.listdir(self.scratch)), ("done\n", "", 130, []))

    def test_a_script_killed_by_a_signal_is_128_and_its_number(self):
        self.keep(q_py="import os\nos.kill(os.getpid(), 9)\n")
        self.assertEqual(self.ask("HEAD", "--", "q.py").returncode, 137)

    def test_a_reader_that_has_heard_enough_ends_it_quietly(self):
        self.keep(q_py="for i in range(200000):\n    print(i)\n")
        done = subprocess.run("git rev-list HEAD | '%s' '%s' - -- q.py | head -1" % (sys.executable, GIFT), shell=True, cwd=self.repo,
                              capture_output=True, text=True, env=dict(CLEAN, TMPDIR=self.scratch), timeout=60)
        self.assertEqual((done.stdout.split("\t")[1], done.stderr, os.listdir(self.scratch)), ("0\n", "", []))

    def test_on_a_list_the_commit_that_ended_badly_is_named(self):
        self.keep(q_py="import sys\nsys.exit(4)\n")
        done = self.ask("-", "--", "q.py", feed="HEAD\n")
        self.assertEqual((done.returncode, done.stderr), (1, "as-of: %s ended with 4\n" % self.git("rev-parse", "HEAD")[:12]))

    def test_eight_at_once_all_answer_right(self):
        for number in range(4):
            self.keep(a="%d\n" % number, q_py="print(open('a').read().strip())\n")
        before = self.picture()
        many = [subprocess.Popen([sys.executable, GIFT, "HEAD~%d" % (n % 4), "--", "q.py"], cwd=self.repo, stdout=subprocess.PIPE, text=True,
                                 env=dict(CLEAN, TMPDIR=self.scratch)) for n in range(8)]
        self.assertEqual([one.communicate(timeout=60)[0] for one in many], ["%d\n" % (3 - n % 4) for n in range(8)])
        self.assertEqual((self.picture(), os.listdir(self.scratch)), (before, []))


class WhenItCannot(Town):
    def test_a_wrong_name_on_a_list_stops_it_before_anything_is_asked(self):
        self.keep(q_py="print('asked')\n")
        done = self.ask("-", "--", "q.py", feed="HEAD\nnowhere\n")
        self.assertEqual((done.returncode, done.stdout, done.stderr), (125, "", "as-of: git knows no commit called nowhere\n"))

    def test_it_will_not_guess_when_the_place_you_are_in_was_not_there(self):
        self.keep(q_py="")
        self.keep(late__x="")
        done = self.ask("HEAD~1", "--", "../q.py", cwd=os.path.join(self.repo, "late"))
        self.assertEqual(done.returncode, 125)
        self.assertIn("late wasn't there", done.stderr)

    def test_it_says_what_to_do_about_a_script_that_was_not_there(self):
        self.keep(a="1")
        self.put("new.py", "print(1)\n")
        done = self.ask("HEAD", "--", "new.py")
        self.assertEqual(done.returncode, 125)
        self.assertIn("--now new.py", done.stderr)

    def test_now_is_refused_where_the_past_has_something_else_and_outside_the_folder(self):
        self.keep(x="a file\n", q_py="")
        os.remove(os.path.join(self.repo, "x"))
        self.put("x/in.py", "")
        self.assertIn("something else had that place", self.ask("--now", "x", "HEAD", "--", "q.py").stderr)
        self.assertIn("isn't in this repository's folder", self.ask("--now", self.scratch, "HEAD", "--", "q.py").stderr)

    def test_outside_a_repository_it_says_so_in_gits_words(self):
        done = self.ask("HEAD", "--", "q.py", cwd=self.room)
        self.assertEqual(done.returncode, 125)
        self.assertIn("not a git repository", done.stderr)

    def test_help_says_the_edge_and_selftest_is_green(self):
        said = self.ask("--help").stdout
        self.assertIn("nothing but zeros", said)
        self.assertEqual(self.ask("--selftest").stdout, "SELFTEST GREEN\n")


if __name__ == "__main__":
    unittest.main()
