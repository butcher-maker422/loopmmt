# roof-plan — which parts of a building get which roof

A block building's top is rarely one height. A two-story house with a one-story kitchen ell behind it has two roofs,
at two eaves, and the ell's roof leans on the main wall. roof-plan splits a building's top into **regions** of one
height, says which edges of each region are eaves and which lean on a taller wall (**abutments**), and writes each
region's request for the roof-form gift, in blocks:

- a region with no abutment takes the form you chose;
- against a wall, a **gable** runs its ridge into the wall (the ell) and a **shed** puts its high side on the wall (the
  lean-to); a **hip** sends the wall to roof-form, which builds it on distance to the nearest open edge so it runs
  away from the wall and drains (a plain hip would run down into the wall and hold water);
- against a wall, it also tells you how the roof meets it: under the main eave, exactly at it, or running into the
  main roof (a join it names but does not draw).

Same-height wings merge, so a one-story L is one region and roofs as one hip, valleys and all. A region that cannot
roof says why in plain words.

```
node roof-plan.js plan house.json setting.json   # house.json: massing-store's fold answer
# setting.json: {"v": 1, "form": "gable", "pitch": [12, 12]}  (+ "ridge": "ns"|"ew" for a free gable, "low": side for a free shed)
node roof-form.js roof request.json              # each region's request, roofed by roof-form
node test_roof-plan.js
```

In a browser: `window.ForestGifts['roof-plan'] = { plan, canonical, SAY, VERSION, EDGE }`.
In Node: `require("./roof-plan.js")`.

**Edge.** roof-plan splits a building's top into roof regions and writes each one's roof-form request; it does NOT
compute a roof's heights (roof-form does), join a wing's roof into another roof, draw a tile or pick the front.

MIT. Zero dependencies.
