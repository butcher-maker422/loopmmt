# left-behind

**Tells you who's left out when a route changes: the stops nothing goes to now, and the trips that used to be one ride and aren't.**

Somebody straightens out a bus route, and it's faster for nearly everybody. This finds the rest of them.

Give it the routes as they were and the routes as they are now.

```js
const { changed } = require('./left-behind.js');

changed({
  old: [{ id: '5', stops: ['Mill', 'School', 'Clinic', 'Store'] }],
  now: [{ id: '5', stops: ['Mill', 'Store'] }, { id: '9', stops: ['Store', 'Clinic'] }],
})
// lost:   ['School']
// pieces: [{ route: '5', stops: ['School'], between: ['Mill', 'Clinic'], is: 'middle' }]
// apart:  [{ from: 'Mill', to: 'Clinic', was: '5', rides: 2 }]
// added:  []
```

So nothing goes to the School any more, and getting from the Mill to the Clinic takes two buses where it took one.

- **`lost`** is every stop that had a ride and hasn't now.
- **`pieces`** is the same stops as they sat on the old route. A `middle` has live stops on both sides, so there's probably a way
  round. An `end` is the end of a line that got cut off. `all` is a whole route gone.
- **`apart`** is every two places you could ride between without changing, and can't now. `rides` is how many it takes, and
  `null` means you can't get there at all.
- **`added`** is every stop that's new.

**Want to know who it's better for?** Hand it `now` as `old` and `old` as `now`.

**It doesn't have to be a bus.** An old road and a new one work the same way, or a delivery round, or a railroad that quit. Name
the places along it, in order.

Stops are the same stop when they're spelled the same. Every route's taken to run both ways, and one that ends where it began
is a loop.

**What it won't do.** Left-behind knows what stops are on what route; it does NOT know how often it runs, how far the walk is to the next stop, or who was standing there.

From a terminal: `node left-behind.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
