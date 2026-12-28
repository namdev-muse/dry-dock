// The Dry Dock v0.4.0 — solver certification + bot gates.
// Pars are certified by solve() (exact Dijkstra over chamber +
// crossing level for the sealed game; A* over the full state
// with an admissible sealed-distance heuristic once tide/leak/
// silt bind at M4), cross-checked against
// brute-force BFS over the full sim state (position + every
// chamber's level, reusing applyAction; unrestricted sluices
// on generated small docks, own+neighbour sluices on Dock I
// where unrestricted search is too large for a test run), and every solver path is
// replayed through the real sim. One-strategy bots (random,
// no-input, greedy move-toward-exit-only, sluice-spam) must
// fail — all twelve docks, not just late content.
import {
  LEVELS, createState, applyAction, solve, levelAt, rankFor,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}

// --- solver certification ---
for (const L of LEVELS) {
  const sol = solve(L);
  check(`dock ${L.n} solver finds a line`, !!sol);
  check(`dock ${L.n} par certified ${L.par}`, sol && sol.par === L.par, sol && sol.par);
  check(`dock ${L.n} path length = par`, sol && sol.path.length === sol.par);
  let s = createState(L);
  let denied = 0;
  for (const a of sol.path) {
    const r = applyAction(s, a);
    if (r.denied) denied++;
    s = r.state;
  }
  check(`dock ${L.n} solver path replays to a win in par`,
    s.status === 'won' && s.turn === L.par && denied === 0,
    `${s.status} turn ${s.turn} denied ${denied}`);
  check(`dock ${L.n} limit gives reading allowance`,
    L.limit >= L.par + 6, `${L.par} -> ${L.limit}`);
  check(`dock ${L.n} rank S reachable inside limit`,
    rankFor(L, L.par) === 'S' && L.par <= L.limit);
}

// --- brute-force cross-check of the sealed solver ---
// BFS over (x, y, levels vector) with unrestricted sluices on
// ANY chamber, reusing the real sim. Only feasible on small
// docks — which is exactly where it validates solve().
function brutePar(level, cap = 400000, restrictSluices = false) {
  const lifted = { ...level, limit: Number.MAX_SAFE_INTEGER };
  const start = createState(lifted);
  const key = (s) => s.x + ',' + s.y + '|' + s.levels.join('');
  const seen = new Set([key(start)]);
  let frontier = [start];
  for (let depth = 0; frontier.length; depth++) {
    const next = [];
    for (const s of frontier) {
      if (s.status === 'won') return depth;
      const actions = [
        { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: -1, dy: 0 },
        { type: 'move', dx: 0, dy: 1 }, { type: 'move', dx: 0, dy: -1 },
      ];
      const sluiceCells = restrictSluices
        ? s.parsed.chambers.filter((c) =>
            Math.abs(c.x - s.x) + Math.abs(c.y - s.y) <= 1)
        : s.parsed.chambers;
      for (const c of sluiceCells) {
        actions.push({ type: 'raise', x: c.x, y: c.y });
        actions.push({ type: 'lower', x: c.x, y: c.y });
      }
      for (const a of actions) {
        const r = applyAction(s, a);
        if (r.denied) continue;
        const k = key(r.state);
        if (seen.has(k)) continue;
        seen.add(k);
        if (seen.size > cap) return 'capped';
        next.push(r.state);
      }
    }
    frontier = next;
  }
  return null;
}
const bruteDock1 = brutePar(LEVELS[0], 2000000, true);
check('full-state BFS (own+neighbour sluices) agrees with solve() on Dock I',
  bruteDock1 === LEVELS[0].par, bruteDock1);

// Generated small docks (deterministic LCG): 4x3 chambers with
// random levels/walls, start NW, exit SE.
let seed = 424242;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
let compared = 0;
let agreed = 0;
for (let trial = 0; trial < 80 && compared < 12; trial++) {
  const rows = ['######'];
  for (let y = 0; y < 2; y++) {
    let row = '#';
    for (let x = 0; x < 4; x++) {
      if (x === 0 && y === 0) row += 'S';
      else if (x === 3 && y === 1) row += 'X';
      else if (rnd() < 0.18) row += '#';
      else row += String(Math.floor(rnd() * 4));
    }
    rows.push(row + '#');
  }
  rows.push('######');
  const lvl = {
    n: 99, name: 'generated', place: '', map: rows,
    startLevel: Math.floor(rnd() * 4), exitLevel: Math.floor(rnd() * 4),
    par: 0, limit: 999,
    rules: { tide: false, leak: false, silt: false },
    tideEvery: 6, tideLevels: [1], leakEvery: 5, leakCells: [], siltCells: [],
  };
  const fast = solve(lvl);
  const brute = brutePar(lvl, 250000);
  if (brute === 'capped') continue;
  compared++;
  if ((fast ? fast.par : null) === brute) agreed++;
  else console.error(`  generated dock ${trial}: solve=${fast && fast.par} brute=${brute}`);
}
check(`solve() agrees with brute force on ${compared} generated docks`,
  agreed === compared, `${agreed}/${compared}`);

