# inspect-lens

**Where did the water go, and is that the truth?** Give it a lot's ground and the router's settled answer for one
lot-day (flow-route's `trace` output). It checks that answer against every law it can be held to — water in is water
held plus water out, every lake holds exactly its stock at its level, every depth agrees with its lake, the trace's
ticks run in order and balance, every lake is at rest (no lower dry neighbour, off the edge, no other lake beside it) and
every hollow holds what its pits netted — and only then reads it into layers: standing water, the water that ran over each dry
cell as a tone, the lakes, the hollows that filled and where they spilled, the places water left the lot, and (given
the brook's fold) what the water did at an equal fork. An answer that breaks a law draws nothing; you get the law's name.

```
node inspect-lens.js lens case.json          # the layers as canonical JSON (--hash for its sha256)
node inspect-lens.js map case.json           # the water layer: . dry, 1-9 passing tone, ~ standing water
python3 flow-route.py trace lot.json         # where a settled answer comes from
```

`case.json` is `{"heights": [[...]], "settled": <flow-route trace answer>, "brook": {...}?, "tones": [1, 2, 4, ...]?}`.
Tones are a scale from 1, at most nine steps; a cell's tone is how many steps its passing water reaches, so a light
rain draws faint and a storm's channels draw plain.

```
11111
1~3~1
12121
12121
```

`diff(a, b)` lists the cells where two water layers disagree — the check that a renderer drew what the lens reads.

**The utilities, too: why doesn't the water flow?** Give it a lot and served-net's answer for it. For each of power,
water, wastewater and communications it draws every line cell by its network (lit when the network reaches a source, dark
when it is a line to nowhere), every source (lit, or loose when it touches nothing), and every building group (served or
not, and by which sources). It first checks the answer against nine laws that fix every field of it from the lot, so
what it draws is served-net's own answer; a lot served-net would refuse is refused with served-net's reason.

```
node inspect-lens.js utilities case.json     # the layers per service as canonical JSON (--hash for its sha256)
node inspect-lens.js umap case.json water    # one service as text
node served-net.js net lot.json              # where the answer comes from
```

`case.json` here is `{"lot": <served-net lot>, "answer": <served-net answer>}`. The text map: `=` a lit line, `-` a dark
line, `B` a served building, `b` an unserved one, `*` a lit source, `o` a loose one, `.` nothing.

```
.........o......      a stray well, loose
............bb..
............bb..
-----...........      the main stops short of the row: a line to nowhere
..bbb...........      the townhouse row, unserved for water
..bbb...........
```

## Siting (v1.5)

Where a well, a septic field or a generator stands has rules (a septic field 100 ft from a well). The
[utility-sources](../utility-sources/) gift answers them for a lot; the lens draws that answer. It checks every finding
against the lot at the threshold the answer states — every breach it draws is real, none is missing, the nearest gap is
the least, every "can't tell" reason is there exactly when the lot gives it — and draws each source by its verdict and
the cells of whatever is too close.

```
node inspect-lens.js siting case.json      # canonical JSON
node inspect-lens.js smap case.json        # the text map
```

`case.json` is `{"lot": <the lot>, "answer": <utility-sources answer>}`. The text map: `X` a source that breaks a rule,
`?` one that can't tell, `o` one that passes, `u` one no rule reads, `!` a cell of something too close (a well the field
breaks draws as `!`, not as its own letter), `b` a building, `-` a line, `.` nothing.

```
..........!!..........      the farmhouse, under 5 ft from the field: too close
..........!!..........
......................
........X.....---!....      the septic field breaks; the well 8 cells off is what breaks it
```

The lens holds no siting table: which rule a threshold came from is the answer's to say.

**What it does not do.** inspect-lens reads one settled lot-day of water into the lens's layers and draws only what checks out; it does NOT route water, decide what a fork should do, suggest a fix, count anything wrong, or draw pixels.
inspect-lens's utilities verb reads served-net's answer for one lot into a layer per service and draws only what checks out; it does NOT decide what is served (served-net does), draw a line, site a source, suggest a fix, count anything wrong, or draw pixels.
inspect-lens's siting verb reads utility-sources' answer for one lot and draws only what checks out; it does NOT site a source (utility-sources does), read a pack's rules, suggest a fix, count anything wrong, or draw pixels.

MIT License. JavaScript, zero dependencies, browser or Node. No network, no randomness, no clock.
