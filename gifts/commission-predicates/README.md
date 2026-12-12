# commission-predicates — did the lot meet what was asked of it?

On the Plat a player can take on a commission: "four homes on this slope; runoff may not exceed what it was." Planning
boards ask builders for exactly this every day. commission-predicates reads the commission and two readings of the lot,
**before** and **after**, and says for each goal whether it **passes**, **fails** or **can't tell**, with the numbers it
compared and every reason it could not tell, naming which reading the reason came from. Then the commission's verdict:
any fail fails; otherwise any can't-tell can't tell; otherwise it passes. A commission with no goals asked nothing, so
it can't tell. It never passes by default.

Three kinds of goal:

- **volume**: the design storm's runoff leaving the lot, after against before, in whole units from the ledger.
- **peak**: the rational method's peak against pre-development. It answers only on a **dry site**: the storm lasts
  longer than the time of concentration, and nothing is stored on the land that drains away. Then one rain intensity
  covers every draining cell, so the peaks compare as the sum of each cell's runoff coefficient: roofs and paving raise
  it, grass keeps it low. The time of concentration is Kirpich's, decided in whole numbers (a 4,000-digit comparison,
  no rounding anywhere).
- **count**: buildings of a use wholly inside a region, against a number or against before.

When it can't tell, it says why, and lists every reason that holds:

- **fact**: the reading leaves out what the goal needs (no outflow, no runoff, no buildings);
- **cover**: the land is a cover your table has no numbers for. It never guesses a coefficient;
- **empty**: no land drains away at all;
- **storage**: water is held on the draining land, so the peak is no longer the rational method's;
- **flat**: the flow path never drops;
- **slow**: the water takes longer to cross the lot than the storm lasts.

```
node commission-predicates.js judge case.json
# case.json: {"commission": {"v": 1, "id": "four-homes", "storm_min": 1440,
#               "covers": {"grass": {"c": 25, "k": 20}, "roof": {"c": 90, "k": 4}},
#               "goals": [{"id": "homes", "kind": "count", "use": "home", "op": ">=", "against": 4},
#                         {"id": "runoff", "kind": "peak", "op": "<=", "against": "before"}]},
#             "before": {"runoff": {"cells": {"grass": 4096}, "stored": 0, "path": {"m": 127, "drop": 3, "covers": ["grass"]}}},
#             "after":  {"runoff": {...}, "buildings": [{"use": "home", "cells": [[2, 2], ...]}]}}
```

c is a runoff coefficient in hundredths, k Kirpich's cover factor in tenths (grass 2.0, concrete or asphalt 0.4). The
gift ships no cover table. The numbers belong to a place pack.

commission-predicates says whether a lot meets a commission's goals from readings it is given; it does NOT measure
water, route rain, read heights, keep a commission's money (the journal does), or claim to be the law.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_commission-predicates.js`.

## The exact fall (v1.2)

A runoff path may give its fall exactly: `drop_units` (whole height units) at `per_m` to the metre, beside `drop`
(whole metres, floored, which must agree). Kirpich then reads the true slope, so a route falling less than a metre is
not flat; only a route with no fall at all is. Readings without the two fields are read exactly as in v1.
