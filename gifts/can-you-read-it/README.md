# can-you-read-it

**Every word on a page that's too close in color to what's behind it, as it really looks on the glass.**

Checking two colors against each other is easy, and plenty of things will do it. That isn't where the unreadable words
come from. They come from a decent gray, in a box somebody faded to 60%, on a panel with a tint, on a dark page. Nobody
chose the color that ended up on the glass, so nobody checked it.

This looks at the glass.

```js
const { look } = window.ForestGifts['can-you-read-it'];

look();
// { looked: 212, unsure: 3, poor: [
//   { text: 'Sold out', apart: 1.9, needs: 4.5, at: 'li.item > span.note', many: 14 }, ...
```

Put the script on your page, open the console and type that. Or run it in your browser tests and fail when `poor` isn't
empty. Do check `looked` too: nothing wrong with a page that has no words on it isn't good news.

It goes through every see-through thing a word's inside, finds what's really behind it, and counts words in drawings,
with the ring round them if they've got one. `apart` runs from 1, the same color, to 21, black on white. Small words need
4.5 and big ones 3, which are the usual numbers (WCAG 2.2, level AA).

It leaves out what's hidden or switched off. If you've got something faint on purpose, say why, right on it:
`data-faint="a watermark"`.

**`unsure`** is how many words are over a photograph, a film or a canvas. It can't judge those, so it says how many and
you go and look.

It sees the page as it is this minute. Open the menu and ask again. Switch to dark and ask again.

**What it won't do.** Can-you-read-it goes by color and size; it does NOT judge a word over a photograph (it counts those and says so), and it can't tell you whether the words are any good.

From a terminal: `node can-you-read-it.js at case.json`. It exits 0 with the answer, 1 with the rule the case broke, 2 on bad usage.

MIT. No dependencies.
