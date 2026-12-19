# support-check

Nothing floats. **Zero dependencies. MIT.**

Give it a lattice (the lattice gift's canonical form: a lot's ground heights and its solid runs) and it says whether
every solid block has a load path to the ground: a chain of blocks that share faces, down to terrain. If one does not,
it names the first such block (lowest column in row order, lowest height), the way the hint shows one failing cell.

- Two blocks touch when they share a face: in one column, one run ends where the next begins; in two columns side by
  side (four neighbours), their heights overlap. A corner touch carries nothing.
- Every column's ground is the root. A deck beside a hill rests on the hill; a house on a pillar rests on the pillar.
- `--owner O` checks only O's blocks (every block still carries load), for a building being placed.
- `--root GRID.json` says how high in each column the ground counts. Hand in the top of the rock under the soil, and the
  answer is whether every block's path ends on rock, or the first block whose path stops in the soil.
- The search runs over runs, not blocks, so a tall column costs one step; a 100-acre lot answers in well under a second.

```
node support-check.js check lattice.json            # exit 0 supported, 1 a block floats (named), 3 refused
node support-check.js check lattice.json --owner house
```

## The edge

support-check finds blocks with no load path to the ground; it does NOT judge strength, span, cantilever reach,
foundations or soil, does NOT move anything, and does NOT say where a building may stand.

## Tests

`node test_support-check.js` — 26 tests. Plumb: `plumb/` (a voxel flood fill as the oracle, 25 pinned cases,
conformance 25/25 with S1–S3, fuzz 3,000 SAME). Mutation: `support-check.kill-sheet.json`, 12/12.
