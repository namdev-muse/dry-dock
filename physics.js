// The Dry Dock v0.4.0 — pure deterministic sim.
// No DOM, no randomness: sluices, water levels, the barge,
// the tide window, named denials and ranks live here; the
// browser only animates them.
//
// One verb: WORK THE SLUICES. Each dock is a grid of stone
// chambers, each holding water at a level 0-3 (shown by the
// water plane's height and the gauge pips on its post). A
// cargo barge sits in one chamber; the sea gate is the way
// out. Click a chamber to select it, then raise or lower its
// water with Q/E, the sluice wheels or the +/- ledger buttons
// — one turn per notch, clamped 0-3, refusals at the limits
// named and free. Click an adjacent chamber (or use the arrow
// keys) to move the barge: the gate between two chambers only
// opens when both water levels are EQUAL. Unequal levels are a
// named, free denial ("the gate holds: levels differ 2 to 1").
// Win: the barge reaches the sea gate before the tide window
// closes (a turn limit). Rank S/A/B is deterministic on turns
// against par, the solver's shortest winning line (solve()).
// Discrete taps only, no holds or drag, and no oracle: the
// ledger shows levels, turns and par — never a suggested line.
//
// Depth systems, bound here behind per-dock rules flags.
// Sealed at M1 (shown as "?" chips, tells drawn in the dock:
// a tide gauge at the sea gate, a cracked leaking chamber, a
// silt mound); UNSEALED at M4 one at a time — tide VII, leak
// VIII, silt IX, all three combined X-XII:
//   tide — every N turns the sea-gate chamber's level is
//          forced to the tide schedule, whatever the sluices
//          set. Arrive on the tide's terms or wait it round.
//   leak — a marked chamber drains one level every N turns,
//          so a levelled corridor quietly un-levels itself.
//   silt — raising a silted chamber takes an extra turn: the
//          first turn clears the silt (named), only then does
//          the water rise. Lowering is unaffected.
// Systems interact: the tide punishes arriving unready, the
// leak punishes levelling too early, silt punishes the direct
// raise. All three bite the equal-level routing core.

export const VERSION = '0.4.0';

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII',
  'VIII', 'IX', 'X', 'XI', 'XII'];

