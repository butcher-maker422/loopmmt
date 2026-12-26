# changeover

**Change a file something live is reading, the way you frame a wall.**

A web server reads its settings from a file. A page reads its data from one. You have a new copy, and you want it in there
without breaking whatever is reading the old one.

Most people know half of this: write the new copy beside the old one and rename it into place, so nobody ever sees half a
file. Careful people try the new copy first, somewhere out of the way. Then nearly everybody stops, because it passed.

But it passed somewhere else. Nobody has read it *where it stands*, under its real name, in the folder with the real owner
and the real rules.

A carpenter wouldn't stop there. You frame a wall lying flat on the deck, where you can reach all of it, and measure corner
to corner to see that it's square. You stand it up whole. You brace it. Then you check it's plumb, which you couldn't do
while it was lying down. **The brace comes off after that and not before.** Here the older copy is the brace.

```
$ node changeover.js --reads 'python3 -m json.tool' new.json /srv/site/data.json
the new one is up
```

## The steps

| | |
|---|---|
| **square** | your reader reads the new copy, out of the way. If it can't, nothing is touched |
| **brace** | the older copy is set beside the place, and read back |
| **stand** | the new one goes in, in one rename |
| **plumb** | your reader reads it where it stands. If it can't, the older one goes back, and that's read back too |

If the run is killed halfway, run it again. It finds the brace, asks your reader about whatever is standing, and puts the
older one back if it has to. Then it gets on with what you asked.

## From a shell

`--reads CMD` is your check. It's run with a copy's path as its last argument, and says yes by exiting 0. It's run on the
new copy first, and on the place after.

`--stands CMD` is a different check for the second time. Use it when you can ask whoever really reads the file. For a web
server that might be

```
--reads 'nginx -t -c' --stands 'nginx -s reload && curl -fsS localhost/health #'
```

(The path is always put on the end, and the `#` is for a check that doesn't want it. If your check told a server to reload,
tell it again after a no: the older file is back, and the server doesn't know yet.)

`--wait SECONDS` is how long a check may take before it counts as a no (60). `--json` gives the answer as one line.

| Exit | |
|---|---|
| 0 | the new one is up |
| 1 | it isn't, and what was there before still is |
| 2 | bad usage. Nothing was touched |
| 3 | somebody should look: another program wrote the file meanwhile, or the older one wouldn't go back |

## From JavaScript

```js
const { changeover, place } = require('./changeover.js');
const r = changeover({
  fresh: Buffer.from(JSON.stringify(data)),
  square: () => looksRight(data) || 'a name is missing',
  plumb: () => siteAnswers() || 'the page came back empty',
  hold: place('/srv/site/data.json'),
});
// { up: true, standing: 'new', at: null, why: null, mended: null }
```

A check says yes with `true` and with nothing else, so one that forgets to answer said no. `hold` can be anything that can
`take`, `put` and `clear`: ours does it as another user, because root shouldn't write in a folder a web server owns.

## What you can count on

- If there was an older copy, there's never a moment with nothing there, and never half a file.
- It says *up* only after your reader read the new copy in place, and *the older one stands* only after reading it back.
- The older copy's owner and mode are kept. A link in the place is never followed.

We tried to break those: every step failing, or saying it worked when it hadn't, or being killed there, or another program
writing the file just then, one at a time and two at a time. 11,150 ways, and it kept them.

Three things are yours. Run one at a time for one file. The very first copy ever has no older one behind it, so if that run is
killed there's nothing to mend from. And it does files, not folders.

## Why it was made

We found we'd written it by hand four times. Each had a good part the others were missing: one tried the copy out first, one
put the old one back, one cleaned up after a dead run, one read back what it wrote. None of them did all four.

One file, nothing to install, MIT licensed. `node changeover.js --selftest` runs its own checks.

**Printed edge:** *changeover puts the older copy back, and can't take back what somebody read in between.*
