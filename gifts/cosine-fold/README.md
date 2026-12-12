# cosine-fold

**The discrete cosine transform and its inverse — a fold that refuses to run if it gets its own worked example wrong or cannot undo itself.**

Reads N numbers, one JSON number per line, and writes N cosine weights in the same shape. With `--inverse` it turns them back.

```
printf '%s\n' 52 55 61 66 70 61 64 73 | node cosine-fold.js
node cosine-fold.js --check
```

For smooth data nearly all the weight lands in the first few numbers: on the row above, the first one carries 98.9%.

When the file loads, as a command or as a module, it checks itself once on that row: the sums it ships match the matrix they are checked against, the matrix is orthonormal, forward-then-inverse returns the row, and the energy matches on both sides. It carries the answers for that row, and for a second row that has negative numbers in it, worked apart from the file, and both rows must come out to them. It also carries a known wrong answer — a widely copied form of the formula with the normalising factor on the wrong index — and confirms that form still fails. If any of that goes wrong, every door refuses: the command exits 3 and writes nothing, and `fold`, `forward` and `inverse` throw.

## Limits

- **Accuracy.** Numbers come back to within one part in a billion of the largest input, for rows of up to 50,000 numbers whose largest value is between 1e-290 and about 1e308 ÷ (1.5 × N) in size. That is measured, not proven: on the rows built to be the worst case at 50,000 numbers the error was two parts in a trillion. Longer rows are not measured. Above the size range a sum can overflow; the run is refused (exit 2) and nothing is written.
- **Time.** Grows with the square of the row length: about 1.5 seconds for 10,000 numbers, 6 seconds for 20,000. A million numbers would take hours. This is the definition made runnable, not a fast transform.
- **Memory.** Grows only with the row length (about 50 MB at 20,000 numbers, most of it Node itself).
- **Output.** All of it or none of it. An unknown option, a missing file or an output that cannot be written exits 2 with one line on stderr. If a disk fills or a size limit is hit part-way through writing a file, the part that was written is taken back out and the run exits 2.
- **Node.** The batteries have run on Node 22 only.

Plumb v2, blessed 18 Nov 2026 after a read by a session that wrote none of it. The Blueprint (what this Gift promises and refuses) is kept with the house's design records.
