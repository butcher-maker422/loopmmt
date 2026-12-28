# nurse-log — the small country on top of a fallen log

Get down on your knees by an old log. One side is damp and mossy, the other's dry and going to red crumbs. Leaves have blown into the dips. Knots stand up out of the soft wood, because a knot is the hardest thing in a tree. And young hemlocks are coming up where the leaves don't lie, standing on ground that's being used up under them.

Give nurse-log a key and how long the log has been down, and it makes that place.

```
echo '{"log": {"key": 7, "long": 6, "years": 45, "left": 280, "softens": 18}}' > log.json
node nurse-log.js show log.json
```

```
."""""""""""""""""""""""""""."""""".."."""""".""
"~""~""."".~...".~"""""""..".""Y""..~"""."Y.""..
i.Y....~..Y.....~O~."......~~O.~."~".~..~~....".
.............".."........."...""......".".."....

" moss   ~ leaves   = bark   - wood   . crumbs   O knot   i seedling   Y a young tree that holds its place
```

Every letter is an eighth of a metre. Ask again with `years` 46 and it's the same log, a year older. Nothing is saved, because the key is enough.

`read` gives the same as one line of JSON, with how high and how damp each square is, and every young tree's kind, age and height.

| In `log` | |
|---|---|
| `key` | any whole number up to 4294967295. Another key is another log |
| `long` | metres, up to 64 |
| `years` | how long it's been down |
| `left` | thousandths of it that are still there. How fast a log goes depends on the tree and the place, so that's yours to say |
| `softens` | years until a seed can get a root into it |
| `damp` | which edge is in the shade, 0 to 3. 0 if you don't say |
| `trees` | the metres where a grown tree already stands on it. Its roots hold the wood up and nothing else comes up there |

In a game, or anything that draws one often:

```js
const N = ForestGifts['nurse-log'];
N.grow(N.RULE, { key: 7, long: 6, years: 45, left: 280, softens: 18 });   // every square as an object; it doesn't check what you hand it
```

`RULE` holds how many knots, how damp moss wants it, which young trees take and how close two can stand. They're our own guesses, made to look like two old logs in Maine. Hand in your own as `rule`.

nurse-log makes up the top of one rotting log, the same every time for the same key and years; it does NOT know how fast a log rots (left is yours), draw a picture, or say what grew on a real one.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_nurse-log.js`.
