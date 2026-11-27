// Plays through every lesson in a real browser, the way a child would.
// Needs Playwright:  npm install --no-save playwright  then  node tests/e2e.js
'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { chromium } = require('playwright');

const root = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

// A tiny file server that lives only as long as this test.
const server = http.createServer((req, res) => {
  const file = path.join(root, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

const SCREENS = [
  { name: 'tablet landscape', width: 1024, height: 600 },
  { name: 'tablet portrait', width: 768, height: 1024 },
];

async function run() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${server.address().port}/index.html`;
  const browser = await chromium.launch();
  let checks = 0;

  for (const screen of SCREENS) {
    const context = await browser.newContext({ viewport: screen, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(url);

    const lessonCount = await page.evaluate(() => DrawApp.lessons.length);
    assert.ok(lessonCount >= 1);
    assert.strictEqual(await page.locator('.card').count(), lessonCount);

    for (let n = 0; n < lessonCount; n++) {
      for (const level of [1, 2, 3]) {
        const card = page.locator('.card').nth(n);
        if (level > 1) {
          assert.ok(!(await card.locator('.star').nth(level - 1).getAttribute('class')).includes('locked'),
            `level ${level} should be open once level ${level - 1} is done`);
        }
        if (level < 3) {
          assert.ok((await card.locator('.star').nth(level).getAttribute('class')).includes('locked'),
            `level ${level + 1} should be locked before level ${level} is done`);
        }
        await card.locator('.star').nth(level - 1).click();
        const info = await page.evaluate(() => {
          const s = DrawApp.debug.session();
          return { id: s.lesson.id, steps: s.lesson.steps.length, level: s.level };
        });
        assert.strictEqual(info.level, level);

        // The page must be a square that fits on screen.
        const box = await page.locator('#stage').boundingBox();
        assert.ok(Math.abs(box.width - box.height) < 1 && box.width > 250, `${screen.name}: page is ${box.width} x ${box.height}`);
        assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= screen.width && box.y + box.height <= screen.height);

        for (let step = 0; step < info.steps; step++) {
          assert.ok(await page.locator('#btn-next').isDisabled(), 'Next waits until something is drawn');
          await traceStep(page, step);
          const traced = await page.evaluate(() => DrawApp.debug.session().traced);
          // With dots to follow, a full trace is noticed. With no dots, nothing is judged.
          assert.strictEqual(traced, level < 3, `${info.id} level ${level} step ${step + 1}: traced = ${traced}`);
          await page.locator('#btn-next').click({ force: true });
        }

        // Colouring is optional: finish straight away on some runs, colour on others.
        assert.ok(await page.locator('#palette').isVisible());
        if (level === 1) {
          await page.locator('.swatch').nth(3).click();
          const r = await page.locator('#ink-line').boundingBox();
          await page.mouse.move(r.x + r.width * 0.4, r.y + r.height * 0.5);
          await page.mouse.down();
          await page.mouse.move(r.x + r.width * 0.6, r.y + r.height * 0.6, { steps: 10 });
          await page.mouse.up();
          assert.ok(await page.evaluate(() => DrawApp.debug.ink.strokes.some((s) => s.f === 1)), 'crayon stroke recorded');
        }
        await page.locator('#btn-next').click({ force: true });

        assert.ok(await page.locator('#alive .scene').isVisible(), 'the scene opens');
        await page.locator('#alive .scene').click({ position: { x: screen.width / 2, y: screen.height * 0.6 } });
        await page.locator('#btn-alive-home').click();
        assert.strictEqual(await page.evaluate((id) => DrawApp.store.level(id), info.id), level);
        checks++;
      }
    }

    // Everything drawn is in the gallery and survives a reload.
    await page.reload();
    await page.locator('#btn-gallery').click();
    assert.strictEqual(await page.locator('.picture-card').count(), lessonCount * 3);
    await page.locator('.picture-card').first().click();
    assert.ok(await page.locator('#viewer-canvas').isVisible());
    await page.locator('#btn-view-replay').click();
    await page.locator('#btn-view-play').click();
    assert.ok(await page.locator('#alive .scene').isVisible());
    await page.locator('#btn-alive-home').click();
    assert.ok(await page.locator('#gallery').isVisible(), 'back goes to the gallery');

    // Deleting needs a press and hold.
    await page.locator('.picture-card').first().click();
    await page.locator('#btn-view-delete').click();
    assert.ok(await page.locator('#viewer').isVisible(), 'a quick tap does not delete');
    const del = await page.locator('#btn-view-delete').boundingBox();
    await page.mouse.move(del.x + del.width / 2, del.y + del.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(1100);
    await page.mouse.up();
    assert.strictEqual(await page.locator('.picture-card').count(), lessonCount * 3 - 1);

    assert.deepStrictEqual(errors, [], `${screen.name}: page errors`);
    await context.close();
  }

  // Offline: after one visit the service worker can serve the app with the server gone.
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 });
  await page.waitForFunction(async () => (await (await caches.open('lets-draw-v1')).keys()).length >= 10, null, { timeout: 10000 });
  await context.setOffline(true);
  await page.reload();
  assert.ok((await page.locator('.card').count()) >= 1, 'the app opens offline');
  await context.close();

  await browser.close();
  console.log(`ok: ${checks} lesson run-throughs on ${SCREENS.length} screen sizes, gallery, delete and offline all passed`);
}

// Draw over each line of a step with a slightly wobbly hand.
async function traceStep(page, stepIndex) {
  const strokes = await page.evaluate((i) => {
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.body.appendChild(document.createElementNS(NS, 'svg'));
    const r = document.getElementById('ink-line').getBoundingClientRect();
    const out = DrawApp.debug.session().lesson.steps[i].strokes.map((d) => {
      const p = svg.appendChild(document.createElementNS(NS, 'path'));
      p.setAttribute('d', d);
      const len = p.getTotalLength(), n = Math.max(2, Math.round(len / 9)), pts = [];
      for (let k = 0; k <= n; k++) {
        const q = p.getPointAtLength((len * k) / n);
        pts.push([r.left + (q.x / 400) * r.width, r.top + (q.y / 400) * r.height]);
      }
      return pts;
    });
    svg.remove();
    return out;
  }, stepIndex);
  let t = 0;
  for (const pts of strokes) {
    const wobble = (q) => [q[0] + Math.sin((t += 0.4)) * 3, q[1] + Math.cos(t * 0.7) * 3];
    await page.mouse.move(...wobble(pts[0]));
    await page.mouse.down();
    for (const q of pts.slice(1)) await page.mouse.move(...wobble(q));
    await page.mouse.up();
  }
}

run().then(() => server.close(), (err) => { console.error(err); server.close(); process.exit(1); });
