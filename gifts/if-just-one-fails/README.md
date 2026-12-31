# if-just-one-fails

**Run your script once for every command it calls, with just that one call failing, and see whether it says so or gives a wrong answer.**

There are seven jars on two shelves, and a script that counts them. One night the top shelf doesn't answer. The script says
there are three jars, and leaves with a 0.

```
$ python3 if-just-one-fails.py shelf -- sh count.sh
  call 1 · shelf top · LIED. It left with 0 and said something else
  call 2 · shelf low · LIED. It left with 0 and said something else
```

Your tests won't find that, because in a test everything answers. So this runs your script once for every call it makes to
`git`, or `curl`, or whatever you name, and each time it makes just that one call fail. Then it looks at what your script did.

**Three things can happen.** It says the same as ever, because it tried again or didn't need it. That's fine. It leaves with
trouble. That's fine too: it owned up. Or it leaves as if nothing happened and says something that isn't so, and that's the one
you want to hear about before the night it does it for real.

**What counts as trouble?** Any exit but 0, and but whatever it leaves with on a good day. If your script has its own number
for "I couldn't look", say `--trouble 4`, and then nothing else will do. For a check that guards something that's worth doing: a
check that says "found a problem" when it couldn't look is wrong too.

**It says "can't tell" when it can't.** If two good runs don't say the same thing (there's a clock in it, say), or your script
never makes the call, or one run leaves something behind that changes the next.

**It really runs your script,** once for every call and twice more. So point it at a copy, or at something that only reads.

From Python, `if_just_one_fails(run)` does the same to a function of yours, where `run(n)` does the work with the nth thing it
asks for failing. Then it needn't be a program at all: a database, a file, a friend's server.

We wrote it after a check of ours blamed somebody's work for a mistake it never made. The check had asked a question, got no
answer, and taken that for a no.

**What it won't do.** If-just-one-fails catches calls to a program found by name on the PATH; it does NOT see one started by its full path, a call that comes back wrong without failing, or two calls made at the same moment.

From a terminal: `python3 if-just-one-fails.py TOOL [--leave N] [--trouble N]... [--wait SECONDS] [--json] -- COMMAND [ARG ...]`. A line for each call that was failed, or one JSON answer with `--json`. Exit 0 it never gave a wrong answer, 3 it did, 4 it can't tell, 2 it was asked wrongly.

MIT. No dependencies.
