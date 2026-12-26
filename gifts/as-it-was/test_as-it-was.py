#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""The battery for as-it-was. Every test makes its own small repository with unsaved work on top, and when it ends the work
is still there, to the byte, and nothing is left behind. Run: python3 test_as-it-was.py"""
import importlib.util
import os
import signal
import subprocess
import sys
import tempfile
import threading
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
GIFT = os.path.join(HERE, "as-it-was.py")
spec = importlib.util.spec_from_file_location("as_it_was", GIFT)
gift = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gift)
CLEAN = {name: value for name, value in os.environ.items() if not name.startswith("GIT_")}


def setUpModule():
    """A job put in the background by a shell is told to ignore Ctrl-C, and so is all it starts. These tests press it."""
    signal.signal(signal.SIGINT, signal.default_int_handler)


class ASmallRepository(unittest.TestCase):
    def setUp(self):
        room = tempfile.TemporaryDirectory()
        self.addCleanup(room.cleanup)
        self.room = os.path.realpath(room.name)
        self.repo, self.scratch = os.path.join(self.room, "repo"), os.path.join(self.room, "scratch")
        os.makedirs(self.repo)
        os.mkdir(self.scratch)
        self.git("init", "-q", "-b", "main")
        for number, words in enumerate(("one\n", "two\n", "three\n"), 1):
            self.put("a.txt", words)
            self.put("src/n.txt", "%d\n" % number)
            self.git("add", "-A")
            self.git("commit", "-q", "-m", "commit %d" % number)
        self.put("a.txt", "staged\n")
        self.git("add", "a.txt")
        self.put("a.txt", "and then unsaved\n")
        self.put("mine.txt", "never added\n")
        self.before = self.everything()

    def put(self, path, words, mode=None):
        whole = os.path.join(self.repo, path)
        os.makedirs(os.path.dirname(whole), exist_ok=True)
        with open(whole, "w", encoding="utf-8") as fh:
            fh.write(words)
        if mode:
            os.chmod(whole, mode)

    def git(self, *words):
        return subprocess.run(["git", "-C", self.repo, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", *words], check=True,
                              capture_output=True, text=True, env=CLEAN).stdout

    def everything(self):
        files = {}
        for top, folders, names in os.walk(self.repo):
            folders[:] = [name for name in folders if name != ".git"]
            for name in names:
                with open(os.path.join(top, name), "rb") as fh:
                    files[os.path.join(top, name)] = fh.read()
        return files, self.git("status", "--porcelain=v2", "--branch"), self.git("ls-files", "-s"), self.git("for-each-ref")

    def tearDown(self):
        self.assertEqual(self.everything(), self.before, "the folder you're in was touched")
        self.assertEqual(os.listdir(self.scratch), [], "something was left behind")
        self.assertEqual(self.git("worktree", "list").count("\n"), 1, "git still thinks there's a copy")

    def command(self, *words, **more):
        return dict({"args": [sys.executable, GIFT, *words], "cwd": self.repo, "env": dict(CLEAN, TMPDIR=self.scratch)}, **more)

    def fake_git(self, case):
        """A git of the test's own in front of the real one: CASE is a line of shell for some of its commands."""
        folder = os.path.join(self.room, "bin")
        os.mkdir(folder)
        real = subprocess.run(["sh", "-c", "command -v git"], capture_output=True, text=True).stdout.strip()
        with open(os.path.join(folder, "git"), "w", encoding="utf-8") as fh:
            fh.write("#!/bin/sh\ncase \"$*\" in %s;; esac\nexec '%s' \"$@\"\n" % (case.replace("REAL", real).replace("ROOM", self.room), real))
        os.chmod(os.path.join(folder, "git"), 0o755)
        return dict(CLEAN, TMPDIR=self.scratch, PATH=folder + os.pathsep + CLEAN["PATH"])

    def ask(self, *words, **more):
        done = subprocess.run(**self.command(*words, **more), capture_output=True, text=True, timeout=60)
        return done.returncode, done.stdout, done.stderr


