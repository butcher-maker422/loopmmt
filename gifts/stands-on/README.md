# stands-on

**Hand it a list of things and what each one rests on, and it names whatever isn't held up.**

A report rests on a number, the number rests on a script, and the script rests on a file somebody deleted in June. Every
piece looks fine by itself. Nobody walks all the way down.

```
{"id": "the report", "on": ["the total", "the chart"]}
{"id": "the total", "on": ["sum.py"]}
{"id": "the chart", "on": ["the total"]}
{"id": "sum.py", "on": ["june.csv"]}
```
```
$ python3 stands-on.py --ground "the database" list.jsonl
{"id": "the report", "why": "under", "by": ["the total", "the chart"]}
{"id": "the total", "why": "under", "by": ["sum.py"]}
{"id": "the chart", "why": "under", "by": ["the total"]}
{"id": "sum.py", "why": "missing", "by": ["june.csv"]}
```

Fix the one that says `missing` and the other three look after themselves.

- **nothing** — it rests on nothing, and it isn't the floor
- **missing** — what it rests on isn't in the list
- **ring** — some things that hold each other up, with nothing holding them
- **under** — it hangs only because of what it's on

Say `"need": "any"` when one support is enough. Say `"ground": true` on a line, or `--ground NAME`, for the floor. Exit 0
when everything stands, 1 when something doesn't, 2 when the list can't be read.

## The edge

stands-on believes your list. It says whether there's a way down to the floor, never whether what's down there is strong enough.

## Tests

`python3 test_stands-on.py`, 22 tests. `plumb/` has the answers worked out another way: 8 lists by hand and 3,000 drawn. 13
planted faults, 13 caught. Python's standard library only. MIT.
