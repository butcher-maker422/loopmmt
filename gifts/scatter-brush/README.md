# scatter-brush — rock on a lot, drawn from a seed

On the Plat the land arrives with a history, and you can add to it. scatter-brush is the rock part:

- **brush**: paint a stroke and some of its cells turn to rock, like planting trees: a talus field. Set the density
  per mille. Brush the same stroke twice and nothing changes; brush it denser and you only ever add. Cells you mark to
  avoid (the pond, the house, the road) are reported as skipped, never painted over.
- **erratics**: the few big stones the seed sets down where the ice left them. The ice flowed east to southeast, so each
  stone came from somewhere to its **north-west**. No one recorded how far, and neither does this.
- **cliffs**: every place a step stands taller than the threshold, as a face (which cell, which side, how far it drops)
  for the renderer to draw.

Every random choice is the cell's own draw: FNV-1a 32 of `"<salt>:<seed>:<row>:<column>"`. Two lots that share a cell
agree about it.

**Picking, not placing.** `draw` is good for choosing: this kind or that, yes or no. Two cells side by side come out with nearly
the same big number, though, so if you turn it into a position your things stand in rows. Stir it first (two rounds of
`h = imul(h ^ h >>> 16, 0x45d9f3b)`, then `h ^ h >>> 16`), or place with `keyed-stream`.

```
node scatter-brush.js brush case.json      # {"seed": 42, "side": 64, "stroke": [[r, c], ...], "density": 300, "avoid": [...]}
node scatter-brush.js erratics case.json   # {"seed": 42, "side": 64, "count": 5}
node scatter-brush.js cliffs case.json     # {"heights": [[z, ...], ...], "threshold": 3}
```

scatter-brush says which cells a seeded brush or the seed's erratics turn to rock and where the cliffs are; it does NOT
edit the lattice, route water, draw a rock face, size a stone, or say where one came from beyond the KP.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_scatter-brush.js`.