class WhatTheCommandSees(ASmallRepository):
    def test_the_old_file_and_its_own_exit(self):
        self.assertEqual(self.ask("HEAD~2", "--", "sh", "-c", "cat a.txt; exit 3"), (3, "one\n", ""))

    def test_none_of_what_you_have_not_committed(self):
        self.assertEqual(self.ask("HEAD", "--", "sh", "-c", "cat a.txt; ls")[1], "three\na.txt\nsrc\n")

    def test_it_starts_where_you_are(self):
        self.assertEqual(self.ask("HEAD~1", "--", "cat", "n.txt", cwd=os.path.join(self.repo, "src"))[1], "2\n")

    def test_pwd_says_where_it_is(self):
        code, said, _err = self.ask("HEAD~1", "--", "printenv", "PWD", cwd=os.path.join(self.repo, "src"))
        self.assertTrue(code == 0 and said.startswith(self.scratch) and said.endswith("/repo/src\n"), said)

    def test_a_place_that_was_not_there_yet_is_refused_and_named(self):
        self.put("later/x", "x")
        self.before = self.everything()
        code, said, err = self.ask("HEAD~1", "--", "ls", cwd=os.path.join(self.repo, "later"))
        self.assertEqual((code, said, err), (125, "", "as-it-was: later wasn't there at HEAD~1. Start from the top of the repository\n"))

    def test_from_inside_a_hook_it_still_sees_the_past(self):
        told = dict(CLEAN, TMPDIR=self.scratch, GIT_DIR=os.path.join(self.repo, ".git"), GIT_INDEX_FILE=os.path.join(self.repo, ".git", "index"))
        code, said, _err = self.ask("HEAD~2", "--", "sh", "-c", "git log --format=%s; git ls-files -s | wc -l; echo ${GIT_DIR:-none}", env=told)
        self.assertEqual((code, said.split()), (0, ["commit", "1", "2", "none"]))

    def test_a_real_commit_hook_can_ask_and_the_commit_still_lands_whole(self):
        hook = "#!/bin/sh\n%s '%s' HEAD~1 -- cat a.txt > '%s'\n" % (sys.executable, GIFT, os.path.join(self.room, "said"))
        self.put(".git/hooks/pre-commit", hook, 0o755)
        subprocess.run(["git", "-C", self.repo, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "commit", "-qm", "commit 4"],
                       check=True, env=dict(CLEAN, TMPDIR=self.scratch), capture_output=True)
        with open(os.path.join(self.room, "said"), encoding="utf-8") as fh:
            self.assertEqual(fh.read(), "two\n")
        self.assertEqual(self.git("show", "HEAD:a.txt"), "staged\n")
        os.remove(os.path.join(self.repo, ".git/hooks/pre-commit"))
        self.before = self.everything()

    def test_no_hook_of_yours_runs(self):
        self.put(".git/hooks/post-checkout", "#!/bin/sh\necho ran > '%s'\n" % os.path.join(self.room, "ran"), 0o755)
        self.assertEqual(self.ask("HEAD~1", "--", "cat", "a.txt")[:2], (0, "two\n"))
        self.assertFalse(os.path.exists(os.path.join(self.room, "ran")))

    def test_all_of_it_even_when_you_have_only_part_checked_out(self):
        self.git("reset", "-q", "--hard")
        os.remove(os.path.join(self.repo, "mine.txt"))
        self.git("sparse-checkout", "set", "nothing")
        self.before = self.everything()
        self.assertEqual(self.ask("HEAD~1", "--", "cat", "src/n.txt")[:2], (0, "2\n"))

    def test_one_inside_another(self):
        self.assertEqual(self.ask("HEAD~1", "--", sys.executable, GIFT, "HEAD~1", "--", "cat", "a.txt")[:2], (0, "one\n"))

    def test_from_a_bare_repository(self):
        bare = os.path.join(self.room, "bare.git")
        subprocess.run(["git", "clone", "-q", "--bare", self.repo, bare], check=True, capture_output=True, env=CLEAN)
        self.assertEqual(self.ask("main~1", "--", "cat", "a.txt", cwd=bare)[:2], (0, "two\n"))
        listed = subprocess.run(["git", "-C", bare, "worktree", "list"], capture_output=True, text=True, env=CLEAN).stdout
        self.assertEqual(listed.count("\n"), 1)

    def test_git_tripping_on_somebody_elses_copy_is_waited_out(self):
        env = self.fake_git("*'worktree add'*) if [ ! -e 'ROOM/tried' ]; then touch 'ROOM/tried'; "
                            "echo \"fatal: Invalid path '/x/.git/worktrees/repo7': No such file or directory\" >&2; exit 128; fi")
        self.assertEqual(self.ask("HEAD~1", "--", "cat", "a.txt", env=env), (0, "two\n", ""))

    def test_any_other_trouble_is_said_at_once(self):
        env = self.fake_git("*'worktree add'*) echo x >> 'ROOM/tried'; echo 'fatal: disk is full' >&2; exit 128")
        self.assertEqual(self.ask("HEAD~1", "--", "cat", "a.txt", env=env), (125, "", "as-it-was: disk is full\n"))
        with open(os.path.join(self.room, "tried"), encoding="utf-8") as fh:
            self.assertEqual(fh.read(), "x\n")

    def test_the_command_may_wreck_the_copy(self):
        self.assertEqual(self.ask("HEAD~1", "--", "sh", "-c", "rm -rf .git a.txt src; echo wrecked")[:2], (0, "wrecked\n"))
        self.assertEqual(self.ask("HEAD~1", "--", "sh", "-c", "git worktree remove --force \"$PWD\"; echo gone")[:2], (0, "gone\n"))

    def test_copies_that_come_and_go_beside_gits_own(self):
        """git's own `worktree remove` trips when another copy goes at the same moment; this must never leave one behind."""
        other = ("d=$(mktemp -d); for n in 1 2 3 4 5 6 7 8 9 10; do git worktree add -q --detach $d/x HEAD; "
                 "git worktree remove --force $d/x || git worktree prune; done 2>/dev/null; rm -rf $d; git worktree prune")
        theirs = [subprocess.Popen(["sh", "-c", other], cwd=self.repo, env=dict(CLEAN, TMPDIR=self.room)) for _ in range(2)]
        ours = [subprocess.Popen(**self.command("HEAD~%d" % (at % 3), "--", "cat", "a.txt"), stdout=subprocess.PIPE, text=True) for at in range(9)]
        self.assertEqual([one.communicate(timeout=90)[0] for one in ours], ["three\n", "two\n", "one\n"] * 3)
        for one in theirs:
            one.wait(timeout=90)
        self.git("worktree", "prune")

    def test_four_at_once(self):
        running = [subprocess.Popen(**self.command("HEAD~%d" % (at % 3), "--", "cat", "a.txt"), stdout=subprocess.PIPE, text=True) for at in range(4)]
        self.assertEqual([one.communicate(timeout=60)[0] for one in running], ["three\n", "two\n", "one\n", "three\n"])


