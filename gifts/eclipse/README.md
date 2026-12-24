# eclipse — what nobody can see

A picture painted back to front covers some of itself. Behind every couch there is a coffee table somebody drew, and it costs as much to draw as one
you can see. eclipse finds it.

Hand it the shapes of a picture in the order they are painted. It names the ones that later shapes cover whole. Leave those out and the picture is the same picture.

```
echo '{"shapes": [[[2,2],[6,2],[6,6],[2,6]], [[0,0],[5,0],[5,9],[0,9]], [[5,0],[9,0],[9,9],[5,9]]]}' > case.json
node eclipse.js see case.json      # {"flat":[],"hidden":[0],"loose":[],"ok":true,"part":[],"whole":2}
```

The first shape is under the seam between the other two. Neither covers it alone; together they do.

- **hidden**: later shapes cover it whole. Leave it out.
- **part**: later shapes cover some of it.
- **flat**: it has no area, so there is nothing to see.
- **loose**: it is not a plain convex shape. It is never counted as covering anything, so it can cost you a saving and never a shape.
- **whole**: how many nothing covers at all.

The answer is worked out in exact whole numbers, not in pixels, so it does not depend on the size you show the picture. Points are whole numbers and a
picture can be 7,400 across; that limit is what keeps every step exact. At a size that is no whole multiple, a browser rounds corners to its own grid and can open
a crack a pixel wide where covers meet; on pictures of 3,500 to 4,900 shapes, at 48 sizes, the most we counted was four pixels.

**Before you drop a shape, ask three things.** Is everything over it solid? Can a hand still touch it through what covers it? Will the view turn? Say no, no and no, and it
can go. And measure first: finding hidden shapes costs time too, so it pays where a picture is made once and shown many times.

eclipse says which shapes of a painted picture nobody can see, because shapes painted later cover them whole; it does NOT know what is see-through, what a hand can still reach, or what shows when the picture turns, and a renderer that softens or rounds edges can show a hair of what it names hidden.

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_eclipse.js`.
