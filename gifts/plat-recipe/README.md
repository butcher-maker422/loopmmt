# plat-recipe

The Plat's lot recipe card as data. **Zero dependencies. MIT.**

A Plat world is f(R, log): the recipe and the lot's event log. This gift is R. Give it a recipe (any field left out
takes the card's preset), a place pack as place-pack loads it, and, only when the recipe starts "now", today's date.
It checks each field against the pack and the card's bounds and returns the recipe resolved: every field filled, the
start a date, the seed word's number and the year's length.

- **size** — an exact area, a quarter acre to 100 acres (`{"area": "1/4", "unit": "acre"}`, or `m2`).
- **district** — one of the pack's; **use** — residential, nonresidential or recreation.
- **calendar** — a cyclic word of seasons, each with a length in lot-days (`[["Summer", 1]]` is always summer).
- **light** — `{"preset": "maine"}`, `{"preset": "12/12"}`, or day and night minutes making the fixed 24-hour day.
- **latitude** — hundredths of a degree inside the pack's band (the sun-table's input).
- **start** — a date, or `"now"` resolved from the date the caller gives (the gift never reads a clock).
- **rules** — the player may tighten a district's numbers; loosening one past the pack is refused as a variance,
  the board's to decide. The pack's number is the strictest any land could give for the lot's use.
- **seed** — a word (1–40 of `a-z 0-9 ' -` after trimming, collapsing spaces and lower-casing); its number is the
  32-bit FNV-1a of those bytes.

Presets: 4 acres, Cumberland's Rural Residential 1, residential, Maine's four seasons (93, 93, 90, 89 lot-days),
Maine light at 45.00° N (the middle of the Maine pack's band, never a real lot's), starting today, seed "first light".

```
node plat-recipe.js card card.json          # {"pack": {...}, "recipe": {...}, "today": "2026-11-20"}
node plat-recipe.js season card.json 93     # Summer
node plat-recipe.js seed "First Light"
```

## The edge

plat-recipe checks and resolves a lot's recipe against a place pack; it does NOT draw the land, light the lot, keep
time, judge a lot's zoning, decide a variance, or read the clock (a "now" start needs today's date given).

## Tests

`node test_plat-recipe.js` — 36 tests. Plumb: `plumb/` (a Python rebuild of the card, 28 pinned cases, conformance
28/28 with R1–R4, fuzz 2,000 SAME). Mutation: `plat-recipe.kill-sheet.json`, 15/15.
