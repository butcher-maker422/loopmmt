# served-net — who on the lot has power, water, a drain and a line out

A utility on the Plat is a path. Draw a line of cells from a building to a far end — the grid's tie at the lot edge, or
a well, a septic field, a solar array, a wind turbine, a satellite dish on the lot — and the building is served for that
service. Going off the grid is just choosing a different far end.

served-net reads a lot (its lines, its sources and its buildings' footprints) and says:

- which **groups** of buildings are served for each of **power**, **water**, **wastewater** and **communications**, and
  by which sources (a row of attached townhouses is one group, one connection);
- every **network** (each service's lines, four-connected), with the sources and groups it touches, so a line to
  nowhere shows up as a network with no source;
- for each line you gave, its network, and for each building, its group, in your own order, so a lens can paint
  them straight off the answer.

Three rules keep it honest: attached buildings share one connection; a house is not a pipe (service never passes
through it to the line beyond); nothing conducts by being near (a well beside the house with no pipe serves nothing). A
source standing on the footprint, like an array on the roof, serves its own building. A building is one piece: a
footprint whose cells do not all join through shared edges is refused (`building-split`), as the Plat's buildings
always are.

```
node served-net.js net lot.json
# lot.json: {"v": 1, "side": 32, "lines": [[r, c, "water"], ...], "sources": [[r, c, "water", "well"], ...],
#            "buildings": [["farmhouse", [[r, c], ...]], ...]}
```

served-net says which buildings are served for each service, by which sources, through which lines; it does NOT draw
lines (the line tool does), site a source or check its setbacks (utility-sources does), carry capacity or cost, or show
the networks (the inspect lens does).

MIT. Zero dependencies. JavaScript, in a browser or Node. Tests: `node test_served-net.js`.