// Map legend: '#' stone quay / wall, '0'-'3' a chamber at that
// starting water level, 'S' the barge's starting chamber
// (level: startLevel), 'X' the sea-gate chamber (level:
// exitLevel). par/limit are solver-certified in tests/bot.js;
// the tide-window limit is par plus an allowance for reading
// the levels and choosing a line.
export const LEVELS = [
  {
    n: 1, name: 'The First Sluice', place: 'Dawn over the inner basin',
    startLevel: 0, exitLevel: 2, par: 10, limit: 18,
    hint: 'Click a chamber to choose it, then work its sluice with E (raise) or Q (lower). The barge only crosses between equal levels — arrow keys or a click next door moves her.',
    map: [
      '#######',
      '#S01#X#',
      '#2#1#2#',
      '#20111#',
      '#######',
    ],
    rules: { tide: false, leak: false, silt: false },
    tideEvery: 6, tideLevels: [1, 2, 3, 2],
    leakEvery: 5, leakCells: [[3, 3]],
    siltCells: [[5, 3]],
  },
  {
    n: 2, name: 'The Two Basins', place: 'A high basin and a low one',
    startLevel: 1, exitLevel: 1, par: 15, limit: 24,
    hint: 'Two ways through: the high basin costs sluice turns, the low one costs rowing turns. Count both before you commit the water.',
    map: [
      '#########',
      '#S12#303#',
      '#0#201#1#',
      '#112#2#X#',
      '#3#0#121#',
      '#########',
    ],
    rules: { tide: false, leak: false, silt: false },
    tideEvery: 6, tideLevels: [0, 1, 2, 1],
    leakEvery: 5, leakCells: [[5, 3]],
    siltCells: [[7, 4]],
  },
  {
    n: 3, name: 'The Long Pound', place: 'Three pounds to the sea gate',
    startLevel: 0, exitLevel: 3, par: 17, limit: 27,
    hint: 'The long pound: level a corridor once and row it, rather than chasing each gate. A chamber you have already paid to level stays levelled.',
    map: [
      '##########',
      '#S21#3032#',
      '#0#2#1#1##',
      '#11212#2X#',
      '#3#0#1213#',
      '#012#3#20#',
      '##########',
    ],
    rules: { tide: false, leak: false, silt: false },
    tideEvery: 5, tideLevels: [3, 2, 1, 2],
    leakEvery: 4, leakCells: [[5, 3]],
    siltCells: [[7, 4], [2, 5]],
  },
  {
    n: 4, name: 'The Resting Pound', place: 'A quiet ring before the climb',
    startLevel: 1, exitLevel: 1, par: 14, limit: 22,
    hint: 'A rest after the Long Pound: two arms round the island, one middle pound. Pick the arm whose water already agrees with you.',
    map: [
      '###########',
      '#S11#222#X#',
      '#1###2###1#',
      '#111222111#',
      '#2###3###0#',
      '#222#333#00#',
      '###########',
    ],
    rules: { tide: false, leak: false, silt: false },
    tideEvery: 6, tideLevels: [1, 2, 1, 0],
    leakEvery: 5, leakCells: [[3, 5]],
    siltCells: [[8, 5]],
  },
  {
    n: 5, name: 'The Drowned Stair', place: 'Down first, then up',
    startLevel: 0, exitLevel: 2, par: 20, limit: 30,
    hint: 'The high stair is a trap for the impatient: drop to the low pound first, and the climb to the gate pays for itself.',
    map: [
      '###########',
      '#S01#333#X#',
      '#0#1#3#3#2#',
      '#011#22222#',
      '#3#0#1#0#1#',
      '#330111112#',
      '###########',
    ],
    rules: { tide: false, leak: false, silt: false },
    tideEvery: 5, tideLevels: [2, 3, 2, 1],
    leakEvery: 4, leakCells: [[5, 5]],
    siltCells: [[7, 5]],
  },
  {
    n: 6, name: "The Keeper's Braid", place: 'Three pounds, braided',
    startLevel: 0, exitLevel: 1, par: 25, limit: 36,
    hint: 'Three pounds braid together here. Level a crossing once and the braid lets you spend it twice — chase each gate and the window shuts.',
    map: [
      '############',
      '#S01#303#11#',
      '#0#1#2#3#1X#',
      '#11212#2221#',
      '#3#0#1#0#31#',
      '#012#333#11#',
      '############',
    ],
    rules: { tide: false, leak: false, silt: false },
    tideEvery: 5, tideLevels: [1, 2, 3, 2],
    leakEvery: 4, leakCells: [[6, 5]],
    siltCells: [[9, 5]],
  },
  {
    n: 7, name: 'The Tide Gauge', place: 'The gauge rules the gate',
    startLevel: 1, exitLevel: 2, par: 21, limit: 30,
    hint: 'The tide is unsealed: every 5 turns it forces the sea-gate chamber to the gauge\'s next mark, sluices or no. The ledger chip counts it down — arrive level with the coming tide, or wait it round.',
    map: [
      '############',
      '#S001#0233X#',
      '#2#31#13#31#',
      '#3132133002#',
      '#32#2311#23#',
      '#1312#11010#',
      '############',
    ],
    rules: { tide: true, leak: false, silt: false },
    tideEvery: 5, tideLevels: [2, 3, 2, 1],
    leakEvery: 4, leakCells: [[6, 3]],
    siltCells: [[9, 1]],
  },
  {
    n: 8, name: 'The Cracked Pound', place: 'A wall weeps into the pound',
    startLevel: 0, exitLevel: 2, par: 25, limit: 35,
    hint: 'The leak is unsealed: the cracked chamber on the north row drains a level every 3 turns. Level it as you arrive and row through promptly — water paid in early leaks away.',
    map: [
      '#############',
      '#S2312#2312X#',
      '#13#22#12#02#',
      '#20301003221#',
      '#2#1022#1032#',
      '#0230#133120#',
      '#############',
    ],
    rules: { tide: false, leak: true, silt: false },
    tideEvery: 5, tideLevels: [2, 1, 2, 3],
    leakEvery: 3, leakCells: [[4, 1]],
    siltCells: [[10, 1]],
  },
  {
    n: 9, name: 'The Silted Reach', place: 'Mounds in the shallows',
    startLevel: 2, exitLevel: 1, par: 28, limit: 39,
    hint: 'Silt is unsealed: raising a silted chamber spends the first turn clearing the mound — the water only rises on the second. Lowering is unaffected, so dropping low dodges the silt entirely.',
    map: [
      '#############',
      '#S00#303231X#',
      '#1#2#3###1#0#',
      '#03230311301#',
      '#330#310#332#',
      '#2#01110#1#0#',
      '#############',
    ],
    rules: { tide: false, leak: false, silt: true },
    tideEvery: 5, tideLevels: [1, 2, 1, 0],
    leakEvery: 4, leakCells: [[6, 3]],
    siltCells: [[10, 1], [5, 3]],
  },
  {
    n: 10, name: 'The Three Rules', place: 'Gauge, crack and silt together',
    startLevel: 0, exitLevel: 3, par: 32, limit: 43,
    hint: 'All three rules bind together now: the tide sets the gate, the crack drains the spine, the silt taxes the climb. Level late, row promptly, and meet the tide on its mark.',
    map: [
      '##############',
      '#S2202#33120X#',
      '#13#10#12#120#',
      '#301130330322#',
      '#1#3322#30120#',
      '#1331#1132333#',
      '#01#323031#11#',
      '##############',
    ],
    rules: { tide: true, leak: true, silt: true },
    tideEvery: 5, tideLevels: [3, 2, 3, 1],
    leakEvery: 4, leakCells: [[6, 3]],
    siltCells: [[11, 1]],
  },
  {
    n: 11, name: "The Keeper's Ledger", place: 'A long southern pound',
    startLevel: 1, exitLevel: 2, par: 30, limit: 40,
    hint: 'The long southern pound, with all three rules awake. The silted chamber early on punishes the direct raise — drop around it, and let the leak and tide set your pace.',
    map: [
      '##############',
      '#S311#020331X#',
      '#1#20#1####02#',
      '#120303030202#',
      '#1312#2311#23#',
      '#12#222322#31#',
      '#10300#200023#',
      '##############',
    ],
    rules: { tide: true, leak: true, silt: true },
    tideEvery: 5, tideLevels: [2, 3, 1, 2],
    leakEvery: 4, leakCells: [[6, 5]],
    siltCells: [[3, 3]],
  },
  {
    n: 12, name: 'The Last Tide', place: 'The whole harbour to cross',
    startLevel: 0, exitLevel: 2, par: 38, limit: 50,
    hint: 'The whole harbour to cross, every rule binding. Commit to one levelled spine, spend it twice where the pounds braid, and time the gate to the tide\'s own mark.',
    map: [
      '###############',
      '#S22#032#0030X#',
      '#3#0#3#3#2#1###',
      '#1203313130333#',
      '#1#1#2#2#0#0###',
      '#020#322#11003#',
      '#2#2#0#0#3#3###',
      '#3003133221312#',
      '###############',
    ],
    rules: { tide: true, leak: true, silt: true },
    tideEvery: 5, tideLevels: [2, 1, 3, 2],
    leakEvery: 4, leakCells: [[6, 3]],
    siltCells: [[12, 1]],
  },
];

