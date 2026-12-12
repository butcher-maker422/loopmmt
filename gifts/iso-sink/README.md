# iso-sink — a lattice drawn in isometric, as a picture or as data

Pipe in a lattice; get back an isometric SVG, or the same picture as a list of faces. The picture is a pure function
of the lattice: the same lattice draws the same bytes, and an edit to one cell changes only that cell's faces and the
two cells that look at it. That is what lets a game's view never drift from its world.

- **Only what can be seen.** Exposed faces only: a top no block sits on, a side no neighbour covers. Ground sides are
  soil, so a cut or a riser shows as the cut it is.
- **Four turns.** `--turn 0..3` turns the lot 90 degrees at a time; every face keeps its lattice cell.
- **A cut plane.** `--cut Z` slices the lot at height Z and shows the section of anything that crossed it: the inside of
  a house at a story.
- **A window.** `--window R0,C0,N` draws an N x N piece of a big lot.
- **Faces as data.** `--faces` prints one JSON line per face in paint order: diff two renders cell by cell.

```
node lattice.js fold < acts.jsonl | node iso-sink.js > lot.svg
node lattice.js fold < acts.jsonl | node iso-sink.js --turn 1 --cut 4 > inside.svg
node lattice.js fold < acts.jsonl | node iso-sink.js --faces | head
node test_iso-sink.js
```

In a browser: `window.ForestGifts['iso-sink'] = { faces, svg, faceLines, readLattice, colourOf }`. In Node: `require("./iso-sink.js")`.

**Edge.** iso-sink draws a lattice's exposed faces in a fixed 2:1 isometric projection with flat face shading; it does
NOT light a scene (no sun, shadow or weather), does NOT draw in perspective, does NOT choose a building's style or
colours beyond a fixed owner palette, and does NOT change the lattice.

MIT. Zero dependencies.
