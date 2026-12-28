# The Dry Dock — devlog

## v0.5.0 — M5: PEAK graphics + legibility pass (2026-12-28)

- **Legibility first** (the M4 live NO-GO): every chamber now
  carries a level-numeral badge over its gauge post, four
  unmistakable water colours, and a foam edge riding the
  surface. Neighbouring chambers frame cream when equal to
  the barge (crossable) and rust when the gate would hold —
  preview before commit, never an oracle. Leak/silt/tide
  chambers carry floating harbour badges (droplet / mound /
  anchor) plus pulsing rings; silt mounds are bigger and
  sand-coloured against the teal.
- **Hero + world**: barge scaled up with a taller mast,
  rust pennant, bigger lantern and cream waterline stripe;
  dawn sun moved south-east so warehouse fronts (now varied
  brick/ochre/slate with cornices, doors, chimneys) read lit
  instead of black slabs; gradient sky dome, far headlands,
  lighter quay with plank walkway and foreground cargo;
  steeper play camera so the board, not the apron, fills
  the frame. Sluice wheels shrunk and iron-rimmed so forty
  red wheels stop shouting over the water.
- **Menu/HUD**: gradient title treatment, glowing primary
  action, focus rings, larger turn stamp, sea-gate pill on
  its own ledger row.

## v0.4.0 — M4: the depth unsealed (2026-12-28)