export function parseLevel(level) {
  const h = level.map.length;
  const w = level.map[0].length;
  const walls = new Set();
  const chambers = []; // {x, y, level} in scan order
  const index = new Map(); // "x,y" -> chamber index
  let start = null;
  let exit = null;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const c = level.map[y][x];
      if (c === '#') { walls.add(x + ',' + y); continue; }
      let lvl;
      if (c === 'S') { lvl = level.startLevel; start = { x, y }; }
      else if (c === 'X') { lvl = level.exitLevel; exit = { x, y }; }
      else lvl = Number(c);
      index.set(x + ',' + y, chambers.length);
      chambers.push({ x, y, level: lvl });
    }
  }
  return { w, h, walls, chambers, index, start, exit };
}

export function createState(level) {
  const parsed = parseLevel(level);
  return {
    level,
    parsed,
    x: parsed.start.x,
    y: parsed.start.y,
    levels: parsed.chambers.map((c) => c.level),
    silt: new Set((level.siltCells || []).map(([x, y]) => x + ',' + y)),
    turn: 0,
    status: 'playing', // 'playing' | 'won' | 'lost'
    lastEvent: 'start',
  };
}

export function cloneState(s) {
  // silt is shared copy-on-write (only the silt-clearing branch
  // copies it) so solver/bot searches stay cheap.
  return { ...s, levels: s.levels.slice() };
}

