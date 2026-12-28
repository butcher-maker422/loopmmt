# saves-in-a-box

**Somewhere for a game in a sealed frame to save, without letting it out of the frame.**

You want to show a game somebody else wrote. You put it in a frame, and you seal the frame, so it can't read your page or
anybody's cookies. Good.

Then it won't start. The first thing it does is look for its saved game, and in a sealed frame the browser throws an error at
the very word `localStorage`. The usual cure is to add `allow-same-origin`, and that takes the seal off.

This is the other cure.

**In the game's page, before anything else:**

```html
<script src="saves-in-a-box.js"></script>
<script>ForestGifts['saves-in-a-box'].inside(window)</script>
```

Now `localStorage` works. The game doesn't have to change.

**In your page:**

```js
const box = ForestGifts['saves-in-a-box'].outside({
  frame: document.querySelector('iframe'),      // sandbox="allow-scripts", and no src yet
  src: 'game.html',
  store: { all: () => load('chess'), set: (name, words) => save('chess', name, words), drop: (name) => lose('chess', name) },
  most: 100000,                                 // letters
});
await box.open();
```

`store` is wherever you keep things. Give each game its own.

What comes out of the frame is only believed so far: from that frame, a word it knows, text, and not too much. Everything
else is dropped. When there's no room the game gets the error a browser gives, and you hear `full`.

**Don't add `allow-same-origin`.** With it the game's on your side of the wall, and none of this is keeping it in.

**What it won't do.** Saves-in-a-box carries what a sealed page wants kept, and no more; it does NOT seal the frame (your `sandbox` does that) or read what's in a save.

From a terminal: `node saves-in-a-box.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
