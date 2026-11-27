// Plays through the whole app in a real browser, the way a child would:
// pick a kid, draw every picture at every level, color a drawing, and so on.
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

const LANDSCAPE = { width: 1024, height: 600 };
const PORTRAIT = { width: 768, height: 1024 };
let base;

function watch(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  return errors;
}

/** From "Who's playing?" into the drawing app, which opens on the world. */
async function enterDrawing(page, kidIndex) {
  await page.goto(base + 'index.html');
  await page.locator('.profile-card').nth(kidIndex).click();
  await page.locator('#hubScreen.active').waitFor();
  await page.locator('#btnHubDraw').click();
  await page.locator('#world-stage .thing').first().waitFor();
}

/** Switch the drawing app's home screen to the plain list of pictures. */
async function toList(page) {
  await page.locator('#home .bar').waitFor();
  if (await page.locator('#world').isVisible()) await page.locator('#btn-view').click();
  await page.locator('#lesson-list .card').first().waitFor();
}

/** Draw one picture chosen from the list, start to finish. */
async function drawLesson(page, n, level, opts = {}) {
  const card = page.locator('.card').nth(n);
  await card.locator('.star').nth(level - 1).click();
  const info = await drawCurrent(page, opts);
  assert.strictEqual(info.level, level);
  return info;
}

/** Draw the picture whose lesson has just started. Ends with the drawing arriving in the world. */
async function drawCurrent(page, opts = {}) {
  const info = await page.evaluate(() => {
    const s = DrawApp.debug.session();
    return { id: s.lesson.id, title: s.lesson.title, steps: s.lesson.steps.length, level: s.level };
  });
  const level = info.level;

  const screen = page.viewportSize();
  const box = await page.locator('#stage').boundingBox();
  assert.ok(Math.abs(box.width - box.height) < 1 && box.width > 250, `page is ${box.width} x ${box.height}`);
  assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= screen.width && box.y + box.height <= screen.height);

  // The real pause before moving on is kept for one run. The rest are sped up to save time.
  const pause = opts.realPace ? await page.evaluate(() => DrawApp.AUTO_NEXT_MS) : await page.evaluate(() => (DrawApp.AUTO_NEXT_MS = 120));
  const onStep = () => page.evaluate(() => DrawApp.debug.session().step);

  for (let step = 0; step < info.steps; step++) {
    assert.ok(await page.locator('#btn-next').isDisabled(), 'Next waits until something is drawn');
    const lines = await page.evaluate((i) => DrawApp.debug.session().lesson.steps[i].strokes.length, step);
    if (opts.realPace && level < 3 && lines >= 2 && lines <= 6) {
      // Drawing only the first of several lines is not a finished step: nothing moves on.
      await traceStep(page, step, 1);
      await page.waitForTimeout(pause + 400);
      assert.strictEqual(await onStep(), step, `${info.id} step ${step + 1} moved on with lines still to draw`);
      await traceStep(page, step, lines, 1);
    } else {
      await traceStep(page, step);
    }
    if (level < 3) {
      // With dots to follow, a finished step moves on by itself: no button to press.
      await page.waitForFunction((s) => { const x = DrawApp.debug.session(); return x && x.step > s; }, step, { timeout: 5000 })
        .catch(() => { throw new Error(`${info.id} level ${level} step ${step + 1} did not move on by itself`); });
    } else {
      // With no dots nothing is judged, so nothing moves until Next is tapped.
      if (step === 0) {
        await page.waitForTimeout(pause + 300);
        assert.strictEqual(await onStep(), 0, 'the three-star level waits for Next');
      }
      await page.locator('#btn-next').click({ force: true });
    }
  }

  assert.ok(await page.locator('#palette').isVisible());
  if (opts.colour) {
    await page.locator('.swatch').nth(3).click();
    const r = await page.locator('#ink-line').boundingBox();
    await page.mouse.move(r.x + r.width * 0.4, r.y + r.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(r.x + r.width * 0.6, r.y + r.height * 0.6, { steps: 10 });
    await page.mouse.up();
    assert.ok(await page.evaluate(() => DrawApp.debug.ink.strokes.some((s) => s.f === 1)), 'crayon stroke recorded');
  }
  await page.locator('#btn-next').click({ force: true });
  // The finished drawing moves into its place in the world, and that place is on screen.
  await page.locator(`#world-stage .thing.drawn[data-lesson="${info.id}"]`).waitFor();
  return info;
}

// Draw over the lines of a step with a slightly wobbly hand. `count` and `from` pick some of the lines.
async function traceStep(page, stepIndex, count, from) {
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
  for (const pts of strokes.slice(from || 0, count === undefined ? undefined : count)) {
    const wobble = (q) => [q[0] + Math.sin((t += 0.4)) * 3, q[1] + Math.cos(t * 0.7) * 3];
    await page.mouse.move(...wobble(pts[0]));
    await page.mouse.down();
    for (const q of pts.slice(1)) await page.mouse.move(...wobble(q));
    await page.mouse.up();
  }
}

