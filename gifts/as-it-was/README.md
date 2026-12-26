# as-it-was

**Run anything as if your folder were at an older commit, without touching the one you're in.**

Did this test pass last month? How long did the build take at the last release? Was that number already wrong before you
touched it?

To find out, you put away what you're doing, go back to the old commit, run the thing, and come back. Halfway through you
remember the file you hadn't saved. So mostly nobody asks.

```
python3 as-it-was.py v1.8.0 -- ./run-tests.sh
```

It makes a throwaway copy of the folder as that commit had it, runs your command in the copy, hands you the command's own
output and its own exit, and throws the copy away. The folder you're in isn't touched: not a file, not what you've staged,
not which branch you're on.

## Things to ask it

```
# go and look around, then type exit
python3 as-it-was.py HEAD~20 -- bash

# was it slower then?
time python3 as-it-was.py v1.8.0 -- make

# today's test against the old code: name the test by its full path
python3 as-it-was.py v1.8.0 -- python3 "$PWD/tests/test_new.py"

# which commit broke it?  (first-true finds the place, this asks each commit)
git rev-list --reverse v1.8.0..HEAD | python3 first-true.py --flip -- python3 as-it-was.py {} -- ./run-tests.sh
```

The last one is `git bisect`, except that you can keep working while it runs.

## What your command gets

Every file git had at that commit and nothing else, in a folder with your folder's name, starting in the same place in it as
you're in now. git works in there, on no branch, starting at that commit. `AS_IT_WAS` holds the commit's full id. Your
stdin, stdout and stderr are the command's own, and no shell reads its arguments.

If it needs something git doesn't hold, say so by name:

```
python3 as-it-was.py --with node_modules --with .env v1.8.0 -- npm test
```

Those are links to yours and not copies, so what the command writes there, it writes to yours.

## What comes back

The command's own exit. When it isn't the command's, a line on stderr says why.

| Exit | |
|---|---|
| 125 | as-it-was couldn't: no such commit, not a repository, or the folder you're in wasn't there yet |
| 126, 127 | the command can't be run, or there's no such command |
| 128 and a number | it was stopped by that signal, or as-it-was was |

125 is also how `git bisect run` hears *skip this one*.

## What it leaves

Nothing. The copy goes however the command ends, Ctrl-C included, and none of your git hooks run when it's made. Several can
run at once. Only being killed outright (`kill -9`, or the power going) can leave a folder behind, named
`as-it-was-something`, in the temporary folder.

## What can fool it

It gives your command an old folder and not an old world.

- **Packages are today's.** So is anything installed so that it points at your folder: `pip install -e .` does that, and
  then a test in the old copy may import today's code. Name the source folder by its short name, `PYTHONPATH=src` or
  `PYTHONPATH=.`, and the copy's own code comes first.
- **A full path is the present.** `/home/you/project/x.py` is today's `x.py`, wherever it's said: in an argument, a setting
  or a variable.
- **Your real repository is behind it.** A command that commits, tags or pushes does it for real.
- Submodules come up empty.
- A big folder takes a moment to write out: about ten seconds, there and back, for the 58,000 files this came from.

## From Python

```python
import importlib.util
spec = importlib.util.spec_from_file_location("as_it_was", "as-it-was.py")
gift = importlib.util.module_from_spec(spec); spec.loader.exec_module(gift)
gift.run("v1.8.0", ["./run-tests.sh"])     # its exit; raises gift.CannotRun when there's no such copy to be had
```

It reads git and writes the copy. It opens no connection of its own (git fetches what a partial clone lacks, as it always
does), and it runs your command once. One file, the Python standard library and git 2.31 or newer (tried on 2.43), MIT licensed. `python3
as-it-was.py --selftest` runs its own checks.

**Printed edge:** *as-it-was gives your command an old folder, not an old world: it's today's machine, today's packages and
your real repository behind it, so a command that commits or pushes does it for real.*
