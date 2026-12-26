#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""as-of: put a question to every version of your folder, without going back to any of them.

    python3 as-of.py [--now PATH]... REV -- SCRIPT.py [ARG ...]

You have a small script that reads your project and prints a number. Today it says 212. Is that better or worse than last
spring? as-of runs the script as if your folder were at an older commit, or at every commit there ever was, and your folder
isn't touched. It's quick because it doesn't write the old folder out: it puts every file's name and size in place, and gets
a file's words from git at the moment the script opens it.

    # what did it say at the last release?
    python3 as-of.py v1.8.0 -- count_todos.py

    # and at every commit since?  (REV as - reads commits from stdin, one a line)
    git rev-list --reverse v1.8.0..HEAD | python3 as-of.py - -- count_todos.py

    # a script you only wrote today, asked about the past
    python3 as-of.py --now count_todos.py v1.8.0 -- count_todos.py

WHAT THE SCRIPT GETS: every file git had at REV and nothing else, starting in the same place in it as you're in now. The
script is itself as it was, and so is whatever it imports from the folder. git works in there, on no branch, starting at REV.
AS_OF holds the commit's full id.

    --now PATH    today's version of a file or a folder, saved to git or not, laid over the old one

IT ONLY LOOKS: changing anything inside the folder is refused, as a PermissionError. When the script starts another program,
every file is filled in first, because as-of can't see what another program opens. (git commands that read history don't
wait for that.)

WHAT COMES BACK: for one commit, the script's own output and exit. For a list, each line the script prints, with the first
twelve characters of the commit and a tab in front; the exit is 0 if every one ended with 0, or 1, and stderr names the ones
that didn't. 125 means as-of couldn't (no such commit, not a repository, no such script then) and stderr says why. 128 and a
signal's number means it was stopped by one.

PRINTED EDGE
    as-of sees a script open a file only when Python does the opening. A compiled package that opens files by itself finds a
    file of the right size with nothing but zeros in it.

It reads git, and writes to a folder of its own in the temporary folder, which goes when it ends. It opens no connection of
its own (git fetches what a partial clone lacks, as it always does). Only the Python standard library, and git, on Linux or a
Mac. For anything that isn't a Python script, or has to write, use its cousin as-it-was.

    python3 as-of.py --selftest    run the built-in checks and exit
