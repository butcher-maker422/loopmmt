# as-of

**Put a question to every version of your folder, without going back to any of them.**

You have a small script that reads your project and prints a number: how many TODOs, how many tests, how long the longest
file is. Today it says 212. Is that better or worse than last spring? When did it start going up?

```
git rev-list --reverse v1.8.0..HEAD | python3 as-of.py - -- count_todos.py
```

```
3f2c9a71b0de    187
a81d04c6e2f9    187
0b77e5d1c348    191
```

It's quick because it doesn't write the old folder out. It puts every file's name and size in place, and gets a file's words
from git at the moment your script opens it. Going on to the next commit changes only what that commit changed. In the folder
this came from, 60,000 files, sixty commits took 13 seconds. The folder you're in isn't touched.

## Things to ask it

```
# one commit: the script's own output, and its own exit
python3 as-of.py v1.8.0 -- count_todos.py

# a script you only wrote today, asked about the past
python3 as-of.py --now count_todos.py v1.8.0 -- count_todos.py

# the last commit of every day this year would do
git log --first-parent --since=1.year --format='%h %cs' | awk '!seen[$2]++ {print $1}' | python3 as-of.py - -- count_todos.py

# when did it first go over 200?  (first-true finds the place; over200.py exits 0 when it is)
git rev-list --reverse HEAD | python3 first-true.py -- python3 as-of.py --now over200.py {} -- over200.py
```

## What your script gets

Every file git had at that commit and nothing else, starting in the same place in it as you're in now. The script is itself
as it was, and so is whatever it imports from the folder, unless `--now PATH` lays today's version over it (a file or a
folder, as often as you like). git works in there, on no branch, starting at that commit. `AS_OF` holds the commit's full id.

**It only looks.** Changing anything inside the folder is a `PermissionError`. Writing elsewhere is your script's business.

**Other programs it starts** find whole files: before one starts, everything is filled in, because as-of can't see what
another program opens. That can take ten seconds in a big folder. git commands that only read history don't wait.

## What comes back

For one commit, the script's own output and exit. For a list (`-`), each line it prints, with the first twelve characters of
the commit and a tab in front, in the order you gave them.

| Exit | |
|---|---|
| the script's own | you asked about one commit |
| 0, 1 | a list: every one ended with 0, or at least one didn't (stderr names it, and the rest still answer) |
| 125 | as-of couldn't: no such commit, not a repository, or the script wasn't there yet |
| 128 and a number | it was stopped by that signal |

## What can fool it

- **A compiled package that opens files by itself.** as-of sees a script open a file only when Python does the opening. Such a
  package finds a file of the right size with nothing but zeros in it. `sqlite3` is looked after; others, such as a fast CSV
  reader, may not be. If in doubt, have the script open the file and hand the package its words.
- **A full path is the present.** `/home/you/project/x.py` is today's `x.py`. That's also how to run a script that isn't in
  the folder at all.
- **Packages are today's,** and so is Python.
- **Words are git's own:** no line endings changed, no large-file storage fetched. Submodules come up empty.
- **In a partial clone** git fetches old files one at a time, the first time they're asked for, so the first run is slow.

For anything that isn't a Python script, or has to write, use its cousin
[as-it-was](https://loopmmt.com/gifts/as-it-was/), which writes the whole old folder out.

It opens no connection of its own. One file, the Python standard library (3.9 or newer; tried on 3.13) and git 2.31 or newer
(tried on 2.43), on Linux or a Mac (tried on Linux), MIT licensed. `python3 as-of.py --selftest` runs its own checks.

**Printed edge:** *as-of sees a script open a file only when Python does the opening. A compiled package that opens files by
itself finds a file of the right size with nothing but zeros in it.*
