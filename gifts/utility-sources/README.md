# utility-sources — is the well too close to the septic field?

On the Plat you can go off the grid: drill a well, put in a septic tank and field, set a generator by the house. Where
those things may stand is not up to you. Maine keeps a septic field 100 feet from a private well, 20 feet from a house
with a full basement, 10 feet from the property line. utility-sources reads a lot and a siting table and tells you, for
every source on the lot, whether its siting holds — rule by rule.

Every rule is one of four shapes:

- a **distance** between two sets of cells (the septic field and the well),
- a **sky cone** above a point (a satellite dish needs open sky from 20° up),
- an **obstacle radius** (a wind turbine wants to clear everything within 500 feet),
- a property of the cell's **own ground** (ledge, a high water table).

A distance in feet is an exact whole-number test on the 1 m grid — no rounding, no tolerance. 100 feet is 930 cells
squared: a well 30 cells away breaks it (900), 31 cells away holds (961).

Each finding **passes**, **fails** (and names what breaks it: the well, the house, the side of the lot) or **can't tell**,
and says why:

- **past-line** — the rule's circle reaches past your lot line, where the neighbour's well could be;
- **fact** — the answer depends on something the lot doesn't say, like whether the house has a basement (20 ft) or sits
  on a slab (15 ft);
- **opening** — a generator keeps 5 ft from windows and doors, and the lot doesn't place them;
- **heights**, **ground**, **no-water** — the lot carries no heights, no ground and no water to read.

A source whose kind has no rule in the table is **unread**, never "fine". The grid's tie is always unread: where the
utility's line comes in is not yours to site.

A septic system stands on one cell here, for its tank and its field together, so the stricter column (the field's) is
the one a table should carry.

```
node utility-sources.js site table.json lot.json
# table.json: a place pack's siting section, e.g. the Maine pack's:
#   {"law_read": "2026-11-19", "sources": {...}, "rules": [{"id": "septic-private-well", "kind": "septic",
#     "shape": "distance", "target": "well", "source": "ch241", "rows": [{"when": {}, "ft": 100}]}, ...]}
# lot.json: served-net's lot {"v": 1, "side": 60, "lines": [...], "sources": [[30, 30, "wastewater", "septic"], ...],
#            "buildings": [["farmhouse", [[r, c], ...]], ...]}
```

A source that breaks a rule is still a source: served-net still counts it. Siting and service are two answers.

The words are the Plat's own (pass, fail, can't tell), the same as place-pack's check and the commission and board gifts speak, and a source's verdict is their one fold (the house's verdict-fold block): any finding that fails fails it; otherwise any that can't tell; otherwise it passes. A kind with no rule is **unread**.

utility-sources says whether each source on a lot is sited by a pack's rules and which targets break them; it does NOT
decide what is served (served-net does), draw anything (the inspect lens does), place a source, read heights or water,
or claim to be the law.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_utility-sources.js`.
