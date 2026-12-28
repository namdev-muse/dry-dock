// The Dry Dock v0.4.0 — headless render check: menu over the
// live dock, cards, HUD, keyboard sluice/move flow, named
// denial, solver-line win, tide-window loss, pause/settings,
// deep links, portrait + ultrawide, zero console errors.
import { launchGame, makeChecker } from './browser-harness.js';
import { LEVELS, solve } from '../physics.js';

const { check, summary } = makeChecker('render-check');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const state = () => page.evaluate(() => window.__drydock.state());
const press = async (k, ms = 260) => {
  await page.keyboard.press(k);
  await page.waitForTimeout(ms);
};

try {
  await game.goto('?unlock=1');
  check('menu visible over live dock', await page.locator('#menu').isVisible());
  check('title reads The Dry Dock',
    (await page.locator('.title').innerText()).includes('The Dry Dock'));
  check('12 dock cards', (await page.locator('.dock-card').count()) === 12);
  check('12 cards open with unlock at M4',
    (await page.locator('.dock-card:not([disabled])').count()) === 12 &&
    (await page.locator('.dock-card[disabled]').count()) === 0);
  check('live rule chips in menu',
    (await page.locator('#menu-chips .chip.live').count()) === 4 &&
    (await page.locator('#menu-chips .chip.sealed').count()) === 0);
  check('hook version 0.4.0',
    (await page.evaluate(() => window.__drydock.version)) === '0.4.0');

  // how + settings overlays
  await page.locator('#how-btn').click();
  await page.waitForTimeout(250);
  check('how overlay opens', await page.locator('#how').isVisible());
  await page.locator('#how .close-btn').click();
  await page.locator('#settings-btn').click();
  await page.waitForTimeout(250);
  check('settings overlay opens with toggles',
    await page.locator('#settings').isVisible() &&
    await page.locator('#set-sound').isVisible() &&
    await page.locator('#set-shake').isVisible() &&
    await page.locator('#set-flash').isVisible());
  await page.locator('#settings .close-btn').click();
  await page.waitForTimeout(250);
  check('back to menu', await page.locator('#menu').isVisible());

  // start dock I from its card
  await page.locator('.dock-card').first().click();
  await page.waitForTimeout(700);
  let s = await state();
  check('dock I playing', s.mode === 'playing' && s.level === 1 && s.turn === 0);
  check('HUD ledger visible', await page.locator('#ledger').isVisible());
  check('turn counter 0 / 18',
    (await page.locator('#turn-count').innerText()).includes('0 / 18'));
  check('sealed rule chips in HUD',
    (await page.locator('#rule-chips .chip.sealed').count()) === 3);
  check('sluice + compass controls visible',
    await page.locator('#raise-btn').isVisible() &&
    await page.locator('#lower-btn').isVisible() &&
    await page.locator('#compass').isVisible());

  // equal-level move east, then unequal denial east again
  await press('ArrowRight');
  s = await state();
  check('arrow move into equal chamber', s.x === 2 && s.turn === 1, JSON.stringify(s));
  await press('ArrowRight');
  s = await state();
  check('unequal move denied, no turn spent', s.x === 2 && s.turn === 1);
  check('denial named in readout',
    /gate holds: levels differ 0 to 1/.test(await page.locator('#readout').innerText()));

  // raise own chamber with E, then cross
  await press('e');
  s = await state();
  check('E raises selected (barge) chamber', s.turn === 2 && s.levels.length > 0);
  await press('ArrowRight');
  s = await state();
  check('cross after levelling', s.x === 3 && s.turn === 3, JSON.stringify(s));

  // Q lowers; restart resets
  await press('q');
  s = await state();
  check('Q lowers selected chamber', s.turn === 4);
  await press('r', 500);
  s = await state();
  check('R restarts dock I', s.turn === 0 && s.x === 1 && s.status === 'playing');

  // solver line wins dock I through the real UI action path
  await page.evaluate((actions) => {
    window.__drydock.start(1);
    for (const a of actions) window.__drydock.act(a);
  }, solve(LEVELS[0]).path);
  await page.locator('#end').waitFor({ state: 'visible', timeout: 15000 });
  s = await state();
  check('solver line wins dock I in par', s.status === 'won' && s.turn === LEVELS[0].par);
  check('end overlay with rank seal S',
    await page.locator('#end').isVisible() &&
    (await page.locator('#rank-seal').innerText()).trim() === 'S');

  // next dock button -> dock II
  await page.locator('#next-btn').click();
  await page.waitForTimeout(700);
  s = await state();
  check('next dock starts dock II', s.level === 2 && s.mode === 'playing');

  // pause / resume
  await press('p', 350);
  check('pause overlay', await page.locator('#pause').isVisible());
  await page.locator('#resume-btn').click();
  await page.waitForTimeout(300);
  s = await state();
  check('resume returns to play', s.mode === 'playing');

  // tide-window loss by waiting
  await page.evaluate(() => {
    window.__drydock.start(1);
    for (let i = 0; i < 25; i++) window.__drydock.act({ type: 'wait' });
  });
  await page.locator('#end').waitFor({ state: 'visible', timeout: 15000 });
  s = await state();
  check('waiting loses at tide window', s.status === 'lost' && s.turn === LEVELS[0].limit);
  check('loss overlay names the tide window',
    await page.locator('#end').isVisible() &&
    /tide window closes/.test(await page.locator('#end-title').innerText()));

  // deep link to dock III
  await game.goto('?level=3');
  s = await state();
  check('deep link ?level=3 starts dock III',
    s.level === 3 && s.mode === 'playing' && s.par === LEVELS[2].par);
  check('dock III HUD par/limit',
    (await page.locator('#turn-sub').innerText()).includes('par ' + LEVELS[2].par));

  // deep link to dock VI (M2 spike) + solver line wins it live
  await game.goto('?level=6');
  s = await state();
  check('deep link ?level=6 starts dock VI',
    s.level === 6 && s.mode === 'playing' && s.par === LEVELS[5].par);
  await page.evaluate((actions) => {
    window.__drydock.start(6);
    for (const a of actions) window.__drydock.act(a);
  }, solve(LEVELS[5]).path);
  await page.locator('#end').waitFor({ state: 'visible', timeout: 15000 });
  s = await state();
  check('solver line wins dock VI in par', s.status === 'won' && s.turn === LEVELS[5].par);

  // dock VII: tide chip live with forecast, leak/silt still sealed
  await game.goto('?level=7');
  check('dock VII tide chip live, leak/silt sealed',
    (await page.locator('#rule-chips .chip.live').count()) === 1 &&
    (await page.locator('#rule-chips .chip.sealed').count()) === 2 &&
    /tide → level \d in \d/.test(await page.locator('#rule-chips').innerText()));
  // dock X: all three chips live
  await game.goto('?level=10');
  check('dock X all rule chips live',
    (await page.locator('#rule-chips .chip.live').count()) === 3 &&
    /leak drains in \d/.test(await page.locator('#rule-chips').innerText()) &&
    /silt/.test(await page.locator('#rule-chips').innerText()));
  // solver line wins dock VII under the binding tide
  await page.evaluate((actions) => {
    window.__drydock.start(7);
    for (const a of actions) window.__drydock.act(a);
  }, solve(LEVELS[6]).path);
  await page.locator('#end').waitFor({ state: 'visible', timeout: 15000 });
  s = await state();
  check('solver line wins dock VII in par', s.status === 'won' && s.turn === LEVELS[6].par);

  // deep link to dock XII (finale dock) + solver line wins it
  await game.goto('?level=12');
  s = await state();
  check('deep link ?level=12 starts dock XII',
    s.level === 12 && s.mode === 'playing' && s.par === LEVELS[11].par);
  await page.evaluate((actions) => {
    window.__drydock.start(12);
    for (const a of actions) window.__drydock.act(a);
  }, solve(LEVELS[11]).path);
  await page.locator('#end').waitFor({ state: 'visible', timeout: 15000 });
  s = await state();
  check('solver line wins dock XII in par', s.status === 'won' && s.turn === LEVELS[11].par);

  // dock V gate pocket: sea-gate label carries the anchor seal
  await game.goto('?level=5');
  check('sea gate label emphasised',
    /sea gate/.test(await page.locator('#gate-label').innerText()));

  check('zero console/page errors', game.errors.length === 0, game.errors.join(' | '));
} finally {
  await game.close();
}

// portrait + ultrawide framing
for (const [w, h, label] of [[1080, 2340, 'portrait'], [2560, 1080, 'ultrawide']]) {
  const g = await launchGame({ width: w, height: h });
  try {
    await g.goto('?unlock=1');
    check(`${label} menu renders`, await g.page.locator('#menu').isVisible());
    await g.page.locator('.dock-card').first().click({ force: true });
    await g.page.waitForTimeout(700);
    const s = await g.page.evaluate(() => window.__drydock.state());
    check(`${label} dock I playing`, s.mode === 'playing' && s.level === 1);
    check(`${label} zero errors`, g.errors.length === 0, g.errors.join(' | '));
  } finally {
    await g.close();
  }
}

process.exit(summary() ? 1 : 0);