"""
import atexit
import os
import re
import runpy
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
import traceback

COULD_NOT = 125
HISTORY = {"log", "show", "rev-parse", "rev-list", "cat-file", "ls-tree", "merge-base", "for-each-ref", "show-ref", "symbolic-ref",
           "diff-tree", "shortlog", "name-rev", "config", "version", "--version", "var"}     # these never read the folder's files
STARTS = {"subprocess.Popen", "os.system", "os.exec", "os.posix_spawn", "os.spawn", "pty.spawn"}
CHANGES = {"os.remove": [(0, 1)], "os.rename": [(0, 2), (1, 3)], "os.rmdir": [(0, 1)], "os.mkdir": [(0, 2)], "os.truncate": [(0, 9)],
           "os.chmod": [(0, 2)], "os.chown": [(0, 3)], "os.utime": [(0, 3)], "os.link": [(0, 2), (1, 3)], "os.symlink": [(1, 2)],
           "os.setxattr": [(0, 9)], "os.removexattr": [(0, 9)]}       # which of its words are paths, and which say what folder they start from
WRITING = os.O_WRONLY | os.O_RDWR | os.O_CREAT | os.O_TRUNC | os.O_APPEND
LINK, MODULE = "120000", "160000"


class CannotRun(Exception):
    """There is no old folder to ask, and this says why."""


class Stopped(BaseException):
    """Somebody asked as-of to stop."""


def git(*words, env=None, feed=None):
    """One git command's stdout, as bytes, or a refusal in git's own words."""
    try:
        done = subprocess.run(["git", *words], capture_output=True, input=feed if feed is not None else b"", env=env)
    except OSError as error:
        raise CannotRun("could not start git: %s" % error) from None
    if done.returncode:
        said = done.stderr.decode(errors="replace").strip().splitlines()
        raise CannotRun(re.sub(r"^(fatal|error): ", "", said[-1])[:300] if said else "git said no")
    return done.stdout


def line_of(*words):
    """The one line git answers with."""
    return os.fsdecode(git(*words))[:-1]


def commit(rev):
    """The full id of the commit REV names, or a refusal that says what to do about it."""
    if not rev or rev.startswith("-"):
        raise CannotRun("%r is no commit" % rev)
    try:
        return line_of("rev-parse", "--verify", "--quiet", "--end-of-options", rev + "^{commit}")
    except CannotRun:
        if line_of("rev-parse", "--is-shallow-repository") == "true":
            raise CannotRun("this copy of the repository is shallow and doesn't hold %s. Fetch the history first (git fetch "
                            "--unshallow; on a build server, a checkout depth of 0)" % rev) from None
        raise CannotRun("git knows no commit called %s" % rev) from None


class Folder:
    """The old folder: real names and real sizes in the temporary folder, and git's words put in as they're asked for."""

    def __init__(self, now):
        self.home = line_of("rev-parse", "--path-format=absolute", "--git-common-dir")
        bare = line_of("rev-parse", "--is-bare-repository") == "true"
        self.top = None if bare else line_of("rev-parse", "--show-toplevel")
        self.below = "" if bare else line_of("rev-parse", "--show-prefix")
        told = line_of("rev-parse", "--local-env-vars").split()
        self.env = {name: value for name, value in os.environ.items() if name not in told}
        self.over = dict(pair for path in now for pair in self.todays(path))
        self.room = os.path.realpath(tempfile.mkdtemp(prefix="as-of-"))
        self.at, self.files, self.filled = None, {}, set()
        try:
            self.begin(os.path.basename(self.top or self.home))
        except BaseException:
            self.remove()
            raise

    def begin(self, name):
        """An empty folder with your folder's name, and a git of its own that borrows yours and is never told to it."""
        self.place = os.path.join(self.room, "folder", name or "repository")
        self.journal, self.spent, own = (os.path.join(self.room, word) for word in ("filled", "spent", "git"))
        os.makedirs(self.place)
        os.mkdir(own)
        for path, words in ((os.path.join(own, "commondir"), self.home), (os.path.join(own, "gitdir"), os.path.join(self.place, ".git")),
                            (os.path.join(self.place, ".git"), "gitdir: " + own), (self.journal, "")):
            with open(path, "w", encoding="utf-8", errors="surrogateescape") as fh:
                fh.write(words + "\n" if words else "")

    def todays(self, path):
        """(its place in the folder, where it is now) for every file --now names."""
        whole = os.path.join(os.path.realpath(os.path.dirname(os.path.abspath(path))), os.path.basename(os.path.abspath(path)))
        top = os.path.realpath(self.top) if self.top else None
        if top is None or not whole.startswith(os.path.join(top, "")):
            raise CannotRun("--now %s: it isn't in this repository's folder" % path)
        if not os.path.exists(whole):
            raise CannotRun("--now %s: there's no such thing here" % path)
        found = [whole] if os.path.isfile(whole) else [os.path.join(here, name) for here, _, names in os.walk(whole) for name in names]
        return [(os.path.relpath(one, top), one) for one in found if "__pycache__" not in one.split(os.sep)]

    def move_to(self, old):
        """Make the names, the sizes and the links those of the commit OLD."""
        with open(self.journal, encoding="utf-8", errors="surrogateescape", newline="") as fh:
            self.filled.update(name for name in fh.read().split("\0") if name)
        if self.at and os.path.exists(self.spent):          # another program ran in there: what it did to the folder isn't known
            os.remove(self.spent)
            for thing in os.listdir(self.place):
                whole = os.path.join(self.place, thing)
                if thing != ".git":
                    shutil.rmtree(whole) if os.path.isdir(whole) and not os.path.islink(whole) else os.remove(whole)
            self.at, self.files, self.filled = None, {}, set()
        gone, come = self.between(old) if self.at else ([], self.all_of(old))
        for name in gone:
            self.take_away(name)
        links = [name for name, (mode, _, _) in come.items() if mode == LINK]
        words = dict(zip(links, read_all([come[name][1] for name in links], self.env)))
        made = set()
        for name, (mode, _, size) in come.items():
            self.lay(name, mode, size, words.get(name), made)
        self.files.update(come)
        for name, whole in self.over.items():
            if self.at is None:
                self.lay_todays(name, whole)
        with open(self.journal, "w", encoding="utf-8", errors="surrogateescape", newline="") as fh:
            fh.write("".join(name + "\0" for name in sorted(self.filled)))
        with open(os.path.join(self.room, "git", "HEAD"), "w", encoding="ascii") as fh:
            fh.write(old + "\n")
        if os.path.exists(os.path.join(self.room, "git", "index")):
            os.remove(os.path.join(self.room, "git", "index"))
        self.at = old

    def all_of(self, old):
        """{name: (mode, id, size)} for every file at OLD."""
        found = {}
        for row in git("ls-tree", "-r", "-z", "-l", "--full-tree", old).split(b"\0"):
            if row:
                about, _, name = row.partition(b"\t")
                mode, _, blob, size = about.split()
                found[os.fsdecode(name)] = (mode.decode(), blob.decode(), int(size) if size != b"-" else 0)
        return {name: about for name, about in found.items() if name not in self.over}

    def between(self, old):
        """(the names to take away, the files to lay) that turn the folder from where it is into OLD."""
        words = git("diff-tree", "-r", "-z", "--raw", "--no-renames", "--no-abbrev", self.at, old).split(b"\0")
        rows = [(about.split(), os.fsdecode(name)) for about, name in zip(words[::2], words[1::2])]
        rows = [(about, name) for about, name in rows if name not in self.over]
        come = {name: (about[1].decode(), about[3].decode()) for about, name in rows if about[4] != b"D"}
        ids = sorted({blob for mode, blob in come.values() if mode != MODULE})
        sizes = dict(zip(ids, (int(line) for line in git("cat-file", "--batch-check=%(objectsize)",
                                                         feed="".join(blob + "\n" for blob in ids).encode()).split())))
        return [name for about, name in rows if about[4] != b"A"], {name: (mode, blob, sizes.get(blob, 0)) for name, (mode, blob) in come.items()}

    def take_away(self, name):
        """Remove one name, and the folders it leaves empty."""
        whole = os.path.join(self.place, name)
        os.rmdir(whole) if self.files.pop(name)[0] == MODULE else os.remove(whole)
        self.filled.discard(name)
        while (whole := os.path.dirname(whole)) != self.place:
            try:
                os.rmdir(whole)
            except OSError:
                break

    def lay(self, name, mode, size, words, made):
        """Put one name in place: a file of the right size with nothing in it yet, or a link, or a submodule's empty folder."""
        whole = os.path.join(self.place, name)
        above = whole if mode == MODULE else os.path.dirname(whole)
        if above not in made:
            os.makedirs(above, exist_ok=True)
            made.add(above)
        if mode == LINK:
            os.symlink(os.fsdecode(words), whole)
        elif mode != MODULE:
            number = os.open(whole, os.O_CREAT | os.O_WRONLY | os.O_EXCL, 0o777 if mode == "100755" else 0o666)
            if size:
                os.ftruncate(number, size)
            os.close(number)

    def lay_todays(self, name, whole):
        """Today's version of one file."""
        there = os.path.join(self.place, name)
        try:
            os.makedirs(os.path.dirname(there), exist_ok=True)
            shutil.copyfile(whole, there)
            shutil.copymode(whole, there)
        except OSError:
            raise CannotRun("--now %s: something else had that place then" % name) from None

    def remove(self):
        """Take it all away. What can't be removed is named."""
        shutil.rmtree(self.room, ignore_errors=True)
        if os.path.lexists(self.room):
            print("as-of: couldn't remove all of %s" % self.room, file=sys.stderr)