export function isWall(state, x, y) {
  return x < 0 || y < 0 || x >= state.parsed.w || y >= state.parsed.h ||
    state.parsed.walls.has(x + ',' + y);
}

export function levelAt(state, x, y) {
  const i = state.parsed.index.get(x + ',' + y);
  return i === undefined ? null : state.levels[i];
}

export function isSilted(state, x, y) {
  return state.silt.has(x + ',' + y);
}

export function isLeakCell(level, x, y) {
  return (level.leakCells || []).some(([cx, cy]) => cx === x && cy === y);
}

// The tide's forced sea-gate level after `turn` turns, or null
// when the tide does not bind this dock.
export function tideLevelAt(level, turn) {
  if (!level.rules.tide) return null;
  const step = Math.floor(turn / level.tideEvery);
  return level.tideLevels[step % level.tideLevels.length];
}

// Turns until the tide next forces the gate (for the ledger
// chip forecast). Null when the tide does not bind.
export function tideIn(state) {
  if (!state.level.rules.tide) return null;
  return state.level.tideEvery - (state.turn % state.level.tideEvery);
}

// The level the tide will force at its next turn (chip forecast).
export function tideNext(state) {
  if (!state.level.rules.tide) return null;
  return tideLevelAt(state.level, state.turn + tideIn(state));
}

// Turns until the cracked chamber next drains (chip forecast).
export function leakIn(state) {
  if (!state.level.rules.leak) return null;
  return state.level.leakEvery - (state.turn % state.level.leakEvery);
}

// After a turn is spent: the tide forces the gate chamber and
// leaks drain, then win/loss is judged. Winning is judged on
// arrival (in applyAction) before this runs, so a barge that
// reaches the gate on the tide's own turn still gets out.
function finishTurn(s, events) {
  const { level, parsed } = s;
  if (level.rules.tide && s.turn > 0 && s.turn % level.tideEvery === 0) {
    const forced = tideLevelAt(level, s.turn);
    const i = parsed.index.get(parsed.exit.x + ',' + parsed.exit.y);
    if (s.levels[i] !== forced) {
      s.levels[i] = forced;
      events.push({ type: 'tide', level: forced, x: parsed.exit.x, y: parsed.exit.y });
      s.lastEvent = 'tide';
    }
  }
  if (level.rules.leak && s.turn > 0 && s.turn % level.leakEvery === 0) {
    for (const [lx, ly] of level.leakCells || []) {
      const i = parsed.index.get(lx + ',' + ly);
      if (i !== undefined && s.levels[i] > 0) {
        s.levels[i]--;
        events.push({ type: 'leak', x: lx, y: ly, level: s.levels[i] });
        s.lastEvent = 'leak';
      }
    }
  }
  if (s.status === 'playing' && s.turn >= level.limit) {
    s.status = 'lost';
    events.push({ type: 'lost', turns: s.turn });
    s.lastEvent = 'lost';
  }
}

