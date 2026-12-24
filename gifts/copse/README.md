# copse — kinds that stand in groups

Walk into a wood and the trees are not shuffled. Birches stand with birches, and a hemlock is mostly near other hemlocks. Draw a kind for each
place on its own and you get salt and pepper. copse gives you groups.

Hand it places on a grid and a mix of kinds with their shares. It says which kind each place is.

```
echo '{"seed": 7, "size": 6, "stray": 100, "cells": [[0,0],[0,1],[0,2],[9,9]], "mix": [["birch", 3], ["oak", 2]]}' > case.json
node copse.js sort case.json      # {"groups":..., "kinds":["birch", ...], "ok":true, "strays":...}
```

- **size**: how far from one group's middle to the next, in cells. Small for shrubs, large for a hillside.
- **mix**: each kind and its share. The shares are chances, drawn for each group, so a small area can miss a rare kind.
- **stray**: how many places in a thousand go their own way, so groups run into each other.

The same seed gives the same answer for ever, and any part of a grid asked for alone gets the kinds it has in the whole.
It does not know what a kind is: trees, rock, shop fronts, a crowd's shirts.

copse says which kind each place is, so that kinds stand in groups; it does NOT choose the places, set how many of each kind there are exactly, keep two kinds apart, or know what any kind is.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_copse.js`.
