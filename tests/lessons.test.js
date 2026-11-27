// Checks the lesson files and the stroke saving code. Run with:  node --test tests/*.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const lessonFiles = fs.readdirSync(path.join(root, 'draw/lessons')).filter((f) => f.endsWith('.js'));

// Load core.js and every lesson into a pretend browser window.
const sandbox = { console };
sandbox.window = sandbox;
vm.createContext(sandbox);
for (const file of ['draw/js/core.js', ...lessonFiles.map((f) => 'draw/lessons/' + f)]) {
  vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), sandbox, { filename: file });
}
const DA = sandbox.DrawApp;

test('every lesson file registers at least one lesson, and no two share an id', () => {
  assert.ok(DA.lessons.length >= lessonFiles.length);
  const ids = DA.lessons.map((l) => l.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'lesson ids must be unique');
});

test('the lessons made from the coloring book are up to date', () => {
  // Running the tool again must give the same file: nobody edited the result by hand,
  // and nobody changed the list or the coloring pages without running it.
  const file = path.join(root, 'draw/lessons/from-coloring-book.js');
  const before = fs.readFileSync(file, 'utf8');
  require('node:child_process').execFileSync(process.execPath, [path.join(root, 'draw/tools/from-coloring.js')], { stdio: 'pipe' });
  const after = fs.readFileSync(file, 'utf8');
  fs.writeFileSync(file, before);
  assert.strictEqual(after, before, 'run  node draw/tools/from-coloring.js  and commit the result');
});

test('every scene option names something that exists', () => {
  const sound = fs.readFileSync(path.join(root, 'draw/js/sound.js'), 'utf8');
  const scenes = fs.readFileSync(path.join(root, 'draw/js/scenes.js'), 'utf8');
  for (const lesson of DA.lessons) {
    if (lesson.scene) assert.ok(scenes.includes(`scenes.${lesson.scene} = function`), `${lesson.id}: no scene called ${lesson.scene}`);
    const data = lesson.sceneData || {};
    if (data.sound) assert.ok(new RegExp('\\b' + data.sound + ': function').test(sound), `${lesson.id}: no sound called ${data.sound}`);
    if (data.land) assert.strictEqual(data.land, 'sea', `${lesson.id}: unknown land`);
  }
});

test('index.html and the preview page load every lesson file', () => {
  const html = fs.readFileSync(path.join(root, 'draw/index.html'), 'utf8');
  const preview = fs.readFileSync(path.join(root, 'draw/tools/preview.html'), 'utf8');
  for (const f of lessonFiles) {
    assert.ok(html.includes(`src="lessons/${f}"`), `${f} is missing from draw/index.html`);
    assert.ok(preview.includes(`src="../lessons/${f}"`), `${f} is missing from draw/tools/preview.html`);
  }
});

test('lessons are complete and stay on the page', () => {
  for (const lesson of DA.lessons) {
    assert.ok(lesson.title && lesson.intro && lesson.done, `${lesson.id}: needs title, intro and done`);
    const most = lesson.tricky ? 12 : 8;
    assert.ok(lesson.steps.length >= 3 && lesson.steps.length <= most, `${lesson.id}: 3 to ${most} steps suit a small child`);
    lesson.steps.forEach((step, i) => {
      const where = `${lesson.id} step ${i + 1}`;
      assert.ok(typeof step.say === 'string' && step.say.length > 3, `${where}: needs words to say`);
      assert.ok(Array.isArray(step.strokes) && step.strokes.length > 0, `${where}: needs strokes`);
      for (const d of step.strokes) {
        assert.match(d, /^M[\d\s.,MLHVCSQTAZmlhvcsqtaz-]+$/, `${where}: not an SVG path: ${d}`);
        // Every number is a coordinate or a radius, so all must fit the 400 x 400 page.
        // (Arc flags and tilt angles are small numbers and pass too.)
        for (const n of d.match(/-?\d+(\.\d+)?/g).map(Number)) {
          assert.ok(n >= 0 && n <= 400, `${where}: ${n} is off the page in ${d}`);
        }
      }
    });
  }
});

test('saving a stroke thins it without moving it', () => {
  const p = [];
  for (let i = 0; i <= 200; i++) p.push(50 + i, 100 + Math.sin(i / 20) * 40); // a wavy line
  const packed = DA.packStroke({ c: '#000', w: 6, f: 0, s: 2, p });
  assert.ok(packed.p.length < p.length / 2, 'should keep fewer than half the points');
  assert.deepStrictEqual(Array.from(packed.p.slice(0, 2)), [50, 100]);
  assert.strictEqual(packed.p[packed.p.length - 2], 250);
  assert.strictEqual(packed.s, 2);
  assert.strictEqual(DA.packStroke(packed), packed, 'packing twice changes nothing');

  const square = DA.packStroke({ c: '#000', w: 6, f: 0, p: [0, 0, 5, 0, 10, 0, 10, 5, 10, 10] });
  assert.deepStrictEqual(Array.from(square.p), [0, 0, 10, 0, 10, 10], 'corners are kept');
});

test('a single tap is saved as a dot', () => {
  const dot = DA.packStroke({ c: '#000', w: 6, f: 0, p: [12.34, 56.78] });
  assert.deepStrictEqual(Array.from(dot.p), [12.3, 56.8]);
});

test('the home page and the drawing app agree on how they talk to each other', () => {
  const shell = fs.readFileSync(path.join(root, 'color/color.js'), 'utf8');
  const core = fs.readFileSync(path.join(root, 'draw/js/core.js'), 'utf8');
  const app = fs.readFileSync(path.join(root, 'draw/js/app.js'), 'utf8');
  // Same storage names on both sides, or kids lose their stars and "Color it" stops working.
  for (const name of ["'dc_kid'", "'tcb_muted'"]) {
    assert.ok(shell.includes(name) && core.includes(name), `${name} must be used by both pages`);
  }
  assert.ok(shell.includes("'lets-draw-v1:'") && core.includes("'lets-draw-v1'"), 'drawing data key');
  assert.ok(shell.includes("'dc_pending_page'") && app.includes("'dc_pending_page'"), 'hand-off key');
});

test('family sync reads and writes the same places as the two pages', () => {
  const sync = fs.readFileSync(path.join(root, 'sync/sync.js'), 'utf8');
  const shell = fs.readFileSync(path.join(root, 'color/color.js'), 'utf8');
  const core = fs.readFileSync(path.join(root, 'draw/js/core.js'), 'utf8');
  assert.ok(sync.includes("'lets-draw-v1:'"), 'drawing data key');
  assert.ok(sync.includes("'TheColoringBookDB_v1'") && shell.includes("'TheColoringBookDB_v1'"), 'database name');
  // Both sides must agree on how many drawings a device keeps per kid.
  const cap = (text, name) => Number(new RegExp(name + ' = (\\d+)').exec(text)[1]);
  assert.strictEqual(cap(sync, 'DRAW_CAP'), cap(core, 'MAX_DRAWINGS'));
  for (const page of ['index.html', 'draw/index.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    assert.ok(/sync\/config\.js[\s\S]*sync\/sync\.js/.test(html), `${page} loads the sync settings before sync.js`);
  }
});

test('the sync settings file ships valid', () => {
  const box = { window: {} };
  vm.createContext(box);
  vm.runInContext(fs.readFileSync(path.join(root, 'sync/config.js'), 'utf8'), box);
  const cfg = box.window.DC_SYNC_CONFIG;
  assert.ok(cfg && typeof cfg.projectId === 'string' && typeof cfg.apiKey === 'string');
  assert.ok(!('password' in cfg) && !('family' in cfg), 'the family password never goes in this file');
});
