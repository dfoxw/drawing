// Family sync, tested with real browsers standing in for the family's devices
// and a stand-in for the cloud database (tests/mock-cloud.js).
// Needs Playwright:  npm install --no-save playwright  then  node tests/sync-e2e.js
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { chromium } = require('playwright');
const { createMockCloud } = require('./mock-cloud');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const FAMILY = 'fox-family-test-1';
const cloud = createMockCloud({ allow: (family) => family === FAMILY });
let cloudUrl = '';

// The app, with its sync settings pointed at the stand-in cloud.
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  if (url === '/sync/config.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(`window.DC_SYNC_CONFIG = ${JSON.stringify({ projectId: 'demo', apiKey: 'test-key', endpoint: cloudUrl })};`);
    return;
  }
  if (url === '/sw.js') { res.writeHead(404).end(); return; } // keep page loads uncached in this test
  const file = path.join(root, url.replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

let base = '';
const settled = () => { const s = DCSync.status(); return s.mode === 'ok' && s.waiting === 0; };

async function device(browser) {
  const context = await browser.newContext({ viewport: { width: 1024, height: 700 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  await page.goto(base + 'index.html');
  await page.locator('.profile-card').first().waitFor();
  return { context, page, errors };
}
async function turnOn(page, password) {
  await page.locator('#btnSync').click();
  await page.locator('#syncPassword').fill(password);
  await page.locator('#btnSyncOn').click();
}
async function sync(page) {
  await page.evaluate(() => DCSync.syncNow());
  await page.waitForFunction(settled, null, { timeout: 15000 });
}
async function names(page) { return page.locator('.profile-card .profile-name').allTextContents(); }
async function cardNote(page, kid) { return page.locator('.profile-card', { hasText: kid }).locator('.profile-meta').textContent(); }
async function paint(page) {
  const r = await page.locator('#paintCanvas').boundingBox();
  await page.mouse.move(r.x + r.width * 0.45, r.y + r.height * 0.55);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.55, r.y + r.height * 0.6, { steps: 10 });
  await page.mouse.up();
}
async function paintedPixels(page) {
  return page.evaluate(() => {
    const c = document.getElementById('paintCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n++;
    return n;
  });
}
// Draw the first lesson by tracing each step.
async function drawFirstLesson(page) {
  await page.locator('.card').first().locator('.star').first().click();
  const steps = await page.evaluate(() => DrawApp.debug.session().lesson.steps.length);
  for (let i = 0; i < steps; i++) {
    const strokes = await page.evaluate((n) => {
      const NS = 'http://www.w3.org/2000/svg', svg = document.body.appendChild(document.createElementNS(NS, 'svg'));
      const r = document.getElementById('ink-line').getBoundingClientRect();
      const out = DrawApp.debug.session().lesson.steps[n].strokes.map((d) => {
        const p = svg.appendChild(document.createElementNS(NS, 'path'));
        p.setAttribute('d', d);
        const len = p.getTotalLength(), k = Math.max(2, Math.round(len / 10)), pts = [];
        for (let j = 0; j <= k; j++) { const q = p.getPointAtLength((len * j) / k); pts.push([r.left + (q.x / 400) * r.width, r.top + (q.y / 400) * r.height]); }
        return pts;
      });
      svg.remove();
      return out;
    }, i);
    for (const pts of strokes) {
      await page.mouse.move(pts[0][0], pts[0][1]);
      await page.mouse.down();
      for (const q of pts.slice(1)) await page.mouse.move(q[0], q[1]);
      await page.mouse.up();
    }
    // A traced step moves on by itself.
    await page.waitForFunction((s) => DrawApp.debug.session().step > s, i, { timeout: 5000 });
  }
  await page.locator('#btn-next').click({ force: true });      // finish colouring
  await page.locator('#world-stage .thing.drawn').first().waitFor();   // it moves into the world
}

async function run() {
  await new Promise((ok) => cloud.server.listen(0, '127.0.0.1', ok));
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  cloudUrl = `http://127.0.0.1:${cloud.server.address().port}/v1`;
  base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();

  /* ---- The laptop: the kids have been playing here for a while, with no sync ---- */
  const A = await device(browser);
  await A.page.locator('.profile-card').first().click();           // Logan
  await A.page.locator('#btnHubColor').click();
  await A.page.locator('.gallery-card').nth(2).click();            // the fire truck
  await paint(A.page);
  await A.page.locator('#btnDone').click();
  await A.page.locator('#btnPickAnother').click();
  await A.page.locator('#btnGalleryHome').click();
  await A.page.locator('#btnHubDraw').click();
  await A.page.locator('#world-stage .thing').first().waitFor();
  await A.page.locator('#btn-view').click();                       // the plain list of pictures
  await A.page.locator('#lesson-list .card').first().waitFor();
  await drawFirstLesson(A.page);
  await A.page.locator('#btn-hub').click();
  await A.page.locator('#btnHubSwitch').click();
  await A.page.locator('.profile-card.add-card').click();
  await A.page.locator('#newProfileName').fill('Mia');
  await A.page.locator('#btnSaveProfile').click();
  assert.strictEqual(cloud.counts.commit + cloud.counts.runQuery, 0, 'nothing is sent anywhere until sync is turned on');

  // Turning sync on uploads everything that was already there.
  await turnOn(A.page, 'Fox Family Test 1');                        // typed loosely: tidied to fox-family-test-1
  await A.page.waitForFunction(settled, null, { timeout: 15000 });
  let ids = cloud.ids(FAMILY);
  assert.ok(ids.includes('art:logan|fire_truck'), 'the colored page is in the cloud: ' + ids);
  assert.ok(ids.includes('star:logan:house'), 'the star is in the cloud');
  assert.ok(ids.some((i) => /^drawing:logan:/.test(i)), 'the drawing is in the cloud');
  assert.ok(ids.some((i) => /^kid:kid_/.test(i)), 'the added kid is in the cloud');
  assert.ok((await A.page.locator('#syncStatus').textContent()).startsWith('On.'));
  await A.page.locator('#btnSyncClose').click();

  /* ---- The tablet: brand new, turns sync on, and everything arrives ---- */
  const B = await device(browser);
  await turnOn(B.page, FAMILY);
  await B.page.waitForFunction(settled, null, { timeout: 15000 });
  await B.page.locator('#btnSyncClose').click();
  assert.ok((await names(B.page)).includes('Mia'), 'the added kid appears');
  assert.ok((await cardNote(B.page, 'Logan')).includes('1 picture'), 'Logan shows a colored page');
  await B.page.locator('.profile-card').first().click();
  assert.ok((await B.page.locator('#hubDrawMeta').textContent()).includes('1 star'), 'the star arrives');
  await B.page.locator('#btnHubColor').click();
  assert.strictEqual(await B.page.locator('.grade-pill').count(), 1, 'the grade arrives');
  await B.page.locator('.gallery-card').nth(2).click();
  await B.page.waitForFunction(() => {
    const c = document.getElementById('paintCanvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i] > 0) return true;
    return false;
  }, null, { timeout: 5000 });
  assert.ok((await paintedPixels(B.page)) > 500, 'the coloring itself arrives');
  await B.page.locator('#btnBack').click();
  await B.page.locator('#btnGalleryHome').click();
  await B.page.locator('#btnHubDraw').click();
  await B.page.locator('#world-stage .thing').first().waitFor();
  await B.page.locator('.place-tab[data-place="town"]').click();
  assert.strictEqual(await B.page.locator('.thing.drawn[data-lesson="house"]').count(), 1, "the drawing lives in the tablet's world too");
  await B.page.locator('#btn-view').click();
  await B.page.locator('#lesson-list .card').first().waitFor();
  assert.strictEqual(await B.page.locator('.star.earned').count(), 1);
  await B.page.locator('#btn-gallery').click();
  assert.strictEqual(await B.page.locator('.picture-card').count(), 1, 'the drawing arrives');

  // When nothing has changed, checking for news costs one small request.
  const before = Object.assign({}, cloud.counts);
  await sync(B.page);
  assert.deepStrictEqual([cloud.counts.runQuery - before.runQuery, cloud.counts.commit - before.commit, cloud.counts.batchGet - before.batchGet], [1, 0, 0]);

  /* ---- Deleting on one device deletes everywhere, and it stays deleted ---- */
  await B.page.locator('.picture-card').first().click();
  const del = await B.page.locator('#btn-view-delete').boundingBox();
  await B.page.mouse.move(del.x + del.width / 2, del.y + del.height / 2);
  await B.page.mouse.down();
  await B.page.waitForTimeout(1100);
  await B.page.mouse.up();
  await B.page.locator('#btn-gallery-home').click();
  await B.page.locator('#btn-hub').click();
  await B.page.locator('#btnHubSwitch').click();
  await B.page.locator('.profile-card', { hasText: 'Mia' }).locator('button').click();   // remove Mia (confirm is accepted)
  await sync(B.page);
  await sync(A.page);
  assert.ok(!(await names(A.page)).includes('Mia'), 'the removed kid disappears from the laptop, which was showing the kid list');
  assert.strictEqual(await A.page.evaluate(() => JSON.parse(localStorage.getItem('lets-draw-v1:logan')).gallery.length), 0, 'the deleted drawing is gone from the laptop');
  await sync(B.page);
  await sync(A.page);
  assert.ok(!(await names(B.page)).includes('Mia') && !(await names(A.page)).includes('Mia'), 'and nothing brings them back');

  /* ---- No internet: keep playing, and it catches up later ---- */
  await B.context.setOffline(true);
  await B.page.locator('.profile-card').nth(1).click();            // Keller
  await B.page.locator('#btnHubColor').click();
  await B.page.locator('.gallery-card').nth(4).click();
  await paint(B.page);
  await B.page.locator('#btnBack').click();
  assert.ok(await B.page.locator('.progress-pill').count() === 1, 'the coloring is saved on the tablet with no internet');
  await B.page.evaluate(() => DCSync.syncNow());
  const off = await B.page.evaluate(() => DCSync.status());
  assert.strictEqual(off.mode, 'offline');
  assert.ok(off.waiting >= 1, 'the change waits');
  await B.context.setOffline(false);
  await B.page.waitForFunction(settled, null, { timeout: 15000 }); // the tablet notices the internet is back by itself
  await sync(A.page);
  assert.ok((await cardNote(A.page, 'Keller')).includes('1 picture'), "Keller's page reaches the laptop");

  /* ---- Stars: two devices at once never cost a kid a star ---- */
  await B.page.evaluate(() => {
    const d = JSON.parse(localStorage.getItem('lets-draw-v1:logan'));
    d.progress.house = 3;
    localStorage.setItem('lets-draw-v1:logan', JSON.stringify(d));
    DCSync.touch('star:logan:house');
  });
  await B.page.waitForTimeout(20);
  await A.page.evaluate(() => {               // a little later, the laptop records a lower level
    const d = JSON.parse(localStorage.getItem('lets-draw-v1:logan'));
    d.progress.house = 2;
    localStorage.setItem('lets-draw-v1:logan', JSON.stringify(d));
    DCSync.touch('star:logan:house');
  });
  await sync(B.page);
  await sync(A.page);
  await sync(B.page);
  const level = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('lets-draw-v1:logan')).progress.house);
  assert.deepStrictEqual([await level(A.page), await level(B.page)], [3, 3], 'the higher level wins on both');

  /* ---- The newer coloring of the same page wins ---- */
  await A.page.locator('.profile-card').first().click();
  await A.page.locator('#btnHubColor').click();
  await A.page.locator('.gallery-card').nth(2).click();
  await A.page.waitForTimeout(400);
  const paintedBefore = await paintedPixels(A.page);
  const r = await A.page.locator('#paintCanvas').boundingBox();
  await A.page.mouse.move(r.x + r.width * 0.3, r.y + r.height * 0.3);
  await A.page.mouse.down();
  await A.page.mouse.move(r.x + r.width * 0.36, r.y + r.height * 0.34, { steps: 8 });
  await A.page.mouse.up();
  await A.page.locator('#btnBack').click();
  await sync(A.page);
  await sync(B.page);
  await B.page.locator('#btnSwitchKid').click();
  await B.page.locator('.profile-card').first().click();
  await B.page.locator('#btnHubColor').click();
  await B.page.locator('.gallery-card').nth(2).click();
  await B.page.waitForTimeout(600);
  assert.ok((await paintedPixels(B.page)) > paintedBefore, 'the extra coloring reaches the tablet');

  /* ---- A device with the wrong password gets nothing ---- */
  const C = await device(browser);
  await turnOn(C.page, 'someone-elses-family');
  await C.page.waitForFunction(() => DCSync.status().mode === 'denied', null, { timeout: 15000 });
  assert.ok((await C.page.locator('#syncStatus').textContent()).includes('did not accept'));
  await C.page.locator('#btnSyncClose').click();
  assert.ok((await cardNote(C.page, 'Logan')).includes('Ready'), 'nothing was downloaded');

  /* ---- Turning sync off keeps everything on the device ---- */
  await B.page.locator('#btnBack').click();
  await B.page.locator('#btnSwitchKid').click();
  await B.page.locator('#btnSync').click();
  await B.page.locator('#btnSyncOff').click();
  await B.page.locator('#btnSyncClose').click();
  assert.ok((await cardNote(B.page, 'Logan')).includes('1 picture'), 'still there after turning sync off');
  assert.strictEqual((await B.page.evaluate(() => DCSync.status())).mode, 'off');

  for (const d of [A, B, C]) assert.deepStrictEqual(d.errors, [], 'page errors');
  await browser.close();
  console.log(`ok: family sync passed (${cloud.counts.writes} uploads, ${cloud.counts.reads} reads against the stand-in cloud)`);
}

function stop() { server.close(); cloud.server.close(); }
run().then(stop, (err) => { console.error(err); stop(); process.exit(1); });
