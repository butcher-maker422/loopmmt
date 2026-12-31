# missing-from

**Tells you which place each thing you built was taken from, and how big a hole that left.**

Whatever's built in one place is missing from another. There's a barn, so somewhere there's a hole.

Give this what was built, in the order it was built, and the places the stone or gravel or wood could have come from. It
says where every load came from and how big a hole it left.

```js
const { trace } = require('./missing-from.js');

trace({
  needs: [{ id: 'cellar', of: 'stone', much: 30, at: [0, 0] }],
  sources: [{ id: 'ledge', of: 'stone', has: 20, at: [3, 4] }, { id: 'hill', of: 'stone', has: 50, at: [0, 9] }],
})
// took:  [{ need: 'cellar', from: 'ledge', out: 20, good: 20, cost: 5 }, { need: 'cellar', from: 'hill', out: 10, good: 10, cost: 9 }]
// holes: [{ id: 'ledge', of: 'stone', out: 20, left: 0, waste: 0, for: ['cellar'] }, { id: 'hill', ... left: 40 }]
// short: []     hauled: 190
```

**It always adds up.** What came out of a hole is what was carried off and what was wasted, and what's left is the rest.

**You can also tell it:**

- `dig`, on a source: how hard it is to get at, in the same units as distance. It'll go a little farther for easy digging.
- `waste: { stone: 0.3 }`: three tenths of the stone breaks and stays there, so the hole's bigger than the barn.
- `opened: 0.25`: a hole that's already open is a quarter the trouble, so people go back to the same one.
- `most: 40`: the most it's worth. Past that it's bought or done without, and `short` says how much.
- `far`: your own distances, a row for each thing built and a number for each source. `null` means there's no way there.

**It isn't only stone.** An order and three warehouses works the same way, or a sandwich and the shelves in a fridge.

**Order matters.** Whoever builds first gets the near ones.

**What it won't do.** Missing-from sends each thing in turn to whatever's cheapest right then, the way a person would; it does NOT find the plan that's cheapest for everybody.

From a terminal: `node missing-from.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
