# phone-canon — one exact form for a phone number

People type a phone number six ways: `(207) 555-0134`, `207 555 0172`, `+12075550148`, `2075550186`,
`+1 (207) 555-0119`. A contacts list that keeps all six can't line them up, and a duplicate finder can't see that
`+1 (207) 555-0119` and `(207) 555-0119` are the same number. phone-canon is that one rule, written once as a pure
function: a number goes in, and out comes the form to store and compare (E.164), the form to show a person, and any
extension.

```
node phone-canon.js canon "+1 (207) 555-0134 x12"
```

```json
{"canonical":"+12075550134;ext=12","display":"(207) 555-0134 ext. 12","e164":"+12075550134","ext":"12","kind":"nanp","ok":true}
```

`e164` is the number to store, compare and dial. `canonical` adds the extension in RFC 3966's spelling. `display`
is how a person writes a US number (or the E.164 string for any other country). `kind` is `nanp` for the US,
Canada and the rest of country code 1, and `intl` for everything else.

**A stream.** One JSON line in (a string, or `{"phone": "..."}`), one answer line out, in order:

```
printf '"207.555.0134"\n{"phone":"+44 20 7946 0958"}\n"555-0134"\n' | node phone-canon.js stream
```

```
{"canonical":"+12075550134","display":"(207) 555-0134","e164":"+12075550134","ext":null,"kind":"nanp","ok":true}
{"canonical":"+442079460958","display":"+442079460958","e164":"+442079460958","ext":null,"kind":"intl","ok":true}
{"ok":false,"reason":"too-short"}
```

**In code** (Node `require`, or `window.ForestGifts['phone-canon']` in a browser): `canon(raw)` gives the answer
above; `key(raw)` gives the canonical form without its `+` when the number is readable, and the raw digits
otherwise, so two spellings of one number share one key (`key('+1 (207) 555-0119') === key('(207) 555-0119')`);
`display(raw)` gives the display, or the raw text trimmed when the number can't be read.

**The rules.** US numbers are 10 digits, or 11 starting with 1, with an area code and exchange that start 2 to 9.
With a leading `+`, any country: 8 to 15 digits. Spaces, dots, dashes, slashes, brackets and the odd Unicode spaces
a copy-paste brings are dropped. Extensions are `x`, `ext`, `ext.`, `extension`, `#` or `;ext=`, then 1 to 6
digits. `canon(canon(x).canonical)` is always the same answer.

**Refuses by name, never guesses:** `not-a-string`, `empty`, `letters` (a vanity number like 1-800-FLOWERS),
`bad-character`, `plus-misplaced`, `too-short` (a seven-digit number has no area code to guess), `too-long`,
`nanp-invalid` (an area code or exchange starting 0 or 1), `ambiguous` (no `+` and 11 digits not starting with 1, or
12 to 15 digits: which country?).
A refused number is yours to keep as typed.

phone-canon writes a phone number in one exact form (E.164) and shows a US number as (207) 555-0134; it does NOT look
a number up, check that it rings, guess a missing area code, group a foreign number by its country's plan, or
rewrite a number it cannot read.

Zero dependencies. Plain JavaScript, Node or a browser. Same input, same bytes, every run. MIT.
Tests: `node test_phone-canon.js`. The numbers in this page and the tests are fictional (555-01xx).
