# first-true

**Find where an ordered list turns from no to yes, in a handful of tries instead of all of them.**

Something was fine, and now it isn't. Which version? Which backup? Which day's log, which photo? If the things are in
order you don't have to try them all. Try the middle one and throw away half, then do it again. A thousand of them take
under thirty tries. `git bisect` does this for commits. `first-true` does it for anything you can put one to a line,
with any command that can say yes or no.

```
$ ls backups/*.sql | python3 first-true.py -- grep -q 'DROP TABLE' {}
{"asked":23,"before":"backups/2026-03-08.sql","broke":null,"first":"backups/2026-03-09.sql","line":68,"lines":365}
```

The table went on 9 March, and it opened 23 files out of 365 to find out.

## How you ask

```
python3 first-true.py [--flip] [--walk] [FILE] -- COMMAND [ARG ...]
```

The list comes from FILE, or from a pipe, in order, one thing to a line. The command is run once a try, with every
`{}` in its arguments replaced by the line. Its exit is its answer:

| Exit | Means | With `--flip` |
|---|---|---|
| 0 | yes | no |
| 1 | no | yes |
| anything else, or it won't start | it couldn't tell | the same |

`--flip` is for "when did this start failing?": `python3 first-true.py --flip releases.txt -- ./run-tests.sh {}`.

If the command couldn't tell about a line, everything stops and there's no answer. Counting an error as a no would throw
away the wrong half and still sound sure.

## What it says

| Part | Means |
|---|---|
| `first`, `line` | the first line that said yes, and its number in the file |
| `before` | the last line that said no |
| `asked`, `lines` | how many tries, out of how many lines |
| `broke` | null, or two line numbers: one that said yes, and a later one that said no |

It exits 0 when it found one, 1 when no line it tried said yes, 2 when it couldn't run or couldn't tell, and 3 when the
list breaks the rule.

## The rule it leans on

Once the answer turns to yes, it has to stay yes. That's what lets it throw away half. Most tools that work this way
never check. This one tries 2, 4, 8 lines and so on before its answer, and 1, 3, 7 and so on after it, and if one of them
says the wrong thing it gives you the two lines and no answer.

That catches a lot and not everything. On 20,000 made-up lists of a hundred lines that turned yes, went back to no and
turned yes again, it noticed 62 in 100, was right anyway in 18, and named the wrong line without a word in 20. If your
list might do that, `--walk` asks every line in order. It's slow, and it's certain.

## From Python

```python
import importlib.util
spec = importlib.util.spec_from_file_location("first_true", "first-true.py")
first_true = importlib.util.module_from_spec(spec); spec.loader.exec_module(first_true)
first_true.first_true(1000, lambda i: i >= 377)["first"]   # 377
```

It runs the command you give it, as many times as it tries, with your own rights, and never through a shell. It writes
nothing, opens no connection of its own and keeps nothing. One file, the Python standard library, MIT licensed.
`python3 first-true.py --selftest` runs its own checks.

**Printed edge:** *first-true trusts that once the test says yes it goes on saying yes: it tells you when one of its
looks proves that wrong, it cannot see a flip between its looks, and it never says why the answer changed.*
