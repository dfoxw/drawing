// Tests the "Fly" door: from the home screen into Helicopter Hills
// (helicopter-hills.html, a flying game in one file) and back again.
// Needs Playwright:  npm install --no-save playwright  then  node tests/fly-e2e.js
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

// The game draws in 3D. A machine with no graphics card needs the software renderer.
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const SIZES = { tablet: { width: 1280, height: 800 }, upright: { width: 800, height: 1280 }, phone: { width: 390, height: 844 } };
const shots = process.env.SHOTS;   // a folder for pictures, if wanted

const box = (page, sel) => page.locator(sel).boundingBox();
const apart = (a, b) => a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y;

(async () => {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ args: ARGS });
  let failures = 0;
  const check = (name, fn) => fn().then(() => console.log('PASS ', name), (e) => { failures++; console.log('FAIL ', name, '-', e.message.split('\n')[0]); });

  for (const [name, viewport] of Object.entries(SIZES)) {
    const context = await browser.newContext({ viewport, hasTouch: true });
    const page = await context.newPage();
    const errors = [], outside = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    page.on('request', (r) => { if (!/^(data|blob):/.test(r.url()) && !r.url().startsWith(base)) outside.push(r.url()); });

    await page.goto(base + 'index.html');
    await page.locator('.profile-card').first().click();
    await page.locator('#hubScreen.active').waitFor();
    const kid = await page.locator('#hubTitle').textContent();
    if (shots) await page.screenshot({ path: path.join(shots, `fly_${name}_1_home.png`) });

    await check(`${name}: the home screen has three doors, none overlapping, all on the page`, async () => {
      const doors = [await box(page, '#btnHubDraw'), await box(page, '#btnHubColor'), await box(page, '#btnHubFly')];
      for (const d of doors) assert.ok(d && d.width > 120 && d.height > 120 && d.x >= 0 && d.x + d.width <= viewport.width + 1, 'a door is missing, tiny or off the side');
      assert.ok(apart(doors[0], doors[1]) && apart(doors[1], doors[2]) && apart(doors[0], doors[2]), 'doors overlap');
    });

    await page.locator('#btnHubFly').click();
    await check(`${name}: Fly opens Helicopter Hills, ready to play`, async () => {
      await page.waitForURL(/helicopter-hills\.html/);
      await page.locator('#start:not(.loading)').waitFor({ state: 'visible', timeout: 120000 });
    });
    await page.tap('#start', { force: true });
    await page.waitForTimeout(2500);
    if (shots) await page.screenshot({ path: path.join(shots, `fly_${name}_2_game.png`) });

    await check(`${name}: it is flying`, async () => {
      const a = await page.evaluate(() => ({ playing: window.__game.state.playing, x: window.__game.state.x, z: window.__game.state.z }));
      await page.waitForTimeout(1500);
      const b = await page.evaluate(() => ({ x: window.__game.state.x, z: window.__game.state.z }));
      assert.ok(a.playing && Math.hypot(b.x - a.x, b.z - a.z) > 1, 'the helicopter did not move');
    });

    await check(`${name}: sound, full screen and home buttons are on screen and apart`, async () => {
      const all = [];
      for (const sel of ['#mute', '#full', '#home', '#boost', '#drop', '#honk', '#counters']) {
        const b = await box(page, sel);
        assert.ok(b && b.x >= 0 && b.y >= 0 && b.x + b.width <= viewport.width + 1 && b.y + b.height <= viewport.height + 1, sel + ' is missing or off the screen');
        all.push([sel, b]);
      }
      for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) assert.ok(apart(all[i][1], all[j][1]), all[i][0] + ' overlaps ' + all[j][0]);
    });

    await check(`${name}: the full screen button fills the screen and gives it back`, async () => {
      // On a touch screen the play button already filled the screen, so start from whichever it is.
      const was = await page.evaluate(() => !!document.fullscreenElement);
      for (const want of [!was, was]) {
        await page.tap('#full');
        await page.waitForFunction((w) => !!document.fullscreenElement === w, want, { timeout: 5000 });
        await page.waitForFunction((w) => document.querySelector('#full').classList.contains('filled') === w, want, { timeout: 5000 });
      }
    });

    await check(`${name}: the house goes back to the same kid's home screen`, async () => {
      await page.tap('#home');
      await page.locator('#hubScreen.active').waitFor({ timeout: 20000 });
      assert.strictEqual(await page.locator('#hubTitle').textContent(), kid);
    });

    await check(`${name}: the Fly door shows that kid's sticker count once there are stickers`, async () => {
      const id = await page.evaluate(() => JSON.parse(localStorage.getItem('dc_kid')).id);
      assert.ok((await page.locator('#hubFlyMeta').textContent()).includes('Helicopter Hills'), 'no stickers yet');
      await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ v: 1, stickers: { sheep: 1, dragon: 1, bell: 1 } })), 'helihills-v1:' + id);
      await page.goto('about:blank');   // so that coming back is a fresh load, as it is from the game
      await page.goto(base + 'index.html#hub');
      await page.locator('#hubScreen.active').waitFor();
      assert.ok((await page.locator('#hubFlyMeta').textContent()).includes('3 stickers'));
      await page.locator('#btnHubFly').click();
      await page.waitForURL(new RegExp('helicopter-hills\\.html\\?home=index\\.html%23hub&kid=' + id + '$'));
    });

    await check(`${name}: nothing went wrong and nothing came from outside`, async () => {
      assert.deepStrictEqual(errors, []);
      assert.deepStrictEqual(outside, []);
    });
    await context.close();
  }

  // Opened by itself, as on a tablet from a saved file, there is no house button.
  const page = await (await browser.newContext({ viewport: SIZES.tablet, hasTouch: true })).newPage();
  await page.goto(base + 'helicopter-hills.html');
  await page.locator('#start:not(.loading)').waitFor({ state: 'visible', timeout: 120000 });
  await page.tap('#start', { force: true });
  await check('by itself: no house button, full screen button still there', async () => {
    assert.ok(await page.locator('#home').isHidden());
    assert.ok(await page.locator('#full').isVisible());
  });
  await page.goto(base + 'helicopter-hills.html?home=' + encodeURIComponent('https://example.com/'));
  await page.locator('#start:not(.loading)').waitFor({ state: 'visible', timeout: 120000 });
  await page.tap('#start', { force: true });
  await check('a home address on another site is ignored', async () => {
    assert.ok(await page.locator('#home').isHidden());
  });

  await browser.close();
  server.close();
  console.log(failures ? `FLY TEST FAILED (${failures})` : 'FLY TEST PASSED (0 failures)');
  process.exit(failures ? 1 : 0);
})();
