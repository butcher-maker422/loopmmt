# which-side

**Tells you which shape on a map a spot is in, how far off the line is, and when that's too close to say.**

Is the house in the flood zone?

Most programs that answer that say yes or no, and they say it just as firmly two feet from the line as two miles from it. But
somebody drew that line. If they could be off by forty feet and you're standing six feet away, nobody knows which side you're
on, and that's the answer you ought to get.

```js
const { open } = require('./which-side.js');
const map = open(geojson, { name: 'zone' });

map.at([-30.44, 12.24], 25)
// { in: ['low'], edge: 1661.6, way: 'northeast', to: [...], sure: true, maybe: [] }

map.at([-30.44, 12.24], 2500)
// { in: ['low'], edge: 1661.6, way: 'northeast', to: [...], sure: false, maybe: ['low', 'high'] }
```

The second number is how far out the map could be, in meters. **When it says `sure`, no spot that near you has a different
answer.** When it doesn't, `maybe` lists the shapes it could be wrong about. Leave the number out and `sure` is `null`,
since nobody's told it how good the map is.

**Nothing there?** `in` is an empty list. That means nothing on this map covers the spot. It doesn't mean nothing's there.

**Right on the line?** You'll be put in one of the two neighbors, never both, never neither. And it's never sure.

**How far to the nearest one?** `map.nearest([lon, lat], 'high')` gives how far, which way, and the spot on its line.

**Not a map of the earth?** A game, a floor plan or a page works with `{ flat: true }`. Then it's all in your map's own units,
and up is north.

**Where you're asking about stays with you.** It reads your file and opens no connection, so nobody learns which house it was.
The answer gives it away, though: how far and which way from a spot on a line is as good as the address. Keep it the same way.

It takes any GeoJSON: `Polygon`, `MultiPolygon`, holes, islands in holes, a whole collection. A pin or a line has no inside, so
those are left out, and `map.skipped` says how many. Longitude comes first, the way GeoJSON has it.

**How good are its meters?** Within one in a kilometer, up to 80 degrees north or south. Far away it gets looser: at 100
kilometers, up to about half a kilometer out. It won't work nearer a pole than 85 degrees.

**What it won't do.** Which-side says what the map you gave it says about a spot; it does NOT know how good the map is, and it's never a survey.

From a terminal: `echo "LON LAT" | node which-side.js MAP.geojson`. The spot comes in on its own, so it never lands in your shell's history. `--off 25` is how many meters the map could be out. `--name KEY` is what your map calls each shape by. `--nearest NAME` asks how far the nearest one of those is. `--flat` is for a map that isn't of the earth. One line of JSON. Exit 0 answered, 3 too close to say or there isn't one, 2 the map or the spot can't be used.

MIT. No dependencies.