class SomethingOfYours(ASmallRepository):
    def test_it_is_a_link_and_survives_the_clearing_up(self):
        self.put("vendor/deep/lib", "mine\n")
        self.before = self.everything()
        self.assertEqual(self.ask("--with", "vendor", "HEAD~1", "--", "sh", "-c", "cat vendor/deep/lib a.txt; test -L vendor")[:2], (0, "mine\ntwo\n"))

    def test_two_of_them_and_the_other_spelling(self):
        self.assertEqual(self.ask("--with=mine.txt", "--with", "extra", "HEAD~1", "--", "true")[0], 125)
        self.put("src/.env", "K=1\n")
        self.before = self.everything()
        self.assertEqual(self.ask("--with=mine.txt", "--with", "src/.env", "HEAD~1", "--", "cat", "mine.txt", "src/.env")[1], "never added\nK=1\n")

    def test_what_cannot_be_linked_is_refused_and_named(self):
        with open(os.path.join(self.room, "outside"), "w", encoding="utf-8"):
            pass
        for path, why in (("nothing", "there's no such thing here"), ("a.txt", "has something there itself"), ("../outside", "isn't in this repository's folder")):
            code, said, err = self.ask("--with", path, "HEAD~1", "--", "echo", "ran")
            self.assertEqual((code, said), (125, ""))
            self.assertIn("--with %s: " % path, err)
            self.assertIn(why, err)


class WhenItCannot(ASmallRepository):
    def test_its_own_troubles_are_125_and_say_why(self):
        for words, why in ((("nowhere", "--", "true"), "git knows no commit called nowhere"), (("HEAD", "true"), "it goes like this"),
                           (("HEAD", "--"), "it goes like this"), (("--huh", "HEAD", "--", "true"), "it goes like this"),
                           (("--with",), "it goes like this"), (("HEAD:a.txt", "--", "true"), "git knows no commit called")):
            code, said, err = self.ask(*words)
            self.assertEqual((code, said), (125, ""), words)
            self.assertIn(why, err)

    def test_not_a_repository(self):
        code, said, err = self.ask("HEAD", "--", "true", cwd=self.scratch)
        self.assertEqual((code, said), (125, ""))
        self.assertIn("as-it-was: ", err)

    def test_a_shallow_copy_says_what_cures_it(self):
        short = os.path.join(self.room, "short")
        subprocess.run(["git", "clone", "-q", "--depth", "1", "file://" + self.repo, short], check=True, capture_output=True, env=CLEAN)
        code, _said, err = self.ask(self.git("rev-parse", "HEAD~2").strip(), "--", "true", cwd=short)
        self.assertEqual(code, 125)
        self.assertIn("git fetch --unshallow", err)

    def test_no_such_command_is_127_and_one_that_cannot_run_is_126(self):
        self.assertEqual(self.ask("HEAD", "--", "no-such-command")[::2], (127, "as-it-was: there's no command called no-such-command\n"))
        self.assertEqual(self.ask("HEAD", "--", "./a.txt")[0], 126)

    def test_nothing_of_its_own_on_stdout_or_stderr_when_all_is_well(self):
        self.assertEqual(self.ask("HEAD", "--", "true"), (0, "", ""))

    def test_help_and_selftest(self):
        self.assertIn("an old folder, not an old world", self.ask("--help")[1])
        self.assertEqual(self.ask()[0], 125)
        self.assertEqual(self.ask("--selftest")[:2], (0, "SELFTEST GREEN\n"))