def read_all(blobs, env):
    """The words of each of BLOBS, in order."""
    out, at, found = git("cat-file", "--batch", env=env, feed="".join(blob + "\n" for blob in blobs).encode()) if blobs else b"", 0, []
    for _ in blobs:
        end = out.index(b"\n", at)
        size = int(out[at:end].split()[2])
        found.append(out[end + 1:end + 1 + size])
        at = end + size + 2
    return found


class Looking:
    """Inside the script's own process: hears of every file Python is about to open, and puts git's words in it first."""

    def __init__(self, folder):
        self.folder, self.inside = folder, os.path.join(folder.place, "")
        self.mine, self.lock = threading.local(), threading.RLock()
        self.waiting = {name for name, (mode, _, size) in folder.files.items() if mode not in (LINK, MODULE) and size} - folder.filled
        self.reader, self.reader_of, self.whole = None, None, False

    def begin(self):
        """From here on, nothing in the folder is opened unfilled or changed at all."""
        plain_open = os.open

        def open_through(path, flags, mode=0o777, *, dir_fd=None):
            if dir_fd is not None and not os.path.isabs(path):
                self.heard("open", (os.path.join(folder_of(dir_fd), os.fsdecode(path)), None, flags))
            return plain_open(path, flags, mode, dir_fd=dir_fd)
        os.open = open_through
        os.register_at_fork(after_in_child=self.after_fork)
        sys.addaudithook(self.heard)

    def after_fork(self):
        self.mine, self.lock, self.reader = threading.local(), threading.RLock(), None

    def heard(self, event, about):
        """The audit hook. What as-of does itself, and what happens elsewhere, passes at once."""
        if event == "open":
            if isinstance(about[0], int) or getattr(self.mine, "busy", False):
                return
            name = self.name_of(about[0])
            if name is not None:
                if about[2] & WRITING:
                    raise PermissionError("as-of only looks: %s is the past, and can't be written" % name)
                self.quietly(self.fill, name)
        elif event in STARTS or event == "import" and about[0] in ("multiprocessing.popen_forkserver", "multiprocessing.popen_spawn_posix"):
            if not getattr(self.mine, "busy", False):
                self.quietly(self.before_a_program, about if event == "subprocess.Popen" else None)
        elif event == "sqlite3.connect" and not getattr(self.mine, "busy", False):
            name = self.name_of(re.sub(r"^file:|\?.*$", "", os.fsdecode(about[0])))
            if name is not None:
                self.quietly(self.fill, name)
        elif event in CHANGES and not getattr(self.mine, "busy", False):
            for at, start in CHANGES[event]:
                path = about[at]
                if isinstance(path, int):
                    continue
                path = os.fsdecode(path)
                if start < len(about) and isinstance(about[start], int) and about[start] >= 0:
                    path = os.path.join(folder_of(about[start]), path)
                if self.name_of(path, follow=False) is not None:
                    raise PermissionError("as-of only looks: %s is the past, and can't be changed" % path)

    def quietly(self, act, *words):
        """Do something of our own without hearing ourselves do it."""
        self.mine.busy = True
        try:
            with self.lock:
                act(*words)
        finally:
            self.mine.busy = False

    def name_of(self, path, follow=True):
        """The path's name in the old folder, or None when it's somewhere else."""
        try:
            path = os.fsdecode(path)
            whole = os.path.realpath(path) if follow else os.path.join(os.path.realpath(os.path.dirname(path) or "."), os.path.basename(path))
        except (TypeError, ValueError, OSError):
            return None
        return whole[len(self.inside):] if whole.startswith(self.inside) else None

    def fill(self, name):
        """git's words into one file, in one move, so nobody ever reads half of them."""
        if name not in self.waiting:
            return
        if self.reader is None or self.reader_of != os.getpid():
            self.reader, self.reader_of = subprocess.Popen(["git", "--git-dir=" + self.folder.home, "cat-file", "--batch"], env=self.folder.env,
                                                           stdin=subprocess.PIPE, stdout=subprocess.PIPE, cwd="/", start_new_session=True), os.getpid()
        self.reader.stdin.write(self.folder.files[name][1].encode() + b"\n")
        self.reader.stdin.flush()
        size = int(self.reader.stdout.readline().split()[2])
        self.put(name, self.reader.stdout.read(size + 1)[:-1])

    def put(self, name, words):
        whole, new = os.path.join(self.folder.place, name), os.path.join(self.folder.room, "new-%d" % os.getpid())
        with open(new, "wb") as fh:
            fh.write(words)
        shutil.copymode(whole, new)
        os.replace(new, whole)
        self.waiting.discard(name)
        with open(self.folder.journal, "ab") as fh:
            fh.write(os.fsencode(name) + b"\0")

    def before_a_program(self, about):
        """Another program is about to start. One that only reads history needs git's list of files; any other needs them whole."""
        if not os.path.exists(os.path.join(self.folder.room, "git", "index")):
            git("--git-dir=" + os.path.join(self.folder.room, "git"), "read-tree", self.folder.at, env=self.folder.env)
        if about and reads_history(about[1]) or self.whole:
            return
        names = sorted(self.waiting)
        for start in range(0, len(names), 2000):                                       # not every file in memory at once
            some = names[start:start + 2000]
            for name, words in zip(some, read_all([self.folder.files[name][1] for name in some], dict(self.folder.env, GIT_DIR=self.folder.home))):
                self.put(name, words)
        self.whole = True
        with open(self.folder.spent, "w", encoding="ascii"):
            pass

    def interrupted(self, number, frame):
        """Ctrl-C, as Python has it, and a word to the process that waits for this one."""
        self.quietly(lambda: open(os.path.join(self.folder.room, "heard"), "w", encoding="ascii").close())
        signal.default_int_handler(number, frame)

    def end(self):
        if self.reader and self.reader_of == os.getpid():
            self.mine.busy = True
            self.reader.stdin.close()
            self.reader.wait()


