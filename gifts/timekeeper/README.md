# timekeeper — whose time is it, and what stops it?

A dependency-free, deterministic reducer for elapsed time. You say whose time a count is. What stops it follows from that.

| Whose | Counts | Stopped by |
|---|---|---|
| `person` | time somebody spends on something | paused, away, covered, busy, quiet, asleep |
| `shared` | time two or more people are in together | agreed |
| `world` | time in a made place | paused, away, covered, busy, asleep |
| `day` | the day outside | nothing |
| `machine` | a wait, a save or a heartbeat nobody is shown | nothing |

- **Stops are a set.** Pause, open Settings, close Settings: it's still paused. It runs again when every reason is gone.
- **Report everything.** A reason that doesn't stop this kind changes nothing, so you never have to ask whether it matters. A
  misspelt one is refused by name.
- **A shut lid.** Set `sleptTicks`, send a `beat` every tick or so, and a gap that long isn't counted.
- **Any speed.** `pace` takes a whole percent and counts from now on. Parts of a tick are kept, so small steps never drift.
- **Time is a tick you supply.** It never reads a clock, and the same log gives the same answer every time.

```js
var T = require("./timekeeper.js");              // in a browser: window.ForestGifts.timekeeper
var cfg = { whose: "person" };                   // ticks are seconds here
var s = T.state0(0);
s = T.step(s, { t: 60, type: "stop", payload: { why: "busy" } }, cfg).state;    // Settings opened
s = T.step(s, { t: 180, type: "go", payload: { why: "busy" } }, cfg).state;     // and closed
T.read(s, 185, cfg);                             // { ran: 65, running: true, held: [], reject: null }

T.runs("shared", ["away"]);                      // true: for an app that keeps its own record of the time
```

```
node timekeeper.js --whose person --slept 10 --at 200 < events.jsonl     # one JSON line an event, the render, the count at 200
node timekeeper.js --kinds
node timekeeper.js --help
node test_timekeeper.js                                                  # the battery
```

It folds the stream [input-event-router](../input-event-router/) emits (`{seq, t, type, payload}`), and
[lull](../lull/) can tell it when nobody has touched anything for a while: that's the reason `quiet`.

**Edge.** timekeeper counts elapsed ticks from a typed event stream and says what stopped the count; it does NOT read a clock
or schedule a timer, does NOT decide whether anybody is there (you tell it), does NOT draw or format a time, and does NOT keep
a history of the stops.

MIT. Zero dependencies.