// Apply one action. Returns { state, events, denied }.
// Denials are named and free (no turn spent, state unchanged).
// Actions:
//   {type:'move', dx, dy}        — barge to an adjacent chamber
//   {type:'raise'|'lower', x, y} — work a chamber's sluice
//   {type:'wait'}                — let a turn of tide pass
export function applyAction(state, action) {
  const events = [];
  if (state.status !== 'playing') {
    return { state, events, denied: 'The tide window has closed — work the dock anew (R).' };
  }
  const s = cloneState(state);

  if (action.type === 'move') {
    const { dx, dy } = action;
    if (Math.abs(dx) + Math.abs(dy) !== 1) {
      return { state, events, denied: 'One chamber at a time — the gates are narrow.' };
    }
    const nx = s.x + dx;
    const ny = s.y + dy;
    if (isWall(s, nx, ny)) {
      return { state, events, denied: 'Stone quay bars the way — no chamber there.' };
    }
    const here = levelAt(s, s.x, s.y);
    const there = levelAt(s, nx, ny);
    if (here !== there) {
      return {
        state, events,
        denied: `The gate holds: levels differ ${here} to ${there}. Level them first.`,
      };
    }
    s.x = nx; s.y = ny; s.turn++;
    s.lastEvent = 'move';
    events.push({ type: 'move', x: nx, y: ny });
    if (nx === s.parsed.exit.x && ny === s.parsed.exit.y) {
      s.status = 'won';
      s.lastEvent = 'won';
      events.push({ type: 'won', turns: s.turn });
      return { state: s, events, denied: null };
    }
    finishTurn(s, events);
    return { state: s, events, denied: null };
  }

  if (action.type === 'raise' || action.type === 'lower') {
    const { x, y } = action;
    const i = s.parsed.index.get(x + ',' + y);
    if (i === undefined) {
      return { state, events, denied: 'No chamber there to sluice — stone all the way down.' };
    }
    const lvl = s.levels[i];
    if (action.type === 'raise') {
      if (lvl >= 3) {
        return { state, events, denied: 'That chamber is brim-full at level 3 — the sluice will not lift it further.' };
      }
      s.turn++;
      if (s.level.rules.silt && s.silt.has(x + ',' + y)) {
        s.silt = new Set(s.silt);
        s.silt.delete(x + ',' + y);
        s.lastEvent = 'silt';
        events.push({ type: 'silt', x, y });
        finishTurn(s, events);
        return { state: s, events, denied: null };
      }
      s.levels[i] = lvl + 1;
      s.lastEvent = 'raise';
      events.push({ type: 'raise', x, y, level: lvl + 1 });
    } else {
      if (lvl <= 0) {
        return { state, events, denied: 'That chamber is dry at level 0 — nothing left to drain.' };
      }
      s.turn++;
      s.levels[i] = lvl - 1;
      s.lastEvent = 'lower';
      events.push({ type: 'lower', x, y, level: lvl - 1 });
    }
    finishTurn(s, events);
    return { state: s, events, denied: null };
  }

  if (action.type === 'wait') {
    s.turn++;
    s.lastEvent = 'wait';
    events.push({ type: 'wait' });
    finishTurn(s, events);
    return { state: s, events, denied: null };
  }

  return { state, events, denied: 'The harbourmaster shakes his head.' };
}

// Par is the solver's shortest line; a keeper reading levels
// and choosing a route needs a few turns on top, so S sits a
// little above par.
export function rankFor(level, turns) {
  if (turns <= level.par + Math.max(2, Math.ceil(level.par * 0.2))) return 'S';
  if (turns <= level.par + Math.max(4, Math.ceil(level.par * 0.45))) return 'A';
  return 'B';
}