def folder_of(number):
    """The folder an open number stands for."""
    if os.path.isdir("/proc/self/fd"):
        return os.readlink("/proc/self/fd/%d" % number)
    import fcntl
    return os.fsdecode(fcntl.fcntl(number, fcntl.F_GETPATH, bytes(1024)).split(b"\0")[0])


def reads_history(command):
    """Is this a git command that never opens the folder's own files?"""
    if isinstance(command, (str, bytes, os.PathLike)):
        return False
    words = [os.fsdecode(word) for word in command]
    if os.path.basename(words[0]) != "git":
        return False
    rest = iter(words[1:])
    for word in rest:
        if word in ("-C", "-c"):
            next(rest, None)
        elif word in HISTORY or not word.startswith("-"):
            return word in HISTORY
    return False


def be_the_script(folder, start, command):
    """In a process of its own: become `python3 SCRIPT ARGS` in the old folder. Never comes back."""
    code = 1
    try:
        looking = Looking(folder)
        os.environ.clear()
        os.environ.update(folder.env, AS_OF=folder.at, PWD=start)
        os.chdir(start)
        sys.dont_write_bytecode = True
        sys.argv, sys.path[0] = list(command), os.path.dirname(os.path.realpath(command[0]))
        signal.signal(signal.SIGINT, looking.interrupted)
        looking.begin()
        try:
            runpy.run_path(command[0], run_name="__main__")
            code = 0
        except SystemExit as leaving:
            code = leaving.code if isinstance(leaving.code, int) else 0 if leaving.code is None else 1
            if code and not isinstance(leaving.code, int):
                print(leaving.code, file=sys.stderr)
        except KeyboardInterrupt:
            code = 130
        except BaseException:
            kind, error, trace = sys.exc_info()
            while trace and trace.tb_frame.f_code.co_filename in (__file__, runpy.__file__, "<frozen runpy>"):
                trace = trace.tb_next
            traceback.print_exception(kind, error, trace)
        threading._shutdown()
        atexit._run_exitfuncs()
        looking.end()
    finally:
        for stream in (sys.stdout, sys.stderr):
            try:
                stream.flush()
            except (OSError, ValueError):
                code = code or 120
        os._exit(code & 255)


