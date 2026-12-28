# The Dry Dock

A 3D dawn harbour sluice puzzle, built with Three.js. Work the
sluices to level the stone chambers — the cargo barge only
crosses between equal water — and float her out through the sea
gate before the tide window closes.

**Play:** https://namdev-muse.github.io/dry-dock/

![The Dry Dock menu over the dawn harbour](docs/screenshots/menu-1280x720.png)

## How to play

One verb: **work the sluices**. Every stone chamber holds water
at a level from **0 to 3** — read it off the water's height and
the gauge pips on its post. Click a chamber to choose it, then
**E** raises its water and **Q** lowers it (or use the sluice
wheels in the harbour ledger), one turn per notch.

The **barge** crosses between two chambers only when their
levels are **equal**. The gate between unequal water holds, and
the ledger names the difference for free — no turn is spent on a
refusal. Move her with the **arrow keys**, the compass, or a
click on a neighbouring chamber (Shift-click always just chooses
a chamber). A chamber you have paid to level stays levelled, so
levelling a whole corridor once beats chasing each gate.

Reach the **sea gate** before the tide window closes. Rank
**S/A/B** is graded on turns against par, the solver's shortest
winning line. **R** works the dock anew, **P** pauses, **M**
mutes, **.** waits a turn.

![Dock I — The First Sluice](docs/screenshots/dock1-1280x720.png)

## The docks

Twelve docks stand in the ledger, each solver-certified, paced
as a sawtooth — rests before the climbs, the whole harbour last:

| Dock | Name | Par | Tide window |
|---|---|---|---|
| I | The First Sluice | 10 | 18 |
| II | The Two Basins | 15 | 24 |
| III | The Long Pound | 17 | 27 |
| IV | The Resting Pound | 14 | 22 |
| V | The Drowned Stair | 20 | 30 |
| VI | The Keeper's Braid | 25 | 36 |
| VII | The Tide Gauge | 20 | 30 |
| VIII | The Cracked Pound | 24 | 35 |
| IX | The Silted Reach | 27 | 39 |
| X | The Three Rules | 30 | 43 |
| XI | The Keeper's Ledger | 28 | 40 |
| XII | The Last Tide | 35 | 50 |

Three harbour rules
are already drawn in the stone — a marked tide gauge at the sea
gate with its brass float, a cracked chamber wall weeping into a
puddle, a mound of silt — and will unseal one at a
time in later docks: the **tide** forcing the gate chamber's
level on its own schedule, a **leak** draining a chamber turn by
turn, and **silt** that must be cleared before a chamber will
rise.

![Dock VI — The Keeper's Braid, mid-line](docs/screenshots/dock6-mid-1280x720.png)

The sea gate is ringed in cream with rust chevrons streaming out
through the arch, so the way home reads from anywhere in the
dock.

## About the build

- Pure deterministic sim in `physics.js` (no DOM, no randomness):
  sluices, equal-level gates, named free denials, tide window,
  ranks, and the three depth systems bound behind per-dock rules
  flags, sealed until their teaching docks.
- Pars are exact: a Dijkstra solver over chamber + crossing
  level, cross-checked against brute-force BFS over the full sim
  state and replayed through the real sim in `tests/bot.js`.
  Random, no-input, greedy move-only, sluice-spam,
  raise-to-3-and-charge and lower-to-0-and-charge bots all lose
  every dock.
- Three.js 0.160.0 (pinned, unpkg import map), no build step,
  ACES tone mapping, soft shadows, DPR capped at 2, desktop-first.
- Custom-authored harbour-ledger UI: cream ledger paper,
  rope-rule borders, rust-red seals, serif display type. Dawn
  stone-and-teal palette throughout.

## Run locally

```sh
python3 -m http.server 8995
# open http://127.0.0.1:8995/
npm test              # smoke + bot gates + tail check
npm run render-check  # headless browser check
npm run screenshots   # regenerate docs/screenshots
```

## License

MIT — see [LICENSE](LICENSE).
