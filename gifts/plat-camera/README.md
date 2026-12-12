# plat-camera

**A photograph of a made world that says where it came from.** Give it the picture iso-sink draws of a lot (its SVG,
exactly as iso-sink writes it) and a stamp: which lot, which moment in the lot's log, the eye the picture was drawn from,
and whose weather it is. It paints the picture at a whole number of pixels per unit, each pixel the colour of the last
face whose inside holds the pixel's centre, and writes a PNG that carries the stamp as text: one quiet line, "Made in The
Plat · lot … · moment … · weather like Maine", and the stamp itself. No stamp, no photo. The same picture and stamp give
the same bytes, so any photograph can be made again from its stamp.

```
node lattice.js fold < acts.jsonl | node iso-sink.js > view.svg      # the picture
node plat-camera.js shoot photo.json --out lot.png                    # {"svg": "<view.svg>", "stamp": {...}}
node plat-camera.js spans photo.json | node ppm-raster.js > lot.ppm   # the same pixels, painted by ppm-raster
```

The stamp is closed: `lot` (letters, digits, `-` and `_`), `log` (a whole number), `eye` (`turn` 0–3, `cut`, `window`,
`scale` 1–16) and `weather` (plain words). There is no field for a place on Earth, and a coordinate pair inside the
words is refused. The PNG holds nothing but its header, the three text records, the pixels and its end: no EXIF, so no
GPS. Pictures are capped at 4,096 pixels a side.

**What it does not do.** plat-camera turns iso-sink's picture into a stamped PNG and carries the stamp it is given; it does NOT draw the lattice, light or shade a scene, trace paths, place a camera in 3D, choose what is photographed, or record where on Earth a lot is.

MIT License. JavaScript, zero dependencies, browser or Node. No network, no randomness, no clock.
