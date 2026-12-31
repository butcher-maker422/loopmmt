# every-way-in

**A command tried at each way in, good and bad, and where it let you down.**

Most people try their own command one way, the right way. Everybody else will try it all the others.

```
$ python3 every-way-in.py --good numbers.txt -- node add.js
  held   help
  held   short
  DIDN'T stranger · said all's well
  DIDN'T gone · said all's well
  held   folder
  ...
12 held, 2 didn't
```

That's a command that was handed a file that isn't there, added up nothing, and said all's well. If a script's waiting on
it, the script believes it.

**The good file** is one your command can work on. Without it, only the six ways that need no file are tried.

**If it goes down a pipe,** say `--pipe`. The good file's sent in that way, and a file's name is something it ought to refuse.

**If it takes words and not a file,** say `--words`.

**If the file's name isn't simply last,** say where it goes: `--asks "at {}"` or `--asks "--in {}"`.

**Some of these are a matter of taste.** `wc` prints the name of a file it was given, so its answer down a pipe is
different, and there's nothing wrong with that. Leave a way out with `--skip piped`.

**It runs your command for real,** some fourteen times. Don't point it at one that sends letters.

It runs on Linux and a Mac. The full disk is only tried on Linux, which keeps one handy for the purpose.

**What it won't do.** Every-way-in knows how a command ought to behave at the door; it does NOT know if its answers are right, and it runs your command for real, some fourteen times over.

From a terminal: `python3 every-way-in.py [--good FILE] [--pipe | --words] [--asks "at {}"] [--skip WAY] [--seconds N] [--json] -- COMMAND [ARG ...]`. A line for each way in as it's tried, or one JSON answer with `--json`. Exit 0 every way held, 3 some didn't, 2 the command can't be started or it was asked wrongly.

MIT. No dependencies.
