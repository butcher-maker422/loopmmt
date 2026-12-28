# nothing-to-type — is there anywhere on this page a person could type?

"We'll never ask for your password." Anybody can copy a letter that says so. What the copy needs is a page behind its
link with somewhere to type. If you send letters like that, no page of yours may ever have one, and it's easy to add a
box and forget why there wasn't one.

Give it a page. It lists every place a person could type, choose, hand over a file or be asked for a secret, and
everything that could add such a place later: a script, a frame, a handler on a tag. A page with none of them is clear.

```
node nothing-to-type.js look page.html
```

```json
{"asks":[],"clear":true,"elsewhere":[],"ok":true}
```

And one that isn't:

```
printf '<p>Confirm it was you:\n<input type=password>' | node nothing-to-type.js look -
```

```json
{"asks":[{"at":23,"kind":"secret","line":2,"tag":"input"}],"clear":false,"elsewhere":[],"ok":true}
```

Exit 0 when the page is clear, 3 when it isn't, so a test can ask it about every page behind every link you send.

**How we know.** It was held against a real browser on 60,000 made-up broken pages: comments that end early, passwords
spelled in references, boxes inside drawings. The browser never found one it had missed. Where the two differ, this
lists more.

**The edge.** nothing-to-type lists every place on one HTML page where a person could type, choose, hand over a file or be asked for a secret, and everything on it that could add such a place later; it does NOT open the links, frames, scripts or style sheets the page names, run anything, judge what the words ask for, or say that a page is honest.

MIT. One file, no dependencies. `node test_nothing-to-type.js` runs the battery.
