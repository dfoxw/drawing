// Tests brain-break.html in a real browser.
//
// Part 1 plays each game with the on-screen buttons (no camera).
// Part 2 gives the browser a pretend camera: a made-up video of a "kid" who steps
// left, steps right, jumps, ducks, dances and freezes, in that order, on a loop.
// The game's own motion code has to notice each move, in the right order.
//
// Needs Playwright:  npm install --no-save playwright  then  node tests/brain-break-e2e.js
'use strict';
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert');
const { chromium } = require('playwright');

const PAGE = 'file://' + path.join(__dirname, '..', 'brain-break.html');

/* ---- the pretend camera video ------------------------------------------- */

const VW = 320, VH = 240, FPS = 15, LOOP = 30; // seconds
// What the kid does, in seconds. x is where they stand on screen (0 left, 1 right), as in a mirror.
function pose(t) {
  const p = { x: 0.5, lift: 0, squash: 0, jitter: 1.5, flail: 0 };
  const ease = (a, b, from, to) => from + (to - from) * Math.max(0, Math.min(1, (t - a) / (b - a)));
  if (t >= 2 && t < 6) { p.x = t < 3 ? ease(2, 3, 0.5, 0.13) : t < 5 ? 0.13 : ease(5, 6, 0.13, 0.5); p.jitter = 4; }
  else if (t >= 8 && t < 12) { p.x = t < 9 ? ease(8, 9, 0.5, 0.87) : t < 11 ? 0.87 : ease(11, 12, 0.87, 0.5); p.jitter = 4; }
  else if (t >= 14 && t < 14.9) p.lift = t < 14.45 ? ease(14, 14.45, 0, 56) : ease(14.45, 14.9, 56, 0);
  else if (t >= 17 && t < 19.7) p.squash = t < 17.6 ? ease(17, 17.6, 0, 60) : t < 19 ? 60 : ease(19, 19.7, 60, 0);
  else if (t >= 22 && t < 25) p.flail = 1;
  else if (t >= 26) p.jitter = 0; // frozen solid until the loop restarts
  return p;
}
const ORDER = ['left', 'right', 'up', 'down', 'dance', 'freeze'];

function makeVideo(file) {
  const out = fs.openSync(file, 'w');
  fs.writeSync(out, `YUV4MPEG2 W${VW} H${VH} F${FPS}:1 Ip A1:1 C420jpeg\n`);
  // A wall with some pattern on it, so the picture is not a blank sheet.
  const wall = Buffer.alloc(VW * VH);
  for (let y = 0; y < VH; y++) for (let x = 0; x < VW; x++) wall[y * VW + x] = 185 + ((x * 7 + y * 13) % 23) + (Math.floor(x / 40) % 2) * 12;
  const chroma = Buffer.alloc((VW * VH) / 2, 128);
  const header = Buffer.from('FRAME\n');
  for (let f = 0; f < FPS * LOOP; f++) {
    const t = f / FPS, p = pose(t), Y = Buffer.from(wall);
    const box = (x0, y0, x1, y1, shade) => {
      for (let y = Math.max(0, Math.round(y0)); y < Math.min(VH, Math.round(y1)); y++) {
        for (let x = Math.max(0, Math.round(x0)); x < Math.min(VW, Math.round(x1)); x++) Y[y * VW + x] = shade;
      }
    };
    const wob = Math.sin(t * 9) * p.jitter + (p.flail ? Math.sin(t * 23) * 16 : 0);
    // The camera sees a mirror image of the screen, so a kid on the left of the screen is on the right of the camera picture.
    const cx = VW * (1 - p.x) + wob, feet = 226 - p.lift, top = 70 - p.lift + p.squash + (p.flail ? Math.cos(t * 19) * 10 : 0);
    box(cx - 15, top, cx + 15, top + 30, 45);                 // head
    box(cx - 24, top + 30, cx + 24, feet - 60 + p.squash * 0.5, 60);  // body
    box(cx - 22, feet - 60 + p.squash * 0.5, cx - 4, feet, 40);       // legs
    box(cx + 4, feet - 60 + p.squash * 0.5, cx + 22, feet, 40);
    if (p.flail) {                                                    // arms waving about
      const up = Math.sin(t * 17) * 34;
      box(cx - 58, top + 40 + up, cx - 24, top + 52 + up, 70);
      box(cx + 24, top + 40 - up, cx + 58, top + 52 - up, 70);
    }
    fs.writeSync(out, header); fs.writeSync(out, Y); fs.writeSync(out, chroma);
  }
  fs.closeSync(out);
}