- **Tide VII, leak VIII, silt IX, all three X–XII.** The tells
  drawn since M1 now bind: the tide forces the sea-gate chamber
  to its gauge mark every 5 turns, the cracked chamber drains
  every 3, and raising a silted chamber spends a turn clearing
  the mound (which now visibly vanishes). Ledger chips went
  live with forecasts ("tide → level 3 in 2", "leak drains in
  1", mound count); system events append to the readout with
  floaters at the gate/crack/mound, and choosing a system
  chamber names its schedule. No oracle: schedules are public,
  the line is still the player's.
- **Pars re-certified under binding rules**: VII 21, VIII 25,
  IX 28, X 32, XI 30, XII 38 (windows unchanged). Timing breaks
  the simple-path solver, so `solve()` falls back to A* over the
  full state — position + levels + silt + system phase (lcm of
  the tide cycle and leak period; the M1 phase key missed the
  tide cycle length) — with an admissible heuristic: the sealed
  Dijkstra distance with every system assumed to help for free.
  That took Dock XII from out-of-memory to ~38s. Sluice pruning
  (own + neighbours, toward held levels) re-examined for the
  systems and cross-checked against unrestricted brute-force
  BFS on generated binding docks.
- **Ablation**: the sealed-game line replayed under binding
  rules fails all of VII–XII; switching the teaching system
  off drops par by 1 on each of VII/VIII/IX, leak and silt each
  carry 2 turns of Dock X and 1 of Dock XI. Tell placement was
  retuned so each system bites (leak crack moved onto the
  north row at [4,1]/3, silt mounds onto the raised spine).
- Tests: smoke 91, bot 166 (ablation + binding brute-force
  cross-check added), tail-check 38, render-check with live-chip
  and Dock VII solver-win checks.

## v0.3.0 — M3: twelve docks, sea-gate marker (2026-12-28)

- **Sea-gate chamber marker** (M2 Dock V live NO-GO fix): the
  exit direction was illegible in the gate pocket, so the gate
  chamber now carries a pulsing cream-and-rust ring, rust
  chevrons streaming east through the arch, a pale channel
  strip on the water, and a rust seal pill in the ledger
  ("⚓ sea gate · level N"). Held still under reduced flash.
- **Docks VII–XII open** (systems still sealed), sawtooth:
  VII The Tide Gauge par 20 / window 30 (rest after the Braid),
  VIII The Cracked Pound 24 / 35, IX The Silted Reach 27 / 39,
  X The Three Rules 30 / 43, XI The Keeper's Ledger 28 / 40
  (rest), XII The Last Tide 35 / 50 (spike). Layouts varied per
  dock; leak/silt tell cells sit on each dock's solver route so
  M4 unsealing binds where the player actually rows. Pars exact
  by Dijkstra, replayed through the sim; all bot gates extended
  to twelve docks.
- Tests: smoke 89, bot 146, tail-check 38, render-check with
  dock XII deep link + solver-line win and gate-label check.

## v0.2.0 — M2: six docks, sawtooth pacing (2026-12-28)

- **Docks IV–VI open**, solver-certified, sawtooth after the
  Long Pound: IV The Resting Pound par 14 / window 22 (a quiet
  ring — pick the arm whose water already agrees with you),
  V The Drowned Stair par 20 / 30 (the high stair is a trap;
  drop to the low pound first), VI The Keeper's Braid par 25 /
  36 (three pounds braided; level a crossing once, spend it
  twice). Pars exact by the same Dijkstra, replayed through the
  sim; bot gates extended to all six docks plus a new
  lower-to-0-and-charge mirror bot — random 0/300, no-input,
  greedy, sluice-spam and both chargers lose every dock.
- **Depth tells drawn louder** (still sealed): the tide gauge is
  marked with four level bands in the water colours, rust ticks
  and a brass float riding the gate chamber's water; the leak
  crack weeps an animated drip stream into a rippling puddle
  with a damp stain; silt mounds are bigger over a wet disc.
  A rust pennant flutters over the sea-gate arch so the way out
  reads from anywhere (live-playtest note from M1).
- Turn-stamp badge un-clipped from the ledger edge.
- Tests: smoke 62, bot 74, tail-check 38, render-check with
  dock VI deep link + solver-line win.

## v0.1.0 — M1 core (2026-12-28, prebuilt locally by the chain)

The seventy-second game, and the second 3D game of its loop.
Dawn stone dry-dock identity: slate stone chambers, teal water,
rust-red cargo barge, cream harbour-ledger UI with rope-rule
borders and serif display type.

- **One verb: work the sluices.** Each chamber holds water at
  level 0–3 (water height, colour depth and gauge pips all read
  it). Click a chamber to choose it; **E/Q** (or the ledger
  sluice wheels, **+/−**) raise/lower it one turn per notch,
  clamped 0–3 with named free denials at the limits. The barge
  crosses between adjacent chambers only at **equal levels** —
  unequal water is a named, free denial ("the gate holds: levels
  differ 2 to 1") and the clicked chamber stays chosen so the
  fix is one keypress away. Win: reach the sea gate before the
  tide window (turn limit) closes. Rank S/A/B vs solver par.
  R restart, P pause, M mute, `.` wait, arrow keys / compass /
  click to move, Shift-click to choose without moving.
- **3 solver-certified docks:** I The First Sluice par 10 /
  window 18, II The Two Basins par 15 / 24, III The Long Pound
  par 17 / 27. Par is exact by Dijkstra over (chamber, crossing
  level) — in the sealed game a shortest line is a simple path
  with a level profile — cross-checked against brute-force BFS
  over the full sim state (Dock I own+neighbour sluices; 12
  generated small docks unrestricted) and replayed through the
  real sim. Full-state A* over position + levels vector is kept
  in `solve()` for when the depth systems bind and timing breaks
  the simple-path argument.
- **Bot gates:** random (0/300 wins per dock), no-input, greedy
  move-toward-exit-only, sluice-spam and raise-to-3-and-charge
  bots all lose all three docks.
- **Depth systems bound + smoke-tested in the sim, sealed in the
  UI** as `?` chips with tells drawn (tide gauge at the sea
  gate, cracked leaking chamber with puddle, silt mounds):
  tide forces the gate chamber's level on a schedule, leak
  drains a marked chamber every N turns, silt makes the first
  raise clear silt instead of lifting water. They unseal one at
  a time at M4 (VII/VIII/IX, combined X–XII).
- Harbour-ledger menu over the live animated dock (gulls, chimney
  smoke, drifting dawn clouds, lamp glow, lighthouse), 12 ledger
  cards (I–III open, IV–XII sealed), how/settings/pause/end
  overlays, splash particles and spinning sluice wheels, Web
  Audio blips and splashes, `?level=N&unlock=1` deep link for
  playtests (not in player UI).
- Tests green locally: smoke 48, bot 35, tail-check, render-check
  37 (headless, incl. portrait + ultrawide, zero console errors),
  16 screenshots captured and eye-checked. Three.js 0.160.0 via
  unpkg import map (jsdelivr bot-walls this network), ACES +
  soft shadows, DPR cap 2, desktop-first.

Next: M2 expands to 6 docks; the first milestone run creates the
repo, enables Pages, uploads this tree and live-playtests Dock I.
