# sunward — how much sun each side gets

Walk round a house on a bright day in February. The south side is bare and dripping, and round the back the snow is up to the sill. It is the same air on both
sides. What differs is the sun, and sunward counts it.

Hand it the sun's places through a day and the way each face looks. It answers in **minutes of full sun**: a minute of the sun square on to the face with no
air in the way.

```
echo '{"grain": 60, "days": [[[700,13000],[1500,14500],[2000,16200],[2200,18000],[2000,19800],[1500,21500],[700,23000]]],
 "faces": [[0,-10000,0,-1],[0,0,10000,-1],[0,10000,0,-1]], "lines": []}' > case.json
node sunward.js sun case.json       # {"minutes":[[110],[39],[0]],"ok":true}   the south wall, the flat ground, the north wall
```

Shade counts too. `skyline` takes the ground and what stands on it and finds how high the world rises round every spot, at 36 bearings. Give a face its
skyline and the sun behind the hill, the house or the pine is left out.

```
node sunward.js skyline ground.json   # {"lines":[[36 rises in thousandths, north first, clockwise], ...],"ok":true}
```

- **A face** is `[east, north, up, line]`, 10,000 long: `[0,-10000,0,-1]` looks due south under an open sky; `line` is the place of its skyline in `lines`.
- **The sun's places** are `[height, bearing]` in hundredths of a degree, as the sun-table Gift writes them, `grain` minutes apart.
- **The air** lets three quarters through when the sun stands straight overhead and less as it sinks, 0.75 to the power 1 / sin of its height.
- Whole numbers in and out, so two machines agree to the minute.

**What it is good for.** Which side of the roof sheds its snow first, where the garden goes, which wall grows moss, where a solar panel earns its keep, where the cat sleeps.

For snow: to a degree-day melt, add the minutes a face gets over or under what flat open ground gets, divided by 45, as degrees Celsius on a dry day. That number
is worked from how much ice a minute of sun can melt. With it, a 14-degree north slope in the open lies white eleven days a winter more than a south one. Two plots under the trees at
Hubbard Brook, New Hampshire, one facing each way, have lain thirteen apart over fifty-six years: the same size, and no closer proof than that.

**The edge.** sunward counts the direct sun a face gets in a day, in minutes of full sun, from the way the face looks, the sun's own places and the skyline round it; it does NOT know cloud, the light of the open sky, light thrown back off the ground, or which way the trees have leaves, and its air is one clear day's.

```
node test_sunward.js
```

Air and method: R. Hock, *A distributed temperature-index ice- and snowmelt model including potential direct solar radiation*, Journal of Glaciology 45 (1999).
Hubbard Brook: the snow courses' medians, SC2 (south, 555 m) and SC19 (north, 600 m).

MIT License. No dependencies.
