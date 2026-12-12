# sun-table — a year of integer sunlight for a latitude

Give it a latitude; it gives back a year of the sun in whole numbers: the sun's height and bearing at every slot of every
day, sunrise, sunset and day length, with polar day and night named. The trig runs once, outside your simulation, on
NOAA's solar equations, and is quantized into a table of integers your sim reads and never recomputes, so two machines
replaying one world agree about dusk to the minute.

- **Integers in, integers out.** Latitude in centidegrees (Portland, Maine is `4366`); altitude and bearing in
  centidegrees; sunrise and sunset in minutes on the lot's own mean solar clock. One quantizer, `floor(x + 0.5)`.
- **Pin it.** `canonical(table)` is one line of JSON; pin its bytes. `check(table)` re-derives it on whatever engine is
  running and names every cell that moved.
- **The day the world reads.** `photoperiod(table, day)` gives sunrise, sunset and day length; `lookup(table, day,
  minute)` gives the sun at that minute and whether it is light.
- **A declared split.** `split(720)` is a "12/12" day: a window centred on noon, for a world that wants a fixed day.
- **Honest accuracy.** Within about four minutes of published almanacs. Good for a world's light; not for navigation.

```
node sun-table.js --lat 4366                     # the whole canonical table (~0.7 MB at the default 10-minute grain)
node sun-table.js --lat 4366 --at 172:725        # one reading: {alt, az, lit, day}
node sun-table.js --split 720                    # a 12/12 window
node sun-table.js --check pinned.json            # SAME, or DRIFT and the cells
node test_sun-table.js                           # the battery
```

In a browser: `window.ForestGifts["sun-table"] = { build, lookup, photoperiod, split, check, checkTable, canonical }`.
In Node: `require("./sun-table.js")`.

**Edge.** sun-table computes the sun's height, bearing, rising, setting and day length for a latitude and a 365-day year
on the lot's mean solar clock and quantizes them to integers; it does NOT know a longitude, a time zone or a leap year,
does NOT model weather, cloud, terrain shading or twilight colour, does NOT map a game calendar onto days of the year
(the tenant does), and does NOT draw.

Method: NOAA Global Monitoring Laboratory, *General Solar Position Calculations*. MIT. Zero dependencies.
