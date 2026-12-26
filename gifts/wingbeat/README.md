# wingbeat — how a bird flies, from a scale and a tape measure

Weigh a bird. Measure across its open wings, and the area of them. That's enough to say how often it beats them, how fast it goes when it's in no hurry, and how much room it needs to turn round.

```
echo '{"bird": {"grams": 80, "span": 38, "area": 192}, "hops": [{"far": 12, "at": [0, 250, 500, 1000]}]}' > starling.json
node wingbeat.js read starling.json
```

A starling: 10.6 beats a second, 9.9 metres a second, 20 metres across its circle. The same for a chickadee, a crow or an eagle; only the three numbers change.

That's the speed that costs it least to stay up, a bird pottering about. On its way somewhere it goes faster: starlings have been measured at 15.4 metres a second.

It also flies the bird from one branch to another. It starts from a standstill, gets up to its own speed if there's room, and stops at the other end. Ask where it is at any part of the time.

```js
const w = ForestGifts.wingbeat, s = w.of({ grams: 80, span: 38, area: 192 });
w.hop(s.speed, 12);               // seconds, branch to branch
w.along(s.speed, 12, 0.5);        // how much of the way it's come when half the time is gone
```

How hard it gets going and brakes is yours to say (`push`, metres a second for each second; 8 if you don't).

wingbeat works out how a bird flies along from its weight and its wings; it does NOT draw it, steer it, know the wind, a hummingbird or a duck in a hurry, or say how hard one gets going (push is yours).

The beat is from C. J. Pennycuick, "Wingbeat frequency of birds in steady cruising flight" (1996). The speed is his for the least work each second.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_wingbeat.js`.