async function run() {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch();
  let runs = 0;

  /* ---- 1. One kid, start to finish: home, draw, color the drawing, back home ---- */
  {
    const context = await browser.newContext({ viewport: LANDSCAPE, hasTouch: true });
    const page = await context.newPage();
    const errors = watch(page);

    // Going straight to the drawing app with nobody chosen leads to "Who's playing?".
    await page.goto(base + 'draw/index.html');
    await page.locator('#profileScreen.active').waitFor();

    await page.locator('.profile-card').first().click();
    await page.locator('#hubScreen.active').waitFor();
    const kid = await page.evaluate(() => JSON.parse(localStorage.getItem('dc_kid')));
    assert.ok(kid && kid.id && kid.name, 'the chosen kid is remembered');
    assert.ok((await page.locator('#hubTitle').textContent()).includes(kid.name));

    await page.locator('#btnHubDraw').click();
    await page.locator('#world-stage .thing').first().waitFor();
    assert.ok((await page.locator('#kid-pill').textContent()).includes(kid.name), 'the drawing app shows who is drawing');

    // The world: every picture has a home in one of the places, and none is drawn yet.
    const lessonCount = await page.evaluate(() => DrawApp.lessons.length);
    const homes = await page.evaluate(() => DrawApp.world.places.map((p) => DrawApp.lessons.filter((l) => DrawApp.world.placeOf(l) === p.id).length));
    assert.strictEqual(homes.reduce((a, b) => a + b, 0), lessonCount, 'every picture lives somewhere');
    assert.ok(homes.every((n) => n >= 3), 'no place is nearly empty: ' + homes);
    let shadows = 0;
    for (const tab of await page.locator('.place-tab').all()) {
      await tab.click();
      assert.ok((await tab.textContent()).includes('0/'), 'nothing is drawn yet');
      assert.strictEqual(await page.locator('.thing.drawn').count(), 0);
      shadows += await page.locator('.thing.shadow').count();
      // Everything stands inside the screen.
      for (const box of await page.locator('.thing').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
        assert.ok(box.left > -20 && box.right < LANDSCAPE.width + 20 && box.top > -10 && box.bottom < LANDSCAPE.height + 10, 'a picture is off the screen');
      }
    }
    assert.strictEqual(shadows, lessonCount, 'one shadow for every picture');

    // The same pictures as a plain list.
    await toList(page);
    assert.strictEqual(await page.locator('.card').count(), lessonCount);

    // Every step of every picture can be finished by tracing it, even a little wobbly.
    // (Checked with the app's own tracing code, far faster than drawing them all by hand.)
    const stuck = await page.evaluate(() => {
      const [ALL, EACH, MANY, REACH] = DrawApp.debug.traceRule, out = [];
      const svg = document.body.appendChild(document.createElementNS('http://www.w3.org/2000/svg', 'svg'));
      const view = new DrawApp.StepView(svg, 'trace');
      for (const wobble of [0, 4]) {
        DrawApp.lessons.forEach((lesson) => lesson.steps.forEach((step, i) => {
          view.show(lesson, i);
          const cov = new DrawApp.Coverage(view.samplePoints(8), REACH);
          let t = 1;
          view.paths.forEach((path) => {
            const len = path.getTotalLength(), n = Math.max(1, Math.round(len / 3));
            for (let k = 0; k <= n; k++) {
              const q = path.getPointAtLength((len * k) / n);
              t += 0.37;
              cov.add(q.x + Math.sin(t) * wobble, q.y + Math.cos(t * 1.3) * wobble, k === 0);
            }
          });
          if (!cov.complete(ALL, EACH, MANY)) out.push(`${lesson.id} step ${i + 1} (wobble ${wobble})`);
        }));
      }
      svg.remove();
      return out;
    });
    assert.deepStrictEqual(stuck, [], 'steps that tracing does not finish');

    // Full screen: one tap to fill the screen, and it comes back by itself after visiting another page.
    const isFull = () => page.evaluate(() => !!document.fullscreenElement);
    await page.locator('#home .btn-full').click();
    await page.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 5000 });
    await page.locator('#btn-hub').click();
    await page.locator('#hubScreen.active').waitFor();
    await page.locator('#btnHubDraw').click();
    await page.locator('#lesson-list .card').first().waitFor();
    assert.strictEqual(await isFull(), false, 'a new page starts out of full screen');
    await page.locator('#home h1').click();                       // the first tap anywhere
    await page.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 5000 });
    await page.locator('#home .btn-full').click();                // and one tap to leave it again
    await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 5000 });
    await page.locator('#home h1').click();
    await page.waitForTimeout(200);
    assert.strictEqual(await isFull(), false, 'leaving full screen is remembered too');

    // Draw the first picture. It moves into the world to a welcome, and its card opens.
    const first = await drawLesson(page, 0, 1, { colour: true, realPace: true });
    runs++;
    assert.ok(await page.locator('#world').isVisible(), 'the world is on screen after drawing');
    assert.ok((await page.locator('.place-tab.on').textContent()).includes('1/'), 'the place counts the new drawing');
    await page.locator('#thing-card').waitFor();
    assert.ok((await page.locator('#thing-title').textContent()).includes(first.title));
    assert.strictEqual(await page.locator('#thing-stars .star.earned').count(), 1);

    // Tapping the world's background puts the card away. Tapping the drawing brings it back.
    await page.locator('#world-stage').click({ position: { x: 30, y: 300 } });
    assert.ok(await page.locator('#thing-card').isHidden());
    await page.locator(`.thing.drawn[data-lesson="${first.id}"]`).click();
    await page.locator('#thing-card').waitFor();
    assert.ok((await page.locator(`.thing.drawn[data-lesson="${first.id}"]`).getAttribute('class')).includes('shouting'), 'it shouts when tapped');

    // The card's replay button starts the next level of the same picture.
    await page.locator('#btn-thing-draw').click();
    assert.deepStrictEqual(await page.evaluate(() => [DrawApp.debug.session().lesson.id, DrawApp.debug.session().level]), [first.id, 2]);
    const leave = await page.locator('#btn-leave').boundingBox();   // nothing drawn yet, so one tap leaves
    await page.mouse.click(leave.x + leave.width / 2, leave.y + leave.height / 2);
    await page.locator(`.thing.drawn[data-lesson="${first.id}"]`).click();

    // And the crayon sends the drawing to the coloring book.
    await page.locator('#btn-thing-color').click();
    await page.locator('#workspaceScreen.active').waitFor();
    const title = await page.locator('#wsPageTitle').textContent();
    assert.ok(title.includes(kid.name) && title.includes(first.title), `coloring page is called "${title}"`);
    assert.ok(!page.url().includes('#'), 'the address is tidied after arriving');

    // The drawing really is on the page: plenty of dark outline pixels.
    const dark = await page.evaluate(() => {
      const c = document.getElementById('lineCanvas');
      const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++;
      return n;
    });
    assert.ok(dark > 3000, `only ${dark} outline pixels on the coloring page`);

    // Color a little, finish, and see the report card.
    const r = await page.locator('#paintCanvas').boundingBox();
    await page.mouse.move(r.x + r.width * 0.48, r.y + r.height * 0.7);
    await page.mouse.down();
    await page.mouse.move(r.x + r.width * 0.52, r.y + r.height * 0.74, { steps: 8 });
    await page.mouse.up();
    await page.locator('#btnDone').click();
    await page.locator('#doneModal.open').waitFor();
    await page.locator('#btnPickAnother').click();
    await page.locator('#galleryScreen.active').waitFor();
    assert.ok((await page.locator('.gallery-card .card-label').allTextContents()).some((t) => t.includes(first.title)),
      'the drawing is listed in My Pictures');

    // Home shows what this kid has done in both halves of the app.
    await page.locator('#btnGalleryHome').click();
    await page.locator('#hubScreen.active').waitFor();
    assert.ok((await page.locator('#hubDrawMeta').textContent()).includes('1 star'));
    assert.ok((await page.locator('#hubColorMeta').textContent()).includes('1 picture'));

    // Sending the same drawing again reuses the page, and keeps the coloring.
    await page.locator('#btnHubDraw').click();
    await page.locator('#btn-gallery').click();
    await page.locator('.picture-card').first().click();
    await page.locator('#btn-view-color').click();
    await page.locator('#workspaceScreen.active').waitFor();
    await page.locator('#btnBack').click();
    const mine = (await page.locator('.gallery-card .card-label').allTextContents()).filter((t) => t.includes(first.title));
    assert.strictEqual(mine.length, 1, 'no duplicate coloring page');

    // Every other picture, with levels unlocking in order. The hand-made lessons are
    // drawn at every level. The ones made from the coloring book all work the same
    // way, so they are drawn once each.
    await page.goto(base + 'draw/index.html');
    await toList(page);
    const fromBook = await page.evaluate(() => DrawApp.lessons.map((l) => !!l.group));
    let made = 1;
    for (let n = 0; n < lessonCount; n++) {
      for (const level of fromBook[n] ? [1] : [1, 2, 3]) {
        if (n === 0 && level === 1) continue; // drawn above
        const stars = page.locator('.card').nth(n).locator('.star');
        assert.ok(!(await stars.nth(level - 1).getAttribute('class')).includes('locked'), `level ${level} should be open`);
        if (level < 3) assert.ok((await stars.nth(level).getAttribute('class')).includes('locked'), `level ${level + 1} should be locked`);
        const info = await drawLesson(page, n, level);
        await toList(page);
        assert.strictEqual(await page.evaluate((id) => DrawApp.store.level(id), info.id), level);
        runs++;
        made++;
      }
    }

    // Drawings survive a reload. The newest 40 are kept for each kid.
    await page.reload();
    await page.locator('#btn-gallery').click();
    const kept = Math.min(40, made);
    assert.strictEqual(await page.locator('.picture-card').count(), kept);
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
    assert.strictEqual(await page.locator('.picture-card').count(), kept - 1);

    // A second kid starts fresh: no stars, no drawings.
    await page.locator('#btn-gallery-home').click();
    await page.locator('#btn-hub').click();
    await page.locator('#hubScreen.active').waitFor();
    await page.locator('#btnHubSwitch').click();
    await page.locator('.profile-card').nth(1).click();
    assert.ok((await page.locator('#hubDrawMeta').textContent()).includes('Learn'), 'the second kid has no stars');
    await page.locator('#btnHubDraw').click();
    // World or list is remembered for the device, not the kid: the first kid left it on the list.
    await page.locator('#home .bar').waitFor();
    assert.ok(await page.locator('#lesson-list').isVisible(), 'the list view is remembered');
    await page.locator('#btn-view').click();
    await page.locator('#world-stage .thing').first().waitFor();
    for (const tab of await page.locator('.place-tab').all()) {
      await tab.click();
      assert.strictEqual(await page.locator('.thing.drawn').count(), 0, "the second kid's world is empty");
    }
    await toList(page);
    assert.strictEqual(await page.locator('.star.earned').count(), 0);
    await page.locator('#btn-gallery').click();
    assert.strictEqual(await page.locator('.picture-card').count(), 0);
    assert.ok(await page.locator('#gallery-empty').isVisible());

    assert.deepStrictEqual(errors, [], 'page errors');
    await context.close();
  }

  /* ---- 2. Portrait tablet: the layout still fits ---- */
  {
    const context = await browser.newContext({ viewport: PORTRAIT, hasTouch: true });
    const page = await context.newPage();
    const errors = watch(page);
    await enterDrawing(page, 0);
    for (const tab of await page.locator('.place-tab').all()) {
      await tab.click();
      for (const box of await page.locator('.thing').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON()))) {
        assert.ok(box.left > -20 && box.right < PORTRAIT.width + 20 && box.top > -10 && box.bottom < PORTRAIT.height + 10, 'a picture is off the screen in portrait');
      }
    }
    // Tapping a shadow starts that picture's lesson, straight from the world.
    const shadow = page.locator('.thing.shadow').first();
    const wanted = await shadow.getAttribute('data-lesson');
    await shadow.click();
    const drawn = await drawCurrent(page, { colour: true });
    assert.strictEqual(drawn.id, wanted);
    runs++;
    await page.locator('#thing-card').waitFor();
    await page.locator('#btn-thing-color').click();
    await page.locator('#workspaceScreen.active').waitFor();
    assert.deepStrictEqual(errors, [], 'page errors in portrait');
    await context.close();
  }

  /* ---- 3. Offline: one visit to the home page is enough for the whole app ---- */
  {
    const context = await browser.newContext({ viewport: LANDSCAPE });
    const page = await context.newPage();
    await page.goto(base + 'index.html');
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 10000 });
    // Wait until every file the drawing app needs has been kept, however many there are.
    await page.waitForFunction(async () => {
      const html = await (await fetch('draw/index.html')).text();
      const files = ['draw/index.html'];
      html.replace(/(?:src|href)="([^"#:]+\.(?:js|css))"/g, (all, path) => { files.push('draw/' + path); });
      const kept = await Promise.all(files.map((f) => caches.match(new URL(f, location.href).href)));
      return files.length > 10 && kept.every(Boolean);
    }, null, { timeout: 15000 });
    await context.setOffline(true);
    await page.reload();
    await page.locator('.profile-card').first().click();
    await page.locator('#btnHubDraw').click();
    await page.locator('#world-stage .thing').first().waitFor();
    assert.ok((await page.locator('.thing').count()) >= 1, 'the drawing app opens offline without having been visited');
    await context.close();
  }

  await browser.close();
  console.log(`ok: ${runs} drawings made; kids, coloring hand-off, gallery, delete, portrait and offline all passed`);
}

run().then(() => server.close(), (err) => { console.error(err); server.close(); process.exit(1); });
