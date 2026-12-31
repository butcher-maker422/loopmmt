# who-noticed

**A list of ways to break a program, each one tried against your tests, and the ones nobody noticed.**

Green tests feel good and prove one thing: they pass. What you'd like to know is whether they'd fail.

So break the program and see. Turn a `>=` into a `>` and run the tests. If they still pass, nobody was watching that
line. Put it back, break something else. This does that for a whole list of breaks and tells you which ones got by.

```
$ python3 who-noticed.py breaks.json -- python3 tests.py
  noticed   edge · eighteen isn't grown
  GOT BY    half · half is a third
1 noticed, 1 got by
```

The list is plain JSON. You can write it by hand in a minute:

```json
{"file": "age.py", "faults": [
  {"id": "edge", "find": ">=", "replace": ">", "why": "eighteen isn't grown"},
  {"id": "half", "find": "/ 2", "replace": "/ 3", "why": "half is a third"}]}
```

If your program's JavaScript, `breaks-on-purpose` writes the list for you, every small break there is:

```
node breaks-on-purpose.js age.js > breaks.json
python3 who-noticed.py breaks.json --at-once 4 -- npm test
```

**Your own files are never touched.** The project's copied and the copy is what gets broken. `node_modules` is linked and
not copied, and `.git` stays behind.

**What got by isn't always a hole.** Some breaks change nothing you could ever see. When you've looked at one and that's
what it is, write `"same": true` on it, and it'll be left alone, and told on if somebody does notice.

**`ran out`** means the tests never finished and only the clock noticed. That's usually a loop with no end. If your tests
are slow it may only be a slow day, so give them longer with `--seconds`.

It runs on Linux and a Mac.

**What it won't do.** Who-noticed says which breaks your tests saw; it does NOT think the breaks up or say your program's right, and it runs your command, so it can do whatever your command can.

From a terminal: `python3 who-noticed.py BREAKS.json [--in FOLDER] [--seconds N] [--at-once N] [--json] -- COMMAND [ARG ...]`. A line for each break as it's tried, or one JSON answer with `--json`. Exit 0 every break was noticed, 3 some got by, 1 the tests don't pass with nothing broken, 2 the list or the command can't be used.

MIT. No dependencies.