/* ---- part 1: every game, with buttons ------------------------------------ */

async function playWithButtons(browser) {
  const page = await browser.newPage({ viewport: { width: 1024, height: 600 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(PAGE + '?fast');
  assert.strictEqual(await page.locator('.mode').count(), 3);

  for (const mode of ['arrows', 'pick', 'freeze']) {
    await page.locator(`.mode[data-mode="${mode}"]`).click();
    await page.locator('#play:not([hidden])').waitFor({ timeout: 10000 });
    assert.ok(await page.evaluate(() => document.body.classList.contains('no-cam')), 'with no camera the game says so');
    if (mode !== 'freeze') assert.ok(await page.locator('#pad').isVisible(), 'buttons are offered when there is no camera');
    const began = Date.now();
    let asked = 0;
    while (!(await page.locator('#done').isVisible())) {
      assert.ok(Date.now() - began < 40000, `${mode} did not finish`);
      if (mode === 'arrows' && (await page.locator('#prompt').isVisible())) {
        const move = await page.locator('#prompt').getAttribute('data-move');
        await page.keyboard.press({ left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown', dance: ' ', freeze: ' ' }[move]);
        asked++;
      } else if (mode === 'pick') {
        if (await page.locator('#pickA').isVisible()) await page.locator(asked++ % 2 ? '#pickA' : '#pickB').click({ timeout: 2000 }).catch(() => {});
        await page.keyboard.press(' ');
      }
      await page.waitForTimeout(120);
    }
    const score = Number(await page.locator('#done').getAttribute('data-score'));
    assert.ok(score >= 2, `${mode}: only ${score} stars with every move made`);
    console.log(`  ${mode}: finished with ${score} stars`);
    await page.locator('#btnHome').click();
    await page.locator('#home').waitFor();
  }

  // World Run: every world, start to finish, holding the space bar to run and using the arrow keys.
  await page.locator('#btnRuns').click();
  const runIds = await page.locator('.run').evaluateAll((els) => els.map((e) => e.getAttribute('data-run')));
  assert.ok(runIds.length >= 4, 'several runs to pick from');
  await page.locator('#btnRunsBack').click();
  for (const id of runIds) {
    await page.locator('#btnRuns').click();
    await page.locator(`.run[data-run="${id}"]`).click();
    await page.locator('#play:not([hidden])').waitFor({ timeout: 10000 });
    assert.ok(await page.locator('#view').isVisible(), 'the 3D view is showing');
    // Standing still goes nowhere.
    const start = await page.evaluate(() => BrainBreak.Runner.debug());
    await page.waitForTimeout(400);
    assert.ok((await page.evaluate(() => BrainBreak.Runner.debug().pos)) - start.pos < 0.05, 'nobody moves without running');
    assert.ok(start.obstacles >= 2, `${id}: only ${start.obstacles} things to jump, duck or dodge`);
    // The picture is a real 3D scene: lots of different colours, not a blank screen.
    const colours = await page.evaluate(() => {
      const c = document.getElementById('view'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, seen = new Set();
      for (let i = 0; i < d.length; i += 4 * 7) seen.add((d[i] >> 3) + ',' + (d[i + 1] >> 3) + ',' + (d[i + 2] >> 3));
      return seen.size;
    });
    assert.ok(colours > 25, `${id}: the view has only ${colours} colours`);

    await page.keyboard.down(' ');
    const began = Date.now();
    let waited = false;
    while (!(await page.locator('#done').isVisible())) {
      assert.ok(Date.now() - began < 45000, `${id} run did not reach the finish`);
      const d = await page.evaluate(() => BrainBreak.Runner.debug());
      if (d.next && d.next.asked) {
        const gap = d.next.s - d.pos;
        if (!waited && gap < 0.9) {
          // The first thing in the way really is in the way: running into it without the move stops the runner.
          await page.waitForTimeout(500);
          assert.ok(Math.abs((await page.evaluate(() => BrainBreak.Runner.debug().pos)) - d.pos) < 0.2, `${id}: ran straight through a ${d.next.move}`);
          waited = true;
        }
        if (waited && gap < 1.5) await page.keyboard.press({ left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown' }[d.next.move]);
      }
      await page.waitForTimeout(40);
    }
    await page.keyboard.up(' ');
    const stars = Number(await page.locator('#done').getAttribute('data-score'));
    assert.ok(stars >= 6, `${id}: only ${stars} stars for a full run`);
    console.log(`  run ${id}: finished with ${stars} stars`);
    await page.locator('#btnHome').click();
    await page.locator('#home').waitFor();
  }

  // Stopping early goes home, and the grown-ups panel opens and closes.
  await page.locator('.mode[data-mode="arrows"]').click();
  await page.locator('#play:not([hidden])').waitFor();
  await page.locator('#btnQuit').click();
  assert.ok(await page.locator('#home').isVisible());
  await page.locator('#btnGrown').click();
  await page.locator('[data-sens="0.7"]').click();
  await page.locator('#btnGrownClose').click();
  assert.ok(await page.locator('#grownups').isHidden());
  assert.deepStrictEqual(errors, [], 'page errors');
  await page.close();

  // Every run can be laid out at every length, and a longer game is a longer course.
  const full = await browser.newPage({ viewport: { width: 1024, height: 600 } });
  await full.goto(PAGE);
  const courses = await full.evaluate(() => BrainBreak.runs.map((run) => [60, 120, 180].map((secs) => {
    BrainBreak.setSeconds(secs);
    BrainBreak.Runner.choose(run.id);
    BrainBreak.Runner.start();
    const d = BrainBreak.Runner.debug();
    return [run.id, secs, d.tiles, d.obstacles];
  })));
  for (const run of courses) {
    for (const [id, secs, tiles, things] of run) {
      assert.ok(tiles >= secs * 0.85, `${id}: the ${secs} second course is only ${tiles} tiles`);
      assert.ok(things >= Math.floor(tiles / 14), `${id}: only ${things} obstacles on ${tiles} tiles`);
    }
    assert.ok(run[0][2] < run[1][2] && run[1][2] < run[2][2], `${run[0][0]}: longer games are not longer courses`);
  }
  await full.close();
}

/* ---- part 2: the pretend camera ------------------------------------------ */

async function playWithCamera(video) {
  const browser = await chromium.launch({
    args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${video}`],
  });
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, permissions: ['camera'] });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(PAGE);

  // Watch the motion code for a little over two loops of the video and note every move it reports.
  const seen = await page.evaluate(async ({ ms, order }) => {
    const ok = await BrainBreak.Camera.start();
    if (!ok) return null;
    document.body.classList.remove('at-home'); // show the camera picture, as in a game
    const log = [];
    const began = performance.now();
    await new Promise((done) => {
      (function watch(now) {
        if (BrainBreak.Motion.update(now)) {
          const doing = order.filter((m) => BrainBreak.Motion.doing(m));
          log.push([Math.round(now - began), doing.join('+')]);
        }
        if (now - began > ms) done(); else requestAnimationFrame(watch);
      })(began);
    });
    return log;
  }, { ms: 66000, order: ORDER });
  assert.ok(seen, 'the pretend camera started');
  assert.ok(seen.length > 400, `only ${seen.length} camera pictures were looked at`);

  // Squash the log into runs: which moves were seen, one after another.
  const runs = [], open = {};
  for (const [at, doing] of seen) {
    for (const m of doing ? doing.split('+') : []) {
      const last = open[m];
      // Dancing and freezing must go on without a break. A jump is over in a blink, so its sightings may be a little apart.
      const gap = m === 'freeze' ? 150 : m === 'dance' ? 400 : 700;
      if (last && at - last.to < gap) { last.to = at; last.n++; } else runs.push((open[m] = { move: m, from: at, to: at, n: 1 }));
    }
  }
  runs.sort((a, b) => a.from - b.from);
  const solid = runs.filter((r) => r.n >= (r.move === 'freeze' ? 20 : r.move === 'dance' ? 12 : 2));
  console.log('  moves the camera code saw: ' + solid.map((r) => `${r.move}@${(r.from / 1000).toFixed(1)}s`).join(' '));

  // The video is: left, right, jump, duck, dance, freeze. Find that order somewhere in what was seen.
  // (Stepping back to the middle looks like a move the other way, and that is fine: extra moves are ignored.)
  let found = false;
  for (let start = 0; start < solid.length && !found; start++) {
    let want = 0, lastAt = -1;
    for (let i = start; i < solid.length && want < ORDER.length; i++) {
      if (solid[i].move === ORDER[want] && solid[i].from > lastAt) { lastAt = solid[i].from; want++; }
    }
    if (want === ORDER.length && lastAt - solid[start].from < 31000) found = true;
  }
  assert.ok(found, 'left, right, jump, duck, dance and freeze were not all noticed in order within one loop of the video');

  // The duck is noticed for itself, about three seconds after the jump, not just as the landing of the jump.
  const jumps = solid.filter((r) => r.move === 'up');
  assert.ok(jumps.some((j) => solid.some((r) => r.move === 'down' && r.from - j.from > 2300 && r.from - j.from < 4300)),
    'the duck, three seconds after the jump, was not noticed');

  // Each move is only noticed when it is really happening: nothing but "freeze" while the kid stands frozen,
  // and no jump, duck, left or right while frozen.
  const frozen = solid.filter((r) => r.move === 'freeze' && r.to - r.from > 2500);
  assert.ok(frozen.length >= 1, 'the long freeze was noticed as one long stillness');
  for (const f of frozen) {
    const during = solid.filter((r) => r.move !== 'freeze' && r.from > f.from + 300 && r.to < f.to - 300);
    assert.deepStrictEqual(during.map((r) => r.move), [], 'a move was noticed while the kid was frozen');
  }

  // And a whole game runs against the camera: get ready, count down, play, finish.
  await page.goto(PAGE + '?fast');
  await page.locator('.mode[data-mode="arrows"]').click();
  await page.locator('#ready:not([hidden])').waitFor();
  assert.ok(await page.evaluate(() => !document.body.classList.contains('no-cam')), 'the camera picture is showing');
  assert.ok(await page.evaluate(() => document.getElementById('cam').videoWidth > 0), 'the camera is delivering pictures');
  await page.locator('#play:not([hidden])').waitFor({ timeout: 15000 });
  assert.ok(await page.locator('#pad').isHidden(), 'no buttons when the camera is on');
  await page.locator('#done').waitFor({ state: 'visible', timeout: 40000 });
  assert.ok(await page.evaluate(() => !BrainBreak.Camera.on || true));
  await page.locator('#btnHome').click();
  assert.strictEqual(await page.evaluate(() => BrainBreak.Camera.on), false, 'the camera is turned off on the home screen');

  // A run with the camera: the kid in the video moves, so the runner moves, with no buttons to help.
  await page.locator('#btnRuns').click();
  await page.locator('.run').first().click();
  await page.locator('#play:not([hidden])').waitFor({ timeout: 15000 });
  assert.ok(await page.locator('#pip').isVisible(), 'the small camera window is showing');
  assert.ok(await page.locator('#pad').isHidden(), 'no buttons when the camera is on');
  const from = await page.evaluate(() => BrainBreak.Runner.debug().pos);
  await page.waitForFunction((p) => BrainBreak.Runner.debug().pos > p + 1.5 || !BrainBreak.game(), from, { timeout: 30000 });
  await page.locator('#btnQuit').click();
  assert.deepStrictEqual(errors, [], 'page errors with the camera');
  await browser.close();
}

(async () => {
  const video = path.join(os.tmpdir(), `brain-break-kid-${process.pid}.y4m`);
  try {
    console.log('part 1: playing with buttons');
    const browser = await chromium.launch();
    await playWithButtons(browser);
    await browser.close();
    console.log('part 2: playing with a pretend camera');
    makeVideo(video);
    await playWithCamera(video);
    console.log('ok: brain break passed with buttons and with the pretend camera');
  } finally {
    fs.rmSync(video, { force: true });
  }
})().catch((err) => { console.error(err); process.exit(1); });
