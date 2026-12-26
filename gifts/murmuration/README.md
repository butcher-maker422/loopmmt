# murmuration — a flock whose shape nobody wrote

On a winter evening some hundreds of starlings come in to sleep, and before they go down they fly over the place as one thing. Nobody leads it. Each one minds the six or seven nearest it, and the
sheets, the ropes and the turns that run through it come out of that.

Say what one bird minds, how many there are and where home is. murmuration flies them.

```
node murmuration.js starling > one.json                                   # a starling over its roost, to start from
node -e 'const c=JSON.parse(require("fs").readFileSync("one.json"));Object.assign(c,{seed:7,n:300,steps:400});console.log(JSON.stringify(c))' > case.json
node murmuration.js fly case.json                                         # where all 300 are, twenty seconds later
```

In a page or a game, step it yourself, twenty steps to the second:

```js
const flock = ForestGifts.murmuration.open({ seed: 7, n: 300, steps: 0, bird: ForestGifts.murmuration.STARLING.bird, home: ForestGifts.murmuration.STARLING.home });
flock.step();                     // flock.p holds x, y and up in metres for each bird, one after another; flock.v how fast it's going
```

What one bird minds:

- **minds**: how many others, by count. Close together or strung out it's the same number, so the flock holds when it stretches.
- **off, touch, soft**: how hard it keeps off the near ones, how near is touching, and how quickly it stops caring farther out.
- **in, along, blind**: how hard it keeps in, how hard it goes the way they're going, and how much it can't see behind it.
- **lean, rolls_in, rolls_out**: a bird turns by leaning. It leans when they lean, which is how a turn runs through a whole flock.
- **speed, eases, glide, fidget**: how fast it likes to go, how soon it gets back to that, how well it glides, and a little of its own mind.

And home: **across**, how far out it goes before turning back, **holds**, how hard it turns, **level**, how well it keeps its height.

`measure(p, v, reach)` tells you the flock the way people measure real ones: how far apart, how long, wide and thick, how much it's all going one way. Three hundred of the starling here come out
0.78 m apart, 5.6 m thick and 5.6 times as long as that, inside what was filmed over Rome. They're 2.1 times as wide as they're thick, and the real ones were 2.4 to 3.6.

The same case gives the same flock on every machine, to the last bit.

murmuration flies a flock whose shape nobody wrote, each bird minding the few nearest it; it does NOT draw it, know a hawk, a tree or the wind, or keep the flock's long side where it was through a turn, as real starlings do.

The rules are from Hildenbrandt, Carere and Hemelrijk, "Self-organized aerial displays of thousands of starlings: a model" (2010). The measurements are from Ballerini and others, "Empirical investigation
of starling flocks" (2008).

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_murmuration.js`.
