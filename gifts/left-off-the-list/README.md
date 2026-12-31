# left-off-the-list

**Every file that names a lot of a collection but not all of it, and who it left off.**

A list that's missing half of what it ought to have looks fine. It opens, it's in order, everything on it's right. The
only way to know is to hold it up against the whole collection, and nobody does that twice.

```
$ python3 left-off-the-list.py birds.txt --in site
  whole  index.html · 211
  SHORT  search.json · names 108 of 211, nobody's said why: a-hair-off, address-line, anchor, as-it-was and 99 more
  whole  sitemap.xml · 211
211 in the collection · 3 lists · 1 left somebody off by accident
```

**You don't tell it which files are lists.** It reads everything in the folder, and a file that names a tenth of the
collection is a list. So the one you forgot you had gets found too, and that's usually the one.

**Some lists leave people off on purpose.** Six favourites on a front page, last month's news. Say so, and say why:

```json
{"whole": ["search.json", "sitemap.xml"],
 "partial": {"front.html": "six we picked", "news/*": "as it was that month"},
 "also": ["index"]}
```

**`whole` does one more thing.** A list that's gone empty doesn't look like a list any more. If you've said it has to be
whole, it's told on, and so is one that's vanished.

**If a name's an ordinary word,** say how it's written when it counts: `--as "items/{}/"`. Then it also tells you who's
still listed and isn't in the collection any more.

Run it just before anything's published. It takes about half a second for a site of a few hundred pages.

**What it won't do.** Left-off-the-list knows who a file names; it does NOT know if what it says about them is right, or see a list that names fewer than --at-least unless the sheet says it's one.

From a terminal: `python3 left-off-the-list.py NAMES [--in FOLDER] [--as "items/{}/"] [--at-least N] [--sheet SHEET.json] [--skip GLOB] [--json]`. A line for each list and a count, or one JSON answer with `--json`. Exit 0 no list leaves anybody off by accident, 3 one does, 2 it was asked wrongly.

MIT. No dependencies.
