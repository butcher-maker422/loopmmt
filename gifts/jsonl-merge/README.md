# jsonl-merge

**Two people each changed the same JSON Lines file. Put both changes in, or say exactly which row they disagree on.**

A log or a ledger kept one JSON object to a line grows at the end. So any two branches that each add a row have edited the same place, and git calls it a conflict:

```
<<<<<<< ours
{"id":"b","v":1}
=======
{"id":"c","v":1}
>>>>>>> theirs
```

Nobody disagrees about anything there. jsonl-merge reads the three files as rows with a name and settles them a row at a time.

| what happened to a row | what comes out |
|---|---|
| added on one side | it's in |
| removed on one side, untouched on the other | it's out |
| changed on one side | the changed row |
| the same on both sides | once |
| changed two ways, or changed here and removed there | a conflict, marked around that row alone |

## Use it with git

```
git config merge.jsonl.driver 'python3 /path/to/jsonl-merge.py --write %O %A %B'
echo '*.jsonl merge=jsonl' >> .gitattributes
```

The first line is a setting of your own clone, so each person runs it once. A clone that hasn't been told merges the file as text, the way it does today.

`merge=union`, which git already has, also keeps both rows. It keeps too much: when one side corrected a row in place, union leaves you the old row and the new one.

## Or by hand

```
usage: jsonl-merge.py [--key FIELD] [--write] BASE OURS THEIRS
  --key FIELD   the field that names a row (default: id)
  --write       put the result in OURS; otherwise it goes to stdout
  --selftest    run the built-in checks
```

```
$ printf '{"id":"a"}\n' > base; printf '{"id":"a"}\n{"id":"b"}\n' > ours; printf '{"id":"a"}\n{"id":"c"}\n' > theirs
$ python3 jsonl-merge.py base ours theirs
{"id":"a"}
{"id":"b"}
{"id":"c"}
```

| exit | meaning |
|---|---|
| `0` | merged |
| `1` | a conflict is marked in the result, and each one is named on stderr |
| `2` | bad usage, or a file it can't read as rows |

## What it promises

- **A row is never rewritten.** Every line that comes out is, byte for byte, a line of one of your files. Two rows count as the same when they hold the same values, whatever the spacing or the order of the names.
- **No side is ever picked for you.**
- **The order is yours.** A row that's new in theirs goes after the row it stood after there.
- **`1` and `1.0` are two values**, because somebody wrote them differently.

## What it won't read

A line that isn't a JSON object with the key; the same key on two rows; one name twice in an object; a file that isn't UTF-8. It names the file and the line and merges nothing. As a merge driver it still leaves both whole files between conflict marks, so nobody saves one and loses the other.

## The line it will not cross

jsonl-merge knows that two changes touched different rows; it does not know whether the two of them together still make sense, and it cannot see that one row was renamed into another.

If one branch adds a booking for the last seat and so does the other, both bookings come out, and the seat is sold twice. Check the merged file the way you'd check any other.

## Install

One file, Python 3, nothing else. `python3 jsonl-merge.py --selftest`

Its sister is `jsonl-diff`, which says what changed between two such files.

MIT licensed. Copy it anywhere.