def ask(folder, command, label=None):
    """Put the question at the commit the folder is at -> the script's exit. With a LABEL, each line it prints gets one."""
    start = os.path.normpath(os.path.join(folder.place, folder.below))
    if not os.path.isdir(start):
        raise CannotRun("%s wasn't there at %s. Start from the top of the repository" % (folder.below.rstrip("/"), folder.at[:12]))
    if not os.path.isfile(os.path.join(start, command[0])):
        raise CannotRun("there was no %s at %s. If it's a newer script, ask with --now %s" % (command[0], folder.at[:12], command[0]))
    sys.stdout.flush()
    ends = os.pipe() if label else None
    child = os.fork()
    if not child:
        for number in (signal.SIGTERM, signal.SIGHUP):
            signal.signal(number, signal.SIG_DFL)
        if ends:
            os.close(ends[0])
            os.dup2(ends[1], 1)
            os.close(ends[1])
            os.dup2(os.open(os.devnull, os.O_RDONLY), 0)
        be_the_script(folder, start, command)
    try:
        if ends:
            os.close(ends[1])
            with open(ends[0], "rb") as said:
                for line in said:
                    sys.stdout.buffer.write(label.encode() + b"\t" + line.rstrip(b"\n") + b"\n")
            sys.stdout.flush()
        code = os.waitstatus_to_exitcode(os.waitpid(child, 0)[1])
        return code if code >= 0 else 128 - code
    except (Stopped, KeyboardInterrupt, OSError) as asked:
        try:
            if not (isinstance(asked, KeyboardInterrupt) and heard_already(folder)):
                os.kill(child, asked.args[0] if isinstance(asked, Stopped) else signal.SIGINT)
            os.waitpid(child, 0)
        except (ProcessLookupError, ChildProcessError):                 # the script had ended, and been waited for, as the word came
            pass
        raise


