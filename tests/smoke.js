// The Dry Dock v0.5.0 — sim smoke tests: sluices, equal-level
// gates, named free denials, tide window, ranks, and the three
// sealed depth systems (tide / leak / silt) bound in physics.js.
import {
  VERSION, LEVELS, createState, applyAction, levelAt, rankFor,
  tideLevelAt, tideIn, tideNext, leakIn, isSilted,
} from '../physics.js';

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.error('  FAIL ' + name + (extra !== undefined ? ' — ' + extra : '')); }
}
const act = (s, a) => applyAction(s, a);

check('version 0.5.0', VERSION === '0.5.0', VERSION);
check('12 docks shipped at M4', LEVELS.length === 12);
for (const L of LEVELS) {
  const s = createState(L);
  check(`dock ${L.n} parses with start+exit`, !!s.parsed.start && !!s.parsed.exit);
  const want = L.n < 7 ? [0, 0, 0] : L.n === 7 ? [1, 0, 0]
    : L.n === 8 ? [0, 1, 0] : L.n === 9 ? [0, 0, 1] : [1, 1, 1];
  check(`dock ${L.n} rules unsealed per plan`,
    [L.rules.tide, L.rules.leak, L.rules.silt]
      .every((v, i) => !!v === !!want[i]),
    JSON.stringify(L.rules));
  check(`dock ${L.n} par below limit`, L.par < L.limit, `${L.par}/${L.limit}`);
  check(`dock ${L.n} chambers all level 0-3`,
    s.levels.every((v) => v >= 0 && v <= 3));
}

// --- core verb on Dock I ---
let s = createState(LEVELS[0]);
check('barge starts at level 0', levelAt(s, s.x, s.y) === 0);
check('sea gate starts at level 2',
  levelAt(s, s.parsed.exit.x, s.parsed.exit.y) === 2);

// equal-level move is legal and costs a turn
let r = act(s, { type: 'move', dx: 1, dy: 0 });
check('equal-level move accepted', !r.denied && r.state.x === 2 && r.state.turn === 1);
s = r.state;

// unequal move: named, free, state unchanged
r = act(s, { type: 'move', dx: 1, dy: 0 }); // 0 -> 1
check('unequal move denied by name', !!r.denied && /gate holds: levels differ 0 to 1/.test(r.denied), r.denied);
check('denial is free (no turn, same state)', r.state === s && s.turn === 1);

// wall move denied free
r = act(s, { type: 'move', dx: 0, dy: -1 });
check('stone quay denial named+free', !!r.denied && /Stone quay/.test(r.denied) && r.state.turn === 1);

// diagonal denied
r = act(s, { type: 'move', dx: 1, dy: 1 });
check('diagonal denial named+free', !!r.denied && r.state.turn === 1);

// raise the next chamber to equal, then cross
r = act(s, { type: 'raise', x: 2, y: 1 });
check('raise own chamber costs a turn', !r.denied && r.state.turn === 2 && levelAt(r.state, 2, 1) === 1);
s = r.state;
r = act(s, { type: 'move', dx: 1, dy: 0 });
check('cross after levelling', !r.denied && r.state.x === 3);
s = r.state;

// lower works; clamps deny free at both ends
r = act(s, { type: 'lower', x: 3, y: 1 });
check('lower costs a turn', !r.denied && levelAt(r.state, 3, 1) === 0);
let hi = createState(LEVELS[0]);
hi = act(hi, { type: 'raise', x: 1, y: 1 }).state;
hi = act(hi, { type: 'raise', x: 1, y: 1 }).state;
hi = act(hi, { type: 'raise', x: 1, y: 1 }).state;
check('raise to brim-full level 3', levelAt(hi, 1, 1) === 3 && hi.turn === 3);
r = act(hi, { type: 'raise', x: 1, y: 1 });
check('raise past 3 denied named+free',
  !!r.denied && /brim-full at level 3/.test(r.denied) && r.state.turn === 3);
let lo = createState(LEVELS[0]);
r = act(lo, { type: 'lower', x: 1, y: 1 });
check('lower past 0 denied named+free',
  !!r.denied && /dry at level 0/.test(r.denied) && r.state.turn === 0);
r = act(lo, { type: 'raise', x: 0, y: 0 });
check('sluicing stone denied named+free', !!r.denied && /No chamber/.test(r.denied) && r.state.turn === 0);

// wait costs a turn; tide window loss at limit
let w = createState(LEVELS[0]);
for (let i = 0; i < LEVELS[0].limit; i++) w = act(w, { type: 'wait' }).state;
check('waiting out the tide window loses', w.status === 'lost' && w.turn === LEVELS[0].limit);
r = act(w, { type: 'wait' });
check('actions after loss denied', !!r.denied);

// win on the final turn still counts
let almost = createState({ ...LEVELS[0], limit: 10 });
import { solve } from '../physics.js';
for (const a of solve(LEVELS[0]).path) almost = act(almost, a).state;
check('solver line wins exactly at limit=par', almost.status === 'won' && almost.turn === 10);

// ranks deterministic vs par
check('rank S at par', rankFor(LEVELS[0], LEVELS[0].par) === 'S');
check('tideNext forecasts the coming mark',
  (() => { const st = createState(LEVELS[6]);
    return tideIn(st) === 5 && tideNext(st) === LEVELS[6].tideLevels[1]; })());