// --- M4 ablation: every unsealed system is load-bearing ---
// The sealed-game solver line, replayed under binding rules,
// must fail on VII-XII (ignoring the systems loses), and
// switching a teaching system off must drop its dock's par.
for (const L of LEVELS.slice(6)) {
  const sealedLine = solve({ ...L, rules: { tide: false, leak: false, silt: false } });
  let st = createState({ ...L, limit: 9999 });
  let denied = 0;
  for (const a of sealedLine.path) {
    const r = applyAction(st, a);
    if (r.denied) denied++;
    st = r.state;
  }
  check(`dock ${L.n} sealed line fails under binding rules`,
    st.status !== 'won' && denied > 0, `${st.status} denied ${denied}`);
  check(`dock ${L.n} binding par above sealed par`,
    L.par > sealedLine.par, `${sealedLine.par} -> ${L.par}`);
}
for (const [n, sys] of [[7, 'tide'], [8, 'leak'], [9, 'silt'],
    [10, 'leak'], [10, 'silt'], [11, 'leak'], [11, 'silt']]) {
  const L = LEVELS[n - 1];
  const off = solve({ ...L, rules: { ...L.rules, [sys]: false } });
  check(`dock ${n} ${sys} load-bearing (off par < binding par)`,
    off.par < L.par, `${off.par} vs ${L.par}`);
}

// --- brute-force cross-check of the binding solver ---
// Unrestricted BFS (any chamber sluiced, wait allowed) over
// position + levels + silt + system phase, on generated small
// docks with random binding rules — validates the A* sluice
// pruning and phase key where brute force is feasible.
function bruteBindingPar(level, cap = 600000) {
  const lifted = { ...level, limit: Number.MAX_SAFE_INTEGER };
  const start = createState(lifted);
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const period = ((level.rules.tide ? level.tideEvery * level.tideLevels.length : 1) /
    gcd(level.rules.tide ? level.tideEvery * level.tideLevels.length : 1,
      level.rules.leak ? level.leakEvery : 1)) *
    (level.rules.leak ? level.leakEvery : 1);
  const key = (st) => st.x + ',' + st.y + '|' + st.levels.join('') +
    '|' + [...st.silt].sort().join(';') + '|' + (st.turn % period);
  const seen = new Set([key(start)]);
  let frontier = [start];
  for (let depth = 0; frontier.length; depth++) {
    const next = [];
    for (const st of frontier) {
      if (st.status === 'won') return depth;
      const actions = [
        { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: -1, dy: 0 },
        { type: 'move', dx: 0, dy: 1 }, { type: 'move', dx: 0, dy: -1 },
        { type: 'wait' },
      ];
      for (const c of st.parsed.chambers) {
        actions.push({ type: 'raise', x: c.x, y: c.y });
        actions.push({ type: 'lower', x: c.x, y: c.y });
      }
      for (const a of actions) {
        const r = applyAction(st, a);
        if (r.denied) continue;
        const k = key(r.state);
        if (seen.has(k)) continue;
        seen.add(k);
        if (seen.size > cap) return 'capped';
        next.push(r.state);
      }
    }
    frontier = next;
  }
  return null;
}
{
  let bseed = 987654;
  const brnd = () => { bseed = (bseed * 16807) % 2147483647; return bseed / 2147483647; };
  let compared = 0, agreed = 0;
  for (let trial = 0; trial < 120 && compared < 10; trial++) {
    const rows = ['######'];
    for (let y = 0; y < 2; y++) {
      let row = '#';
      for (let x = 0; x < 4; x++) {
        if (x === 0 && y === 0) row += 'S';
        else if (x === 3 && y === 1) row += 'X';
        else if (brnd() < 0.15) row += '#';
        else row += String(Math.floor(brnd() * 4));
      }
      rows.push(row + '#');
    }
    rows.push('######');
    const cells = [];
    for (let y = 1; y <= 2; y++) for (let x = 1; x <= 4; x++) {
      if (rows[y][x] !== '#') cells.push([x, y]);
    }
    const pick = () => cells[Math.floor(brnd() * cells.length)];
    const lvl = {
      n: 99, name: 'generated-binding', place: '', map: rows,
      startLevel: Math.floor(brnd() * 4), exitLevel: Math.floor(brnd() * 4),
      par: 0, limit: 999,
      rules: { tide: brnd() < 0.7, leak: brnd() < 0.7, silt: brnd() < 0.7 },
      tideEvery: 3 + Math.floor(brnd() * 3),
      tideLevels: [0, 1, 2, 3].map(() => Math.floor(brnd() * 4)),
      leakEvery: 2 + Math.floor(brnd() * 3),
      leakCells: [pick()], siltCells: [pick()],
    };
    if (!lvl.rules.tide && !lvl.rules.leak && !lvl.rules.silt) continue;
    const fast = solve(lvl);
    const brute = bruteBindingPar(lvl);
    if (brute === 'capped') continue;
    compared++;
    if ((fast ? fast.par : null) === brute) agreed++;
    else console.error(`  binding dock ${trial}: solve=${fast && fast.par} brute=${brute} rules=${JSON.stringify(lvl.rules)}`);
  }
  check(`binding solve() agrees with unrestricted brute force on ${compared} generated docks`,
    compared >= 6 && agreed === compared, `${agreed}/${compared}`);
}

