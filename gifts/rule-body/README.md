# rule-body — the board decides, and shows its work

On the Plat you can ask the board for a variance: "let me put six lots where the zone allows five." In Maine a board of
appeals may grant one only when four things are all true: (A) the land can't earn a reasonable return without it,
(B) the problem is this lot's own and not the whole district's, (C) it won't change the neighbourhood's character, and
(D) you, or someone who owned the land before you, didn't cause the problem. One no is the whole answer. Maine's courts
send back any decision that doesn't state its findings.

rule-body is that referee. You give it the board's **ordinance**, the **application** and a **reading** of the lot and
its district. It returns the **decision**, with a **finding for every criterion**: pass, fail or can't tell, the numbers
it compared, and the reason when it couldn't tell. Pass is granted, fail is denied, and can't tell is no decision yet.

The ordinance is data. Each **door** (undue hardship, or a town's practical-difficulty door) is a list of criteria, and
each criterion is one of six kinds:

- **history**: no act by you or a prior owner touched the rule you want waived. The game keeps the whole log, so this one
  is exact. A town's rezoning or a flood is never your doing.
- **share**: the rule binds on fewer than the declared share of the district's lots. If it binds on most, it's a general
  problem and the answer is no.
- **threshold**: a measure against a number, such as the land's return without the variance against a reasonable floor.
- **stand-in**: your lot's measure within a band of its neighbours' median. Essential character can't really be
  computed. Every finding of this kind says it is a stand-in, not the law.
- **fact**: a yes-or-no, such as whether the lot is in the shoreland zone.
- **reach**: the door covers the rule at all (practical difficulty covers lot area, coverage, frontage and setback only).

```
node rule-body.js decide case.json
# case.json: {"ordinance": {"v": 1, "id": "cumberland-zba", "body": "board-of-appeals", "doors": {"hardship": [
#               {"id": "a-return", "kind": "threshold", "measure": "return-without", "op": "<", "value": 100},
#               {"id": "b-unique", "kind": "share", "share": [1, 2]},
#               {"id": "c-character", "kind": "stand-in", "measure": "cover-pct", "band": 10},
#               {"id": "d-not-self-created", "kind": "history"}]}},
#             "application": {"door": "hardship", "waives": "lots"},
#             "reading": {"measures": {...}, "neighbours": {...}, "district": {"lots": 40, "binding": 3},
#                         "history": {"complete": true, "acts": [...]}, "facts": {...}}}
```

The gift carries no town's numbers. The return floor, the share that counts as "most" and the character band are a
game's declared model, and they belong to a place pack.

rule-body decides a board application from an ordinance and a reading it is given; it does NOT measure a lot, keep the
application's stages or conditions (Loop Permit does), record a decision, or claim to be the law.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_rule-body.js`.
