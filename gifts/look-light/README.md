# look-light

**The light moves.** Give it iso-sink's picture of a lot, the view's turn and the sun as sun-table writes it, and it
relights every face: direct light by the angle between the face and the sun, sky light by how high the sun stands,
warmer near the horizon, cooler after dark. Morning lights the east walls, noon the roofs, evening the west; at night
the lot goes dark and blue.

```
node iso-sink.js --turn 0 < lot.json > lot.svg
node look-light.js light lot.svg --turn 0 --sun 2100,18000     # a winter noon: sun 21 degrees up, due south
node look-light.js --selftest
```

```js
const L = window.ForestGifts['look-light'];            // or require('./look-light.js') in Node
const lit = L.light(picture, { turn: 0, sun: [2100, 18000] });   // {ok, svg} or {ok: false, reason}
```

The sun is `[alt, az]` in whole centidegrees, as sun-table's rows are: altitude from −9000 to 9000, bearing from 0
(north) clockwise to 35999. The answer is the same picture with only the fills changed, so porch can frame it and
plat-camera can photograph it.

**How a face knows which way it looks.** iso-sink's faces are fixed shapes: a top is a diamond, and a side face has two
vertical edges whose upper edge falls one way on the view's left side and the other way on its right. The view's turn
says which compass side those are (turn 0: left faces south, right faces east; each turn rotates them a quarter).

**Sloped faces (v1.1).** A picture that is not all blocks, a draped hillside or a pitched roof, can say which way each
face really tilts: pass `normals`, one entry per polygon in order, `null` (told by its shape, as above) or the face's
own normal as whole numbers (east, north, up) 10,000 long. `L.light(picture, { turn, sun, normals })`; on the command
line, `--normals NORMALS.json`. The Plat's fine view hands its normals over this way, so the porch lights a slope by its
slope.

**Faces that make their own light (v1.2).** A lit window or a lamp should not darken when the sun goes down. Pass
`emissive`, one `true` or `false` per polygon in order: a `true` face keeps the fill it was given, at noon and at
midnight, while everything around it is relit. It is still read as a face, so a polygon that is no face is refused
either way. You choose which faces glow and paint them; look-light names no colour. `L.light(picture, { turn, sun,
emissive })`; on the command line, `--emissive EMISSIVE.json`.

**Integers only.** The sun's direction comes from a table of sines at whole degrees, interpolated on centidegrees in
integer arithmetic, so the same picture, turn and sun give the same bytes in every engine. It is checked against a
second opinion written with floating-point trigonometry: every channel agrees within 1.

**The light (rough, and meant to be refined).** Sky light is 65% by day and 30% at night; direct light fills the rest
by the cosine to the sun. A low sun warms (less blue, a little less green); after sunset the light cools (less red).
This is the look's light stage at its rough-in; the Plat's look in colour science replaces its insides later.

**What it does not do.** look-light relights an iso-picture by the sun's position; it does NOT draw the lattice
(iso-sink does), frame it (porch does), cast shadows, know the weather or the season beyond the sun's place, or name a
colour.

MIT License. No dependencies. No network, no clock, no randomness.