check('leakIn counts down on VIII',
  leakIn(createState(LEVELS[7])) === LEVELS[7].leakEvery);
check('rank A above S band', rankFor(LEVELS[0], LEVELS[0].par + 4) === 'A');
check('rank B near limit', rankFor(LEVELS[0], LEVELS[0].limit) === 'B');

// --- sealed depth systems, bound in the sim ---
// Tide: sea-gate level forced on schedule.
const tideDock = { ...LEVELS[0], rules: { tide: true, leak: false, silt: false }, tideEvery: 3, tideLevels: [3, 1] };
let t = createState(tideDock);
check('tideIn counts down', tideIn(t) === 3);
t = act(t, { type: 'wait' }).state;
t = act(t, { type: 'wait' }).state;
check('gate untouched before tide turn', levelAt(t, t.parsed.exit.x, t.parsed.exit.y) === 2);
t = act(t, { type: 'wait' }).state; // turn 3: forced to schedule[1]=1
check('tide forces gate level on schedule',
  levelAt(t, t.parsed.exit.x, t.parsed.exit.y) === 1 && tideLevelAt(tideDock, 3) === 1);
t = act(t, { type: 'raise', x: t.parsed.exit.x, y: t.parsed.exit.y }).state; // turn 4: manual 2
t = act(t, { type: 'wait' }).state;
t = act(t, { type: 'wait' }).state; // turn 6: forced to schedule[0]=3
check('tide overrides manual sluicing', levelAt(t, t.parsed.exit.x, t.parsed.exit.y) === 3);

// Leak: marked chamber drains every N turns, floor 0.
const leakDock = { ...LEVELS[0], rules: { tide: false, leak: true, silt: false }, leakEvery: 2, leakCells: [[3, 1]] };
let lk = createState(leakDock);
check('leak chamber starts level 1', levelAt(lk, 3, 1) === 1);
lk = act(lk, { type: 'wait' }).state;
lk = act(lk, { type: 'wait' }).state;
check('leak drains 1 level on schedule', levelAt(lk, 3, 1) === 0);
lk = act(lk, { type: 'wait' }).state;
lk = act(lk, { type: 'wait' }).state;
check('leak floors at 0', levelAt(lk, 3, 1) === 0);

// Silt: first raise clears silt (named), second raise lifts.
const siltDock = { ...LEVELS[0], rules: { tide: false, leak: false, silt: true }, siltCells: [[3, 1]] };
let si = createState(siltDock);
check('silt present at start', isSilted(si, 3, 1));
r = act(si, { type: 'raise', x: 3, y: 1 });
check('first raise clears silt, level unchanged, turn spent',
  !r.denied && r.events[0].type === 'silt' && levelAt(r.state, 3, 1) === 1 && r.state.turn === 1);
si = r.state;
check('silt gone after clearing', !isSilted(si, 3, 1));
r = act(si, { type: 'raise', x: 3, y: 1 });
check('second raise lifts the water', levelAt(r.state, 3, 1) === 2);
// Lowering a silted chamber is unaffected; sealed silt does not bind.
let si2 = createState(siltDock);
r = act(si2, { type: 'lower', x: 3, y: 1 });
check('lower ignores silt', levelAt(r.state, 3, 1) === 0 && isSilted(r.state, 3, 1));
let sealed = createState(LEVELS[0]); // siltCells present but sealed
const [sx, sy] = LEVELS[0].siltCells[0];
r = act(sealed, { type: 'raise', x: sx, y: sy });
check('sealed silt does not bind while sealed', r.events[0].type === 'raise');

// Sawtooth pacing: IV rests below III, V climbs, VI spikes.
check('sawtooth IV rest < III', LEVELS[3].par < LEVELS[2].par,
  `${LEVELS[2].par} -> ${LEVELS[3].par}`);
check('sawtooth V > IV and VI > V',
  LEVELS[4].par > LEVELS[3].par && LEVELS[5].par > LEVELS[4].par,
  LEVELS.map((l) => l.par).join(','));
// M4 sawtooth under binding rules: VII rests below VI, climbs
// to X, XI rests, XII spikes.
check('sawtooth VII rest < VI', LEVELS[6].par < LEVELS[5].par,
  `${LEVELS[5].par} -> ${LEVELS[6].par}`);
check('sawtooth VIII/IX/X climb',
  LEVELS[7].par > LEVELS[6].par && LEVELS[8].par > LEVELS[7].par &&
  LEVELS[9].par > LEVELS[8].par, LEVELS.map((l) => l.par).join(','));
check('sawtooth XI rest < X and XII spike highest',
  LEVELS[10].par < LEVELS[9].par &&
  LEVELS[11].par === Math.max(...LEVELS.map((l) => l.par)),
  LEVELS.map((l) => l.par).join(','));

// Determinism: same line, same state.
const line = solve(LEVELS[2]).path;
const run = () => {
  let st = createState(LEVELS[2]);
  for (const a of line) st = act(st, a).state;
  return st;
};
const a1 = run(); const a2 = run();
check('sim deterministic', a1.turn === a2.turn && a1.levels.join() === a2.levels.join());

console.log(`smoke: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