// Solver. In the sealed game (no tide/leak/silt binding) a
// shortest winning line is a simple path with a level profile:
// pre-levelling a chamber can always be deferred until the
// barge crosses into it at the same cost, cycles only add
// moves, and a chamber's level matters only at the crossings
// either side of it. So par is exact by Dijkstra over
// (chamber, level m) — "the barge sits in this chamber with
// its water set to m" — where crossing to a neighbour at
// level m costs 1 move + |m - neighbour's starting level|
// sluice turns, and re-levelling your own chamber from m to
// m' costs |m' - m|. tests/bot.js cross-checks this against
// brute-force BFS over the full sim state (position + every
// chamber's level, unrestricted sluices, reusing applyAction)
// on Dock I and on generated small docks, and replays every
// solver path through the real sim to a win in exactly par
// turns. When tide/leak/silt bind (M4) timing breaks the
// simple-path argument, so solve() falls back to A* over the
// full state (position + levels vector + silt + system
// phase, reusing applyAction) with an admissible
// sealed-distance heuristic; pars re-certified at M4.
// Returns { par, path } or null.
export function solve(level) {
  const anyRule = level.rules.tide || level.rules.leak || level.rules.silt;
  return anyRule ? solveFullState(level) : solveSealed(level);
}

function solveSealed(level) {
  const parsed = parseLevel(level);
  const startIdx = parsed.index.get(parsed.start.x + ',' + parsed.start.y);
  const exitIdx = parsed.index.get(parsed.exit.x + ',' + parsed.exit.y);
  const neighbours = parsed.chambers.map((c) => {
    const out = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = parsed.index.get((c.x + dx) + ',' + (c.y + dy));
      if (j !== undefined) out.push(j);
    }
    return out;
  });
  // Node id = chamberIdx * 4 + m. dist/parent arrays are tiny.
  const N = parsed.chambers.length * 4;
  const dist = new Array(N).fill(Infinity);
  const parent = new Array(N).fill(-1);
  const done = new Array(N).fill(false);
  for (let m = 0; m <= 3; m++) {
    dist[startIdx * 4 + m] = Math.abs(m - level.startLevel);
  }
  for (;;) {
    let u = -1;
    for (let i = 0; i < N; i++) {
      if (!done[i] && dist[i] < (u < 0 ? Infinity : dist[u])) u = i;
    }
    if (u < 0 || dist[u] === Infinity) return null;
    done[u] = true;
    const cell = Math.floor(u / 4);
    const m = u % 4;
    if (cell === exitIdx) {
      // Reconstruct chamber/level profile, then expand to actions.
      const profile = [];
      for (let j = u; j >= 0; j = parent[j]) {
        profile.unshift({ cell: Math.floor(j / 4), m: j % 4 });
        if (Math.floor(j / 4) === startIdx) break;
      }
      const path = [];
      const sluice = (x, y, from, to) => {
        const type = to > from ? 'raise' : 'lower';
        for (let k = 0; k < Math.abs(to - from); k++) path.push({ type, x, y });
      };
      const first = parsed.chambers[profile[0].cell];
      sluice(first.x, first.y, level.startLevel, profile[0].m);
      for (let i = 1; i < profile.length; i++) {
        const prev = parsed.chambers[profile[i - 1].cell];
        const cur = parsed.chambers[profile[i].cell];
        // Re-level own chamber to the crossing level, level the
        // next chamber to match, then cross.
        sluice(prev.x, prev.y, profile[i - 1].m, profile[i].m);
        sluice(cur.x, cur.y, cur.level, profile[i].m);
        path.push({ type: 'move', dx: cur.x - prev.x, dy: cur.y - prev.y });
      }
      return { par: dist[u], path };
    }
    for (const j of neighbours[cell]) {
      for (let m2 = 0; m2 <= 3; m2++) {
        const v = j * 4 + m2;
        const w = Math.abs(m2 - m) + Math.abs(m2 - parsed.chambers[j].level) + 1;
        if (dist[u] + w < dist[v]) {
          dist[v] = dist[u] + w;
          parent[v] = u;
        }
      }
    }
  }
}

