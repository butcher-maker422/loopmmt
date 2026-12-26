# next-when-answered

**Send somebody the next one when they've answered the last.**

Something of yours asks people to do things: a build that files warnings, a robot that asks for reviews, a rule that finds
what needs fixing. It sends ten a day, because ten sounded reasonable. After a month there are three hundred open, and
everybody has learned to ignore them.

The mistake is that the sender never looks at what became of the last ten. Networks had the same trouble in 1986, when
computers kept sending into a jam and nearly nothing got through. The cure was one rule: don't put a new one in until an
old one comes out. This does that for people.

```
$ python3 next-when-answered.py --log sent.jsonl --within 14 waiting.jsonl > today.jsonl
next-when-answered: 4 to send; 36 wait (30 for an answer, 4 for somebody who's away, 2 for a name)
```

## The rule

**Everybody may hold one, and one more for each they've answered since the last time they let one go by, up to five.**

Whoever keeps up is sent more. Whoever doesn't is sent one and no more, and never has a pile. If nothing else is sending,
nobody is ever sent more than one, and two for each they answered, and one for each you took back.

People take turns, so the first ten that come out are a fair ten: `| head -10` is all the limit you need for a day.

## Why it was made

We had a program that checks our own files every night and writes to whoever owns the ones that are wrong. It sent up to
ten a night, whatever happened to the last ten. After twelve nights it had sent a hundred. Five were cured, twenty were
taken back, and seventy-five were open, twenty of them with nobody there to read them. Asked this way instead, the owner
with eight open reads (the name is changed)

```
$ python3 next-when-answered.py --log sent.jsonl --people waiting.jsonl
north-wall may hold 1 and holds 8: no room. 0 answered, 4 let go by.
```

and there isn't a ninth.

## What you give it

**The log** is JSON lines, one for each ask you've sent, with its answer on the same line:

```
{"to": "dara", "id": "A1", "sent": "2026-12-01", "due": "2026-12-15", "answered": "2026-12-04"}
```

Only `to` and `sent` are needed. If you took an ask back, write `withdrawn` where `answered` would go: it's nobody's fault
and nobody's credit. A day is `2026-12-01`, and a time after it is dropped. A whole number works too, in any unit, as long
as the log sticks to one kind.

**The queue** is JSON lines, one for each ask that's waiting, oldest first. `to` is who it's for, and the rest of the line
is yours. If your queue is made afresh every night, put an `id` on each: one that's still open in the log is held back.

| | |
|---|---|
| `--within N` | a due day for any ask that has none: N after it was sent. With neither, it's never let go by |
| `--up-to N` | the most anybody may hold (5) |
| `--away FILE` | who isn't here, a name on each line |
| `--now DAY` | today, unless you say. An old day gives the answer you'd have had then |
| `--key NAME` | what your files call the person, if it isn't `to` |

## What you get

| | |
|---|---|
| as it comes | the asks to send, exactly as your queue wrote them, in the order of the turns |
| `--held` | the ones that wait |
| `--people` | a sentence for each person: what they may hold, what they hold, what they've answered and what they've let go by |
| `--json` | one line of JSON with all of it, and why each one waits |

One waits for `nobody` (it has no name on it), because it was `already` sent, for somebody who's `away`, or for an
`answer`. Look at those counts. A hundred waiting on one person is a different trouble from a hundred that belong to
nobody.

It exits 0 when it could tell, whether or not there's anything to send, and 2 when there's a line it can't read. It won't
guess past a broken line: half a log says people hold less than they do.

## From Python

```python
import importlib.util
spec = importlib.util.spec_from_file_location("next_when_answered", "next-when-answered.py")
gift = importlib.util.module_from_spec(spec); spec.loader.exec_module(gift)
theirs = [gift.Ask(sent=1, due=15, answered=4), gift.Ask(sent=9, due=23)]
gift.may_hold(theirs, now=20)                                  # 2
gift.turns(["dara", "dara", "sam"], room={"dara": 1, "sam": 1}.get)   # [0, 2]
```

It reads those files. It writes nothing, sends nothing, opens no connection and keeps nothing. Sending is yours, and so is
the new line in the log. One file, the Python standard library, MIT licensed. `python3 next-when-answered.py --selftest`
runs its own checks.

**Printed edge:** *next-when-answered counts answers and can't weigh them: somebody who closes everything unread is sent
more, and sooner.*
