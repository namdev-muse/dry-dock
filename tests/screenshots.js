// The Dry Dock v0.4.0 — capture the README/doc screenshot set
// from the local build (menu, docks I-XII, sluice sequence,
// win, tide-window loss, size sweep).
import path from 'node:path';
import { launchGame, GAME_DIR } from './browser-harness.js';
import { LEVELS, solve } from '../physics.js';

const SHOTS = path.join(GAME_DIR, 'docs', 'screenshots');
const game = await launchGame({ width: 1280, height: 720 });
const { page } = game;
const press = async (k, ms = 340) => {
  await page.keyboard.press(k);
  await page.waitForTimeout(ms);
};

try {
  await game.goto('?unlock=1');
  await page.waitForTimeout(1000);
  await game.shot(path.join(SHOTS, 'menu-1280x720.png'));
  await page.locator('.dock-card').first().click();
  await page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'dock1-1280x720.png'));
  // move east, hit the unequal gate, raise, cross (motion seq)
  await press('ArrowRight');
  await press('ArrowRight');
  await game.shot(path.join(SHOTS, 'denial-1280x720.png'));
  await page.keyboard.press('e');
  await page.waitForTimeout(180);
  await game.shot(path.join(SHOTS, 'sluice-seq-1-1280x720.png'));
  await page.waitForTimeout(420);
  await game.shot(path.join(SHOTS, 'sluice-seq-2-1280x720.png'));
  await press('ArrowRight');
  await press('ArrowDown');
  await game.shot(path.join(SHOTS, 'dock1-mid-1280x720.png'));
  // win dock I on the solver line
  await page.evaluate((actions) => {
    window.__drydock.start(1);
    for (const a of actions) window.__drydock.act(a);
  }, solve(LEVELS[0]).path);
  await page.waitForTimeout(1500);
  await game.shot(path.join(SHOTS, 'win-1280x720.png'));
  await page.locator('#next-btn').click();
  await page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'dock2-1280x720.png'));
  await press('ArrowRight'); await press('e'); await press('ArrowRight');
  await game.shot(path.join(SHOTS, 'dock2-mid-1280x720.png'));
  await game.goto('?level=3');
  await page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'dock3-1280x720.png'));
  await press('ArrowDown'); await press('e'); await press('ArrowDown');
  await game.shot(path.join(SHOTS, 'dock3-mid-1280x720.png'));
  for (const n of [4, 5, 6, 7, 8, 9, 10, 12]) {
    await game.goto('?level=' + n);
    await page.waitForTimeout(900);
    await game.shot(path.join(SHOTS, 'dock' + n + '-1280x720.png'));
  }
  // dock VI mid-line: half the solver path spent
  await page.evaluate((actions) => {
    window.__drydock.start(6);
    for (const a of actions) window.__drydock.act(a);
  }, solve(LEVELS[5]).path.slice(0, 13));
  await page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'dock6-mid-1280x720.png'));
  // dock XII mid-line (late-game evidence) + dock V gate pocket
  await page.evaluate((actions) => {
    window.__drydock.start(12);
    for (const a of actions) window.__drydock.act(a);
  }, solve(LEVELS[11]).path.slice(0, 20));
  await page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'dock12-mid-1280x720.png'));
  await page.evaluate((actions) => {
    window.__drydock.start(5);
    for (const a of actions) window.__drydock.act(a);
  }, solve(LEVELS[4]).path.slice(0, -3));
  await page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'dock5-gatepocket-1280x720.png'));
  // dock X mid-line: all three systems binding (M4 evidence)
  await page.evaluate((actions) => {
    window.__drydock.start(10);
    for (const a of actions) window.__drydock.act(a);
  }, solve(LEVELS[9]).path.slice(0, 18));
  await page.waitForTimeout(900);
  await game.shot(path.join(SHOTS, 'dock10-mid-1280x720.png'));
  // tide-window loss
  await page.evaluate(() => {
    window.__drydock.start(1);
    for (let i = 0; i < 25; i++) window.__drydock.act({ type: 'wait' });
  });
  await page.waitForTimeout(1500);
  await game.shot(path.join(SHOTS, 'tide-loss-1280x720.png'));
  console.log('screenshots done, errors:', game.errors.length);
  if (game.errors.length) console.error(game.errors.join('\n'));
} finally {
  await game.close();
}

const portrait = await launchGame({ width: 1080, height: 2340 });
try {
  await portrait.goto('?unlock=1');
  await portrait.page.waitForTimeout(900);
  await portrait.shot(path.join(SHOTS, 'menu-1080x2340.png'));
  await portrait.page.locator('.dock-card').first().click({ force: true });
  await portrait.page.waitForTimeout(900);
  await portrait.shot(path.join(SHOTS, 'dock1-1080x2340.png'));
} finally {
  await portrait.close();
}

const wide = await launchGame({ width: 2560, height: 1080 });
try {
  await wide.goto('?unlock=1');
  await wide.page.waitForTimeout(900);
  await wide.shot(path.join(SHOTS, 'menu-2560x1080.png'));
  await wide.goto('?level=2');
  await wide.page.waitForTimeout(900);
  await wide.shot(path.join(SHOTS, 'dock2-2560x1080.png'));
} finally {
  await wide.close();
}
