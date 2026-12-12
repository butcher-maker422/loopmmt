# porch — the Plat's porch: a lot framed from its own eye

**The lot pulled back like a bonsai on its stand, facing the front the player set.** Give it a lot's side and height
band and the side the player chose as its front, and it answers the porch's eye: which way iso-sink should turn the lot
(the front drawn as the near-left face) and a frame where the lot box fills two-thirds of the view. Give it iso-sink's
picture of the lot as well, and it frames the picture: the same lines under the eye's header, so plat-camera can shoot
it as it is.

- **One lot, one eye.** The eye reads only the lot's side and band, never what is built, so the view never jumps as you
  build, and the lot's first morning and today frame from exactly the same eye (then and now).
- **Nothing rides in the frame.** A frame is read by one strict grammar: a header with a whole-number viewBox, cell
  groups, polygons and the close. A line of text, an image, a script, a link, a sound or an animation is no picture,
  so no prompt, badge, counter, modal or sound cue can reach the porch.
- **Whole numbers.** With the box at two-thirds, the eye of a lot of side n banded zMin..zMax is
  `viewBox = [-12n, -2n + 2 zMin - 10 zMax, 24n, 12 (n + zMax - zMin)]`.
- **The camera's eye.** The eye carries plat-camera's stamp fields (`turn`, `cut`, `window`), so the first photograph is
  taken from exactly the eye the porch held.

```
node porch.js eye --side 32 --z -8,24 --front s                     # {"ok":true,"front":"s","turn":0,...}
node iso-sink.js --turn 0 < lot.json | node porch.js frame --side 32 --z -8,24 --front s > porch.svg
node test_porch.js                                                  # the battery
```

In a browser: `window.ForestGifts.porch = { eye, frame, FRONTS, FILL, LIMITS, EDGE }`. In Node: `require("./porch.js")`.

**Edge.** porch frames iso-sink's picture of a lot from the lot's own eye and judges that nothing but the picture is in
it; it does NOT draw the lattice (iso-sink does), decide when the porch rests or wakes (lull does), move the light or
the season, take a photograph (plat-camera does), or drift the view.

MIT. Zero dependencies. No clock, no randomness, no network.
