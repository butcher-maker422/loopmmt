# look-here-next

**Tells you which explanations still fit what you've seen, and which thing to go check next.**

The car won't start. It could be the battery, the starter or the gas, and there are six things you could go and check. Which
one first?

Tell this what could be wrong and how often each would show each sign.

```js
const { look } = require('./look-here-next.js');

const car = {
  causes: { battery: 6, starter: 1, gas: 2 },                 // how common each one is, next to the others
  clues: {
    'lights are dim':    { odds: { battery: 0.9,  starter: 0.05, gas: 0.05 } },
    'it clicks':         { odds: { battery: 0.5,  starter: 0.7,  gas: 0 } },
    'tank sounds empty': { odds: { battery: 0.05, starter: 0.05, gas: 0.95 }, cost: 3 },
  },
};

look(car).next[0].clue                                        // 'lights are dim'
look({ ...car, seen: { 'lights are dim': false } }).left[0]   // { cause: 'gas', share: 0.55... }
```

So check the lights. They're bright? Now it's most likely gas.

**`seen` is what you've looked at:** `true` it was there, `false` you looked and it wasn't. If you haven't looked, leave it out.
Those are two different things, and mixing them up is how people talk themselves into the wrong answer.

**`next` is where to look,** the best first. `worth` is how much doubt it takes away, `cost` is how much trouble you said it is,
and `ifYes` and `ifNot` are what you'd think after. If they're the same, looking won't change your mind.

**`none` means nothing on your list could have done it.** Then the answer's something you haven't thought of, and it'd rather
tell you that than pick the least bad one. `fits` is a softer warning: when it's tiny, what you're seeing would be strange
whatever happened.

**Where do the chances come from?** Guess. 0.9 for nearly always, 0.5 for half the time, 0.05 for hardly ever. Use 0 and 1 only
for can't and must, since nothing you see later will ever bring a 0 back.

It isn't a doctor. For anything about somebody's health, ask one.

**What it won't do.** Look-here-next is only as good as the chances you give it; it does NOT know about an explanation you left off the list, and it takes clues one at a time, so two that always come together count twice.

From a terminal: `node look-here-next.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