class WhenItIsStopped(ASmallRepository):
    def start(self, *words, **more):
        """Start it and wait until the command itself has said it's ready."""
        running = subprocess.Popen(**self.command(*words, **more), stdout=subprocess.PIPE, text=True)
        self.assertEqual(running.stdout.readline(), "ready\n")
        return running

    def test_a_request_to_stop_is_passed_on_and_waited_for(self):
        for number in (signal.SIGTERM, signal.SIGHUP, signal.SIGINT):
            script = ("import signal, sys, time; signal.signal(%d, lambda *_: (print('told', flush=True), time.sleep(0.3), print('done', flush=True), sys.exit(0)));"
                      "print('ready', flush=True); time.sleep(60)" % number)
            running = self.start("HEAD~1", "--", sys.executable, "-c", script)
            running.send_signal(number)
            said = running.communicate(timeout=30)[0]
            self.assertEqual((running.returncode, said), (128 + number, "told\ndone\n"))
            self.assertEqual(os.listdir(self.scratch), [])

    def test_asked_twice_it_still_clears_up(self):
        running = self.start("HEAD~1", "--", "sh", "-c", "trap '' TERM; echo ready; sleep 1")
        running.send_signal(signal.SIGTERM)
        time.sleep(0.1)
        running.send_signal(signal.SIGTERM)
        running.communicate(timeout=30)
        self.assertEqual(running.returncode, 143)

    def test_stopped_while_the_copy_is_being_made(self):
        env = self.fake_git("*'worktree add'*) echo making >> 'ROOM/log'; 'REAL' \"$@\"; code=$?; sleep 1; exit $code")
        running = subprocess.Popen(**self.command("HEAD~1", "--", "no-such-command", env=env), stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)    # trying to start it would say so
        while not os.path.exists(os.path.join(self.room, "log")):
            time.sleep(0.02)
        running.send_signal(signal.SIGTERM)
        self.assertEqual((running.communicate(timeout=30), running.returncode), (("", ""), 143))

    def test_a_command_killed_by_a_signal_reads_as_a_shell_would_say_it(self):
        self.assertEqual(self.ask("HEAD", "--", "sh", "-c", "kill -KILL $$")[0], 137)

    def test_told_to_ignore_a_hangup_so_is_the_command(self):
        script = "import signal; print(signal.getsignal(signal.SIGHUP) is signal.SIG_IGN)"
        done = subprocess.run(["sh", "-c", "trap '' HUP; exec \"$@\"", "sh", sys.executable, GIFT, "HEAD", "--", sys.executable, "-c", script],
                              cwd=self.repo, env=dict(CLEAN, TMPDIR=self.scratch), capture_output=True, text=True)
        self.assertEqual((done.returncode, done.stdout), (0, "True\n"))


class FromPython(ASmallRepository):
    def test_run_from_a_thread_leaves_the_program_as_it_found_it(self):
        found, was, env = [], (os.getcwd(), signal.getsignal(signal.SIGTERM)), dict(os.environ)
        os.chdir(self.repo)
        os.environ["TMPDIR"], tempfile.tempdir = self.scratch, None
        try:
            worker = threading.Thread(target=lambda: found.append(gift.run("HEAD~1", ["sh", "-c", "exit $(wc -l < a.txt)"])))
            worker.start()
            worker.join()
            found.append(gift.run("HEAD~2", ["grep", "-q", "one", "a.txt"]))
            with self.assertRaises(gift.CannotRun):
                gift.run("nowhere", ["true"])
        finally:
            os.chdir(was[0])
            os.environ.clear()
            os.environ.update(env)
            tempfile.tempdir = None
        self.assertEqual((found, signal.getsignal(signal.SIGTERM)), ([1, 0], was[1]))


if __name__ == "__main__":
    unittest.main()