function solveFullState(level) {
  const lifted = { ...level, limit: Number.MAX_SAFE_INTEGER };
  const start = createState(lifted);
  const parsed = start.parsed;
  const exitIdx = parsed.index.get(parsed.exit.x + ',' + parsed.exit.y);
  const leakIdx = new Set((level.leakCells || [])
    .map(([x, y]) => parsed.index.get(x + ',' + y)));
  const neighbours = parsed.chambers.map((c) => {
    const out = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = parsed.index.get((c.x + dx) + ',' + (c.y + dy));
      if (j !== undefined) out.push(j);
    }
    return out;
  });
  // Admissible heuristic: the sealed-game Dijkstra distance
  // from this state (chamber + crossing level, current levels
  // as the starting levels), with every system assumed to help
  // for free — the tide may set the gate at no cost, the leak
  // may drain a chamber down at no cost, silt still taxes a
  // raise by its clearing turn. No real line can beat it, so
  // A* stays exact; it cuts Dock XII from an OOM to seconds.
  const N = parsed.chambers.length * 4;
  const hCache = new Map();
  function heuristic(s) {
    const cacheKey = s.x + ',' + s.y + '|' + s.levels.join('') +
      '|' + [...s.silt].sort().join(';');
    const cached = hCache.get(cacheKey);
    if (cached !== undefined) return cached;
    const startIdx = parsed.index.get(s.x + ',' + s.y);
    const dist = new Float64Array(N).fill(Infinity);
    const heap = []; // [dist, node] binary heap
    const push = (d, u) => {
      heap.push([d, u]);
      let c = heap.length - 1;
      while (c > 0) {
        const p = (c - 1) >> 1;
        if (heap[p][0] <= heap[c][0]) break;
        [heap[p], heap[c]] = [heap[c], heap[p]];
        c = p;
      }
    };
    const own = s.levels[startIdx];
    for (let m = 0; m <= 3; m++) {
      dist[startIdx * 4 + m] = (level.rules.leak && leakIdx.has(startIdx))
        ? Math.max(0, m - own) : Math.abs(m - own);
      push(dist[startIdx * 4 + m], startIdx * 4 + m);
    }
    let result = 0;
    while (heap.length) {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let c = 0;
        for (;;) {
          const l = c * 2 + 1, r = l + 1;
          let m = c;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === c) break;
          [heap[m], heap[c]] = [heap[c], heap[m]];
          c = m;
        }
      }
      const [d, u] = top;
      if (d > dist[u]) continue;
      const cell = Math.floor(u / 4);
      const m = u % 4;
      if (cell === exitIdx) { result = d; break; }
      const ownCost = (m2) => (level.rules.leak && leakIdx.has(cell))
        ? Math.max(0, m2 - m) : Math.abs(m2 - m);
      for (const j of neighbours[cell]) {
        const jc = parsed.chambers[j];
        for (let m2 = 0; m2 <= 3; m2++) {
          let nbCost;
          if (j === exitIdx && level.rules.tide) nbCost = 0;
          else if (level.rules.leak && leakIdx.has(j)) {
            nbCost = Math.max(0, m2 - s.levels[j]);
          } else if (level.rules.silt && m2 > s.levels[j] &&
              s.silt.has(jc.x + ',' + jc.y)) {
            nbCost = (m2 - s.levels[j]) + 1;
          } else nbCost = Math.abs(m2 - s.levels[j]);
          const v = j * 4 + m2;
          const w = ownCost(m2) + nbCost + 1;
          if (d + w < dist[v]) { dist[v] = d + w; push(dist[v], v); }
        }
      }
    }
    hCache.set(cacheKey, result);
    return result;
  }
  // State phase: the tide schedule cycles every
  // tideEvery * tideLevels.length turns, the leak every
  // leakEvery — the key must carry both (lcm), or states that
  // look identical now diverge at the next forcing.
  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  const lcm = (a, b) => (a / gcd(a, b)) * b;
  const period = lcm(
    level.rules.tide ? level.tideEvery * level.tideLevels.length : 1,
    level.rules.leak ? level.leakEvery : 1);
  const keyOf = (s) =>
    s.x + ',' + s.y + '|' + s.levels.join('') + '|' +
    [...s.silt].sort().join(';') + '|' + (s.turn % period);
  const nodes = [{ state: start, parent: -1, action: null, g: 0 }];
  const fScore = [heuristic(start)];
  const heap = [0];
  const bestG = new Map([[keyOf(start), 0]]);
  // Tie-break equal f toward deeper nodes (larger g): the
  // heuristic is near-exact on the spine, so depth-first among
  // equals reaches the gate without flooding the frontier.
  const before = (a, b) =>
    fScore[a] < fScore[b] ||
    (fScore[a] === fScore[b] && nodes[a].g > nodes[b].g);
  const heapPush = (i) => {
    heap.push(i);
    let c = heap.length - 1;
    while (c > 0) {
      const p = (c - 1) >> 1;
      if (!before(heap[c], heap[p])) break;
      [heap[p], heap[c]] = [heap[c], heap[p]];
      c = p;
    }
  };
  const heapPop = () => {
    const top = heap[0];
    const last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1;
        const r = l + 1;
        let m = c;
        if (l < heap.length && before(heap[l], heap[m])) m = l;
        if (r < heap.length && before(heap[r], heap[m])) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]];
        c = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const i = heapPop();
    const node = nodes[i];
    const s = node.state;
    if (node.g > (bestG.get(keyOf(s)) ?? Infinity)) continue;
    if (s.status === 'won') {
      const path = [];
      for (let j = i; nodes[j].parent >= 0; j = nodes[j].parent) {
        path.unshift(nodes[j].action);
      }
      return { par: node.g, path };
    }
    // Sluice pruning, re-examined for binding systems (M4):
    // only own + neighbouring chambers, and only toward a
    // level some neighbour already holds (own) or toward the
    // barge's own level (neighbour). Sluicing a distant
    // chamber can always be deferred until the barge is
    // beside it at no extra cost — and deferring is never
    // worse under the systems (the tide would override an
    // early gate setting, the leak would drain an early
    // raise, silt clearing costs the same whenever paid).
    // Crossing above/below every neighbour is likewise
    // dominated by crossing level and adjusting inside.
    // tests/bot.js cross-checks this against unrestricted
    // brute-force BFS on generated binding docks.
    const actions = [
      { type: 'move', dx: 1, dy: 0 }, { type: 'move', dx: -1, dy: 0 },
      { type: 'move', dx: 0, dy: 1 }, { type: 'move', dx: 0, dy: -1 },
    ];
    if (level.rules.tide || level.rules.leak) actions.push({ type: 'wait' });
    const own = levelAt(s, s.x, s.y);
    const nbs = [[s.x + 1, s.y], [s.x - 1, s.y],
      [s.x, s.y + 1], [s.x, s.y - 1]]
      .filter(([cx, cy]) => !isWall(s, cx, cy));
    if (nbs.some(([cx, cy]) => levelAt(s, cx, cy) > own)) {
      actions.push({ type: 'raise', x: s.x, y: s.y });
    }
    if (nbs.some(([cx, cy]) => levelAt(s, cx, cy) < own)) {
      actions.push({ type: 'lower', x: s.x, y: s.y });
    }
    for (const [cx, cy] of nbs) {
      const lvl = levelAt(s, cx, cy);
      if (lvl < own) actions.push({ type: 'raise', x: cx, y: cy });
      if (lvl > own) actions.push({ type: 'lower', x: cx, y: cy });
    }
    for (const a of actions) {
      const { state: next, denied } = applyAction(s, a);
      if (denied) continue;
      const g = node.g + 1;
      const k = keyOf(next);
      if (g >= (bestG.get(k) ?? Infinity)) continue;
      bestG.set(k, g);
      nodes.push({ state: next, parent: i, action: a, g });
      fScore.push(g + heuristic(next));
      heapPush(nodes.length - 1);
    }
  }
  return null;
}