def heard_already(folder):
    """Ctrl-C goes to everything in front of the terminal, the script included, so it isn't passed on twice."""
    for _ in range(20):
        if os.path.exists(os.path.join(folder.room, "heard")):
            return True
        time.sleep(0.01)
    return False


def stop(number, _frame):
    raise Stopped(number)


def run(revs, command, now=(), listed=False):
    """Ask at each of REVS -> the exit. Every commit is looked up before the first is asked."""
    olds = [commit(rev) for rev in revs]
    if not olds:
        return 0
    before = {number: signal.signal(number, stop) for number in (signal.SIGTERM, signal.SIGHUP) if signal.getsignal(number) is not signal.SIG_IGN}
    folder, bad = None, 0
    try:
        folder = Folder(now)
        for old in olds:
            folder.move_to(old)
            code = ask(folder, command, old[:12] if listed else None)
            if not listed:
                return code
            if code:
                bad = 1
                print("as-of: %s ended with %d" % (old[:12], code), file=sys.stderr)
        return bad
    except (Stopped, KeyboardInterrupt) as asked:
        return 128 + (asked.args[0] if asked.args else signal.SIGINT)
    except BrokenPipeError:                                             # whoever was reading has heard enough (| head)
        os.dup2(os.open(os.devnull, os.O_WRONLY), 1)
        return 128 + signal.SIGPIPE
    finally:
        for number in before:
            signal.signal(number, signal.SIG_IGN)                       # a second one never interrupts the clearing up
        if folder:
            folder.remove()
        for number, was in before.items():
            signal.signal(number, was)


def main(argv):
    if argv == ["--selftest"]:
        return selftest()
    if not argv or argv[0] in ("--help", "-h"):
        print(__doc__.strip())
        return 0 if argv else COULD_NOT
    now, rest = [], list(argv)
    while len(rest) > 1 and rest[0] == "--now":
        now.append(rest[1])
        del rest[:2]
    if len(rest) < 3 or rest[1] != "--" or rest[0].startswith("-") and rest[0] != "-":
        print("as-of: it goes like this: as-of.py [--now PATH]... REV -- SCRIPT.py [ARG ...]", file=sys.stderr)
        return COULD_NOT
    if not hasattr(os, "fork"):
        print("as-of: it needs Linux or a Mac", file=sys.stderr)
        return COULD_NOT
    listed = rest[0] == "-"
    try:
        return run(sys.stdin.read().split() if listed else rest[:1], rest[2:], now, listed)
    except (CannotRun, OSError) as error:
        print("as-of: %s" % error, file=sys.stderr)
        return COULD_NOT


def selftest():
    """A small repository with a mess on top: every commit answers for itself, and the mess is still there after."""
    faults = []
    with tempfile.TemporaryDirectory() as room:
        def put(name, words):
            with open(os.path.join(room, name), "w", encoding="utf-8") as fh:
                fh.write(words)
        steps = ["git", "-C", room, "-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", "-c", "core.hooksPath=" + os.devnull]
        subprocess.run([*steps, "init", "-q"], check=True)
        put("q.py", "import os\nprint(os.path.getsize('a'), open('a').read().strip())\n")
        for words in ("old\n", "newer\n"):
            put("a", words)
            subprocess.run([*steps, "add", "."], check=True)
            subprocess.run([*steps, "commit", "-qm", words.strip()], check=True)
        put("a", "unsaved\n")
        for words, feed, want in ((["HEAD~1"], "", ["4 old"]), (["-"], "HEAD~1\nHEAD\n", ["4 old", "6 newer"])):
            done = subprocess.run([sys.executable, os.path.abspath(__file__), *words, "--", "q.py"], cwd=room, input=feed, capture_output=True, text=True)
            said = [line.rpartition("\t")[2] for line in done.stdout.splitlines()]
            faults += [] if (done.returncode, said) == (0, want) else ["asked %s it said %r %s" % (words, said, done.stderr)]
        with open(os.path.join(room, "a"), encoding="utf-8") as fh:
            faults += [] if fh.read() == "unsaved\n" else ["your folder was touched"]
    print("SELFTEST %s" % ("GREEN" if not faults else "RED: " + "; ".join(faults)))
    return 1 if faults else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
