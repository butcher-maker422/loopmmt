# stood-before

**Turn on a strict check today, and only answer for what's new or touched since.**

You want to turn on a strict check. It finds fourteen hundred things wrong, all of them old. So nobody turns it on, and
next month there are fifteen hundred.

A town has the same trouble when it passes a building code. Nobody tears down the old houses. What stood before the code
may go on standing, and when you build, or rebuild, you meet it. `stood-before` does that for any check.

```
$ python3 -m pyflakes _tools | python3 stood-before.py --since 994503e67cf > to-fix.txt
stood-before: 345 to fix (256 changed, 89 new); 717 stood before 994503e67cf; 0 can't tell; 0 lines passed over
```

That's a real run, on the repository this came from. The rule began on 1 December 2026. By Christmas 345 of the 1,062
findings were in files somebody had opened since, and those are the ones to fix. The other 717 can wait until somebody
opens them.

## There's no list to keep

Most tools that do this write every old problem down in a baseline file. The file goes stale, whoever is in a hurry
regenerates it, and new problems hide among the old. Here the day the rule began is a commit, and git already knows what
every file was. When you want to tighten up, move the day.

## How you ask

```
CHECK | python3 stood-before.py --since REV
python3 stood-before.py --since REV -- CHECK [ARG ...]
```

The second way runs the check for you, and it's the better one on a build server: in a pipe, a check that crashes and
prints nothing looks just like a clean day. Your check's exits 0 and 1 mean it ran; `--ok 0,1,2` if it uses more.

| | |
|---|---|
| `--since REV` | the day the rule began: a tag, a branch, a commit |
| `--at REV` | now, as a commit. Left out, now is the files on your disk, uncommitted changes and all |
| `--standing` | print the findings that may stand instead, for the day you feel like cleaning up |
| `--json` | one line of JSON, with why each finding is yours |
| `--key NAME` | the check prints JSON lines, and the file is under NAME (`path` if you don't say) |

For a date: `--since "$(git rev-list -1 --before=2026-01-01 HEAD)"`.

## What's yours to fix

| | |
|---|---|
| `new` | the file wasn't there on the day |
| `changed` | it was, with other bytes |
| `copied` | the path is new and its bytes aren't, and they stand in more places now than they did |

A file moved whole may still stand. A copy may not: that would be a way to put old faults in a new file. An edit you took
back is no edit.

## What it can read

One finding to a line, the file's name first: `src/a.py:12:3: E501`, `src/a.ts(12,3): error`, `notes.md: no title`, or a
bare `src/a.py`. Indented lines go with the finding above them, so ESLint's usual output works, and so do the lines of
code a compiler prints under an error. It prints your check's own lines back, untouched, so whatever reads them now still
can.

It won't guess. A line about a file that isn't there, or one that names a file further in, is one it can't tell about, and
then the exit is 2. Ruff's long form is like that; ask it for `--output-format concise`. Compilers mostly write to stderr:
add `2>&1` before the pipe.

It exits 0 when there's nothing to fix, 1 when there is, and 2 when it couldn't run or couldn't tell. On a build server,
check out the whole history (on GitHub, `fetch-depth: 0`), or it will say it can't find the day.

## From Python

```python
import importlib.util
spec = importlib.util.spec_from_file_location("stood_before", "stood-before.py")
gift = importlib.util.module_from_spec(spec); spec.loader.exec_module(gift)
why = gift.stood_before({"a.py": "111"}, {"a.py": "222", "b.py": "333"})
why("a.py"), why("b.py")   # ('changed', 'new')
```

It reads git and the findings. It writes nothing, opens no connection and keeps nothing, and it runs a check only when you
put one after `--`, once, through no shell. One file, the Python standard library and git, MIT licensed. `python3
stood-before.py --selftest` runs its own checks.

**Printed edge:** *stood-before judges files, not lines: change one letter of a file and everything your check says about
it is yours to fix, and it takes your check's word for what is wrong.*
