# days-it-falls-on

**Every day a repeating event falls on, and the exact moment each one starts, right through the clocks changing.**

Calendars agree on how to write "every other Thursday" or "the last Friday of the month" down in one line. It looks like
this, and it's the same in every calendar file there is:

```
FREQ=MONTHLY;BYDAY=-1FR
```

This turns the line into days.

```js
const { at } = require('./days-it-falls-on.js');   // in a browser: window.ForestGifts['days-it-falls-on']

at({ starts: '2026-03-07T09:00', rule: 'FREQ=DAILY', zone: 'America/New_York', most: 2 });
// days:    2026-03-07T09:00:00   2026-03-08T09:00:00
// moments: 2026-03-07T14:00:00Z  2026-03-08T13:00:00Z
```

Look at the moments. The clocks went forward that night, so the second one starts 23 hours after the first, and it's
still nine in the morning. Adding 24 hours to the last one is how most calendars get this wrong.

Two hours a year are odd. In the spring one is skipped, so something at 2:30 that night starts at 3:30. In the fall one
comes twice, and it's the first of the two. That's what the calendar standard (RFC 5545) asks for.

`more` says whether there's another after the ones you asked for. A line it can't do is refused by name. It would sooner
say so than give you most of the days.

**What it won't do.** Days-it-falls-on reads repeats by the day, week, month and year; it does NOT do ones by the hour, by the week of the year or by the day of the year, and it says so instead of guessing.

From a terminal: `node days-it-falls-on.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
