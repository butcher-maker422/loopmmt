# none-the-wiser

**Stop a program partway, start it again from its own save, and see if it ends up in the same place.**

A save that's missing something looks fine. It loads, the score's right, everybody's standing where they were. Then ten
minutes later the raid that was due doesn't come, and nobody can say why.

```
$ python3 none-the-wiser.py --steps 20 --stop 3 --stop 14 -- ./ants {to} {was} {kept}
  stopped at 3 · APART. its save is different: ants
  stopped at 14 · none the wiser
```

It runs your program straight through. Then it runs it again, stops it partway, starts a new one from the save, and lets that
one finish. If the save held everything, the two ends are the same. Here the box saved how many ants there were and not when
the next raid was due. Stopped at 14, just after a raid, you'd never know. That's why it tries more than one place.

**What your program has to do** is go from one step to another and leave a save. `{to}` is how far, `{was}` is the save to
start from (no file there means start fresh), `{kept}` is where to leave its own. A step is whatever you like: a tick, a day,
a thousand rows.

**It says "can't tell" when it can't.** If two whole runs don't agree with each other, your program rolls its own dice or
reads the clock, and no save would match. Give it a fixed seed. And if the save's the same wherever you stop, anything would
match, so it won't call that a pass.

**The same place has to save the same way.** If yours keeps the last few saves in one file, two runs that got to the same
place can still look different. Have it leave just the newest. (Our ants keep two. We found out this way.)

**A date in the save?** `--but saved_at` leaves it out. **Want what it prints held to the same thing?** `--out`.

From Python, `none_the_wiser(leg, steps)` does the same to a function, with nothing written to disk.

It came out of a check we wrote for our own little worlds. That check caught one: a box of ants that forgot its next raid
when you pulled the plug.

**What it won't do.** None-the-wiser tries the stops you name, or five; it does NOT prove no other stop would show something, and it can't see what never reaches the save by the last step.

From a terminal: `python3 none-the-wiser.py --steps N [--stop K]... [--but NAME]... [--out] [--json] -- COMMAND with {from} {to} {was} {kept}`. A line for each stop, or one JSON answer with `--json`. Exit 0 every stop came out the same, 3 one didn't, 4 it can't tell, 2 it was asked wrongly or the program failed.

MIT. No dependencies.