// --- one-strategy bot gates ---
function runBot(level, choose, maxTurns = 400) {
  let s = createState(level);
  let guard = 0;
  while (s.status === 'playing' && guard++ < maxTurns) {
    const a = choose(s);
    if (!a) break;
    const r = applyAction(s, a);
    if (r.denied) {
      // A denied bot wastes no turn in the sim; count it as a
      // stall and stop after repeated denials so the gate is
      // about never winning, not about looping forever.
      s = { ...s, _denials: (s._denials || 0) + 1 };
      if (s._denials > 60) break;
      continue;
    }
    s = r.state;
  }
  return s;
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

for (const L of LEVELS) {
  // no-input: waits out the tide window
  const idle = runBot(L, () => ({ type: 'wait' }));
  check(`no-input bot loses dock ${L.n}`, idle.status === 'lost');

  // greedy move-toward-exit-only: never touches a sluice
  const greedy = runBot(L, (s) => {
    const { exit } = s.parsed;
    const options = DIRS
      .map(([dx, dy]) => ({ dx, dy, d: Math.abs(s.x + dx - exit.x) + Math.abs(s.y + dy - exit.y) }))
      .sort((a, b) => a.d - b.d);
    for (const o of options) {
      const there = levelAt(s, s.x + o.dx, s.y + o.dy);
      if (there !== null && there === levelAt(s, s.x, s.y) &&
          o.d < Math.abs(s.x - exit.x) + Math.abs(s.y - exit.y)) {
        return { type: 'move', dx: o.dx, dy: o.dy };
      }
    }
    return { type: 'wait' };
  });
  check(`greedy move-only bot loses dock ${L.n}`, greedy.status !== 'won',
    `${greedy.status} at ${greedy.x},${greedy.y}`);

  // sluice-spam: endlessly raises chambers in scan order,
  // never moves the barge
  let spamIdx = 0;
  const spam = runBot(L, (s) => {
    const chambers = s.parsed.chambers;
    for (let i = 0; i < chambers.length; i++) {
      const c = chambers[(spamIdx + i) % chambers.length];
      if (levelAt(s, c.x, c.y) < 3) {
        spamIdx = (spamIdx + i + 1) % chambers.length;
        return { type: 'raise', x: c.x, y: c.y };
      }
    }
    return { type: 'wait' };
  });
  check(`sluice-spam bot loses dock ${L.n}`, spam.status === 'lost');

  // raise-own-and-charge: always raise own chamber to 3, then
  // try to move toward the exit (one-strategy levelling)
  const charger = runBot(L, (s) => {
    if (levelAt(s, s.x, s.y) < 3) return { type: 'raise', x: s.x, y: s.y };
    const { exit } = s.parsed;
    const options = DIRS
      .map(([dx, dy]) => ({ dx, dy, d: Math.abs(s.x + dx - exit.x) + Math.abs(s.y + dy - exit.y) }))
      .sort((a, b) => a.d - b.d);
    for (const o of options) {
      if (levelAt(s, s.x + o.dx, s.y + o.dy) === 3) {
        return { type: 'move', dx: o.dx, dy: o.dy };
      }
    }
    return { type: 'wait' };
  });
  check(`raise-to-3-and-charge bot loses dock ${L.n}`, charger.status !== 'won',
    `${charger.status} turn ${charger.turn}`);

  // lower-to-0-and-charge: the mirror one-strategy levelling
  const drainer = runBot(L, (s) => {
    if (levelAt(s, s.x, s.y) > 0) return { type: 'lower', x: s.x, y: s.y };
    const { exit } = s.parsed;
    const options = DIRS
      .map(([dx, dy]) => ({ dx, dy, d: Math.abs(s.x + dx - exit.x) + Math.abs(s.y + dy - exit.y) }))
      .sort((a, b) => a.d - b.d);
    for (const o of options) {
      if (levelAt(s, s.x + o.dx, s.y + o.dy) === 0) {
        return { type: 'move', dx: o.dx, dy: o.dy };
      }
    }
    return { type: 'wait' };
  });
  check(`lower-to-0-and-charge bot loses dock ${L.n}`, drainer.status !== 'won',
    `${drainer.status} turn ${drainer.turn}`);

  // random bot: seeded, 300 runs, must (almost) never win
  let wins = 0;
  for (let run = 0; run < 300; run++) {
    let rs = 1000 + run * 37 + L.n;
    const rr = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
    const end = runBot(L, (s) => {
      const roll = rr();
      if (roll < 0.45) {
        const [dx, dy] = DIRS[Math.floor(rr() * 4)];
        return { type: 'move', dx, dy };
      }
      const c = s.parsed.chambers[Math.floor(rr() * s.parsed.chambers.length)];
      return { type: rr() < 0.5 ? 'raise' : 'lower', x: c.x, y: c.y };
    });
    if (end.status === 'won') wins++;
  }
  check(`random bot wins 0/300 on dock ${L.n}`, wins === 0, `${wins} wins`);
}

console.log(`bot: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
