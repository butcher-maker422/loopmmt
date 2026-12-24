# place-pack

A place's land-use rules as bounded data on a general engine. **Zero dependencies. MIT.**

A place pack is the numbers a place's districts set (lot area, frontage, setback, height, non-vegetated cover), the
sources those numbers were read from with the date each was last amended, the date the pack was read against the law,
the board's variance switches, the latitude band and the place's words. The engine declares the wire every pack speaks:
the facts a rule may turn on (`use`, `water`, `shore`, `adjoins`) and the words a pack must supply. A pack loads only
when it is bounded and complete for what it declares: every rule's rows cover every combination of the facts they name.

Then `check` holds a lot to its district, one finding per rule with the numbers; a denial says which rule failed and by
how much. A rule the pack did not read, or a fact the lot does not give, is **cant-tell**, never a guess. `capacity`
counts how many minimum lots a lot's area and frontage hold, which binds, and the district's critical depth (minimum
area over minimum frontage: deeper than that, frontage runs out first). `stamp` prints the line every screen showing a
pack's rules carries: the banner, the date read, and each source with its amendment date.

A pack may also carry a **siting** section: where a utility source may stand (a septic field 100 ft from a private
well, 10 ft from the property line). place-pack checks the section is whole and prints its date in the stamp; the
[utility-sources](../utility-sources/) gift reads it and sites every source on a lot. The Maine pack (version 3)
carries Chapter 241's setbacks for a septic disposal field.

A pack may also carry a **runoff** section (v1.4): for each kind of ground, the rational method's runoff coefficient
(hundredths) and Kirpich's cover factor (tenths), each naming its source, which is exactly the cover table the
[commission-predicates](../commission-predicates/) gift judges a peak goal with (`runoffCovers(pack)` gives it as
`{kind: {c, k}}`). The Maine pack (version 4) carries lawns, bare sandy ground, asphalt, concrete, walks and roofs,
the coefficients from TxDOT's Table 4-10 (the top of each range) and the factors from Kirpich's usual adjustments; no
source names a factor for roofs, so the roof's says it is a pencil.

A runoff cover may also name its **curve number's row** (v1.5): `cn_cover` (a TR-55 cover, such as `open-space-good`
or `impervious`), `cn_group` (the hydrologic soil group, A to D) and `cn_source`, which the
[curve-number](../curve-number/) gift reads to turn a storm into runoff (`curveCovers(pack)` gives
`{kind: {cover, group}}`). The Maine pack (version 5) names one for every cover: lawns as open space in good condition
(heavy till C, sandy B), bare sandy ground as newly graded (B), paving, walks and roofs as impervious; the soil groups
are pencils. Version 6 adds `rock`: surface rock, impervious, its runoff coefficient and Kirpich factor both pencils.

A pack may say how deep the ground freezes (v1.6): `frost` is exactly `{basis, cite, depth_in, read}`, whole inches, on a
building department's posted entry or a person's word; `frostDepth(pack)` gives it, or null when nobody has read it.
Version 7 of the Maine pack says 60 inches, stated.

A pack may say which way the rock under the place runs (v1.7): `rock` is exactly `{basis, cite, dip, read, strike, toward}`,
whole degrees and a compass word, on a published map or a person's word; `rockGrain(pack)` gives it, or null when nobody has
read it. Version 8 of the Maine pack carries Casco Bay's, and one more cover, `lawn-thin`: lawn with less than 50 cm of soil
over rock, which sheds rain like soil group D.

A pack may say when its trees leaf out, turn and drop (v1.8): `trees` is exactly `{cite, read, species}`, and each species has a
name and four stages of its year (`open`, `grown`, `turned`, `fallen`), each the mean day in tenths, how far the years stray from
it, and how many years were watched. `treeDates(pack)` gives it, or null when nobody has read it. Version 10 of the Maine pack
carries eight, from Harvard Forest's record since 1990: red maple turns first, red oak and beech last.

```
node place-pack.js load packs/maine-v1.json
node place-pack.js check packs/maine-v1.json case.json      # case: {"district": "sz-lr", "lot": {...}}
node place-pack.js capacity packs/maine-v1.json case.json
node place-pack.js stamp packs/maine-v1.json
```

## The Maine pack (read 20 Nov 2026)

`packs/maine-v1.json` is **a model of Maine law, not the law**. It carries the seven shoreland districts of DEP
Chapter 1000 (06-096 C.M.R. ch. 1000, sec. 15(A)-(B), as amended 26 Jan 2015: the minimum lots by use and water, the
100/75-foot setbacks with the General Development I, Commercial Fisheries/Maritime and Resource Protection exceptions,
the 35-foot cap, the 20%/70% non-vegetated cover) and a representative handful of inland districts from two real town
ordinances: Durham's Rural Residential and Agricultural district (Land Use Ordinance Article 4, amended 6 Apr 2024) and
four Cumberland districts (lots not served by sewer, amended 10 Jul 2023), whose height and cover the pack did not read
and marks `unread`. It is not every town; a town may be stricter than Chapter 1000, never looser.

## The edge

place-pack loads a place's rules as data and checks a lot against its district's numbers; it does NOT decide a
variance, draw a map, read an ordinance, know which district a lot is in, or claim to be the law.

## Tests

`node test_place-pack.js` — 98 tests. Plumb: `plumb/` (a Python rebuild of the contract, 103 pinned cases plus P4,
conformance 104/104, fuzz 3,000 SAME). Mutation: `place-pack.kill-sheet.json`, 70/70.
