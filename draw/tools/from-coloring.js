// Turns coloring book pages into drawing lessons.
//
//   node draw/tools/from-coloring.js
//
// writes draw/lessons/from-coloring-book.js. To add a picture, add an entry to
// BOOK below and run this again. Each step lists the parts drawn in that step:
// a number is a shape of the coloring page, 'd3' is one of its small details
// (eyes, smiles, lines). Parts that are left out are not drawn (ground, clouds).
// Only outlines that can be seen on the finished coloring page are kept, so
// nobody is asked to draw a line that another shape would cover.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadColoringPages } = require('./coloring-pages.js');
const G = require('./shapes.js');

const GO = 'Things That Go', ANIMALS = 'Animals', SPACE = 'Robots, Space and Castles';
const vroom = { drive: true, shout: 'VROOM!', sound: 'vroom' };
const siren = { drive: true, shout: 'WEE-OO!', sound: 'siren' };

const BOOK = [
  { page: 'monster_truck', title: 'Monster Truck', group: GO, done: 'Vroom! You drew a monster truck!', scene: 'dino', sceneData: vroom, steps: [
    ['Draw two giant wheels.', 9, 12],
    ['Draw a circle inside each wheel, and a tiny one in the middle.', 10, 11, 13, 14],
    ['Draw the body of the truck, sitting on top of the wheels.', 3],
    ['Draw a big window.', 4],
    ['Draw a bar between the wheels, and a tall pipe behind the cab.', 1, 2],
    ['Draw a bumper at each end, and a light at the front.', 5, 6, 7],
    ['Draw a star on the door.', 8],
    ['Draw little lines all around the tires.', 'd0', 'd1'],
  ] },
  { page: 'fire_truck', title: 'Fire Truck', group: GO, done: 'Wee-oo! You drew a fire truck!', scene: 'dino', sceneData: siren, steps: [
    ['Draw two wheels, with a small circle inside each.', 11, 12, 13, 14],
    ['Draw the long body of the fire truck.', 3],
    ['Draw a window at the front.', 4],
    ['Draw a long ladder on top.', 2],
    ['Draw three lines across the ladder.', 'd3', 'd4', 'd5'],
    ['Draw a light on the roof.', 1],
    ['Draw a box on the side, with three lines in it.', 5, 'd0', 'd1', 'd2'],
    ['Draw a round hose reel, with a circle inside.', 6, 7],
    ['Draw a bumper at each end, and a headlight.', 8, 9, 10],
  ] },
  { page: 'dump_truck', title: 'Dump Truck', group: GO, done: 'Vroom! You drew a dump truck!', scene: 'dino', sceneData: vroom, steps: [
    ['Draw two wheels, with a small circle inside each.', 7, 8, 9, 10],
    ['Draw a long bar on top of the wheels.', 5],
    ['Draw a big box at the back, for carrying dirt.', 2],
    ['Draw the cab at the front, where the driver sits.', 3],
    ['Draw a window.', 4],
    ['Draw a big pile of dirt on top.', 1],
    ['Draw three lines down the box, and a bumper at the front.', 'd0', 'd1', 'd2', 6],
  ] },
  { page: 'police_car', title: 'Police Car', group: GO, done: 'Wee-oo! You drew a police car!', scene: 'dino', sceneData: siren, steps: [
    ['Draw two wheels, with a small circle inside each.', 10, 11, 12, 13],
    ['Draw the body of the car, with a roof on top.', 3],
    ['Draw two windows.', 4, 5],
    ['Draw a door in the middle.', 6],
    ['Draw a star on the door.', 7],
    ['Draw two lights on the roof.', 1, 2],
    ['Draw flashing lines above the lights.', 'd0', 'd1', 'd2'],
    ['Draw a light at each end of the car.', 8, 9],
  ] },
  { page: 'tractor', title: 'Tractor', group: GO, done: 'Vroom! You drew a tractor!', scene: 'dino', sceneData: vroom, steps: [
    ['Draw one giant wheel and one small wheel.', 7, 10],
    ['Draw circles inside the wheels.', 8, 9, 11],
    ['Draw a long body between the wheels.', 6],
    ['Draw the engine at the front.', 5],
    ['Draw the cab, where the farmer sits.', 3],
    ['Draw a window, and a flat roof on top.', 4, 2],
    ['Draw a tall pipe for the smoke.', 1],
    ['Draw two lines on the engine, and little lines around the big tire.', 'd1', 'd2', 'd0'],
  ] },
  { page: 'steam_train', title: 'Steam Train', group: GO, done: 'Choo choo! You drew a steam train!', scene: 'dino', sceneData: { drive: true, shout: 'CHOO CHOO!', sound: 'choo' }, steps: [
    ['Draw one big wheel and two smaller wheels.', 13, 15, 17],
    ['Draw a circle inside each wheel.', 14, 16, 18],
    ['Draw a long bar across the wheels, and a line joining them.', 12, 'd0'],
    ['Draw the big engine.', 9],
    ['Draw the cab at the back, with a flat roof.', 7, 6],
    ['Draw a window in the cab.', 8],
    ['Draw a funnel and a bump on top of the engine.', 4, 5],
    ['Draw the front of the train, with a pointy pusher.', 10, 11],
    ['Draw three puffs of smoke.', 0, 1, 2],
  ] },
  { page: 'helicopter', title: 'Helicopter', group: GO, done: 'Wow! You drew a helicopter!', scene: 'dino', sceneData: { fly: true, faces: 'left', shout: 'WHUP WHUP!', sound: 'whoosh' }, steps: [
    ['Draw a big egg lying down. That is the body.', 10],
    ['Draw a long tail.', 4],
    ['Draw a fin at the end of the tail, with a circle on it.', 5, 6],
    ['Draw a cross inside the circle.', 'd0', 'd1'],
    ['Draw a short pole on top, and a long blade across it.', 3, 2],
    ['Draw the big front window.', 11],
    ['Draw a square window, and a long stripe under it.', 12, 13],
    ['Draw two little legs, and a long bar to land on.', 7, 8, 9],
  ] },
  { page: 'airplane', title: 'Airplane', group: GO, done: 'Zoom! You drew an airplane!', scene: 'dino', sceneData: { fly: true, shout: 'ZOOM!', sound: 'whoosh' }, steps: [
    ['Draw a long egg shape. That is the body.', 4],
    ['Draw a wing on top.', 3],
    ['Draw a wing underneath.', 6],
    ['Draw the tail at the back.', 2],
    ["Draw the pilot's window at the front.", 5],
    ['Draw four round windows.', 7, 8, 9, 10],
  ] },
  { page: 'submarine', title: 'Submarine', group: GO, done: 'Blub blub! You drew a submarine!', scene: 'dino', sceneData: { land: 'sea', fly: true, shout: 'BLUB BLUB!', sound: 'bubble' }, steps: [
    ['Draw a long egg shape. That is the submarine.', 7],
    ['Draw a tower on top.', 5],
    ['Draw a periscope for looking out.', 3, 4],
    ['Draw three round windows.', 8, 9, 10],
    ['Draw the propeller at the back, with a line to hold it.', 6, 'd0'],
    ['Draw bubbles floating up.', 0, 1, 2],
  ] },

  { page: 'lion', title: 'Lion', group: ANIMALS, done: 'Roar! You drew a lion!', scene: 'dino', sceneData: { shout: 'ROAR!' }, steps: [
    ['Draw a big circle for the face.', 6],
    ['Draw a spiky mane all the way around.', 3],
    ['Draw two round ears.', 4, 5],
    ['Draw two eyes.', 'd0', 'd1'],
    ['Draw an oval for the snout, with a triangle nose.', 7, 8],
    ['Draw a line down from the nose, and a smile.', 'd3', 'd2'],
    ['Draw the body underneath.', 0],
    ['Draw two paws.', 1, 2],
  ] },
  { page: 'teddy_bear', title: 'Teddy Bear', group: ANIMALS, done: 'Aww! You drew a teddy bear!', scene: 'dino', sceneData: { shout: 'HUG!', sound: 'pop' }, steps: [
    ['Draw a big circle for the head.', 8],
    ['Draw two round ears.', 0, 1],
    ['Draw a big egg for the body.', 6],
    ['Draw an oval tummy.', 7],
    ['Draw two arms.', 4, 5],
    ['Draw two feet, with a circle on each.', 2, 3, 10, 11],
    ['Draw an oval for the snout.', 9],
    ['Draw two eyes, a nose and a smile.', 'd0', 'd1', 'd2', 'd3'],
  ] },
  { page: 'kitty_cat', title: 'Kitty Cat', group: ANIMALS, done: 'Meow! You drew a kitty cat!', scene: 'dino', sceneData: { shout: 'MEOW!', sound: 'meow' }, steps: [
    ['Draw a big circle for the head.', 5],
    ['Draw two pointy ears.', 3, 4],
    ['Draw a big egg for the body.', 2],
    ['Draw an oval tummy.', 6],
    ['Draw two little feet.', 7, 8],
    ['Draw a long tail.', 1],
    ['Draw two eyes, a nose and a smile.', 'd0', 'd1', 'd2', 'd3'],
    ['Draw whiskers on each side.', 'd4', 'd5', 'd6', 'd7'],
    ['Draw a ball of yarn to play with.', 0, 'd8', 'd9'],
  ] },
  { page: 'puppy', title: 'Puppy', group: ANIMALS, done: 'Woof! You drew a puppy!', scene: 'dino', sceneData: { shout: 'WOOF!', sound: 'woof' }, steps: [
    ['Draw a big circle for the head.', 6],
    ['Draw two floppy ears.', 7, 8],
    ['Draw a round body.', 3],
    ['Draw two front legs.', 4, 5],
    ['Draw a pointy tail.', 2],
    ['Draw a collar, with a round tag.', 11, 12],
    ['Draw an oval for the snout, and a patch over one eye.', 10, 9],
    ['Draw two eyes, a nose and a smile.', 'd0', 'd1', 'd2', 'd3'],
    ['Draw a ball to play with.', 1],
  ] },
  { page: 'shark', title: 'Shark', group: ANIMALS, done: 'Chomp! You drew a shark!', scene: 'dino', sceneData: { land: 'sea', fly: true, faces: 'left', shout: 'CHOMP!', sound: 'bubble' }, steps: [
    ['Draw a long egg shape. That is the body.', 7],
    ['Draw a big pointy tail.', 4],
    ['Draw a fin on top, and a fin underneath.', 5, 6],
    ['Draw an eye and a big smile.', 'd0', 'd1'],
    ['Draw three lines for the gills.', 'd2', 'd3', 'd4'],
    ['Draw bubbles floating up.', 0, 1, 2],
  ] },
  { page: 'octopus', title: 'Octopus', group: ANIMALS, done: 'Blub blub! You drew an octopus!', scene: 'dino', sceneData: { land: 'sea', fly: true, shout: 'BLUB BLUB!', sound: 'bubble' }, steps: [
    ['Draw a big round head.', 11],
    ['Draw two eyes and a smile.', 'd0', 'd1', 'd2'],
    ['Draw one long arm, hanging straight down.', 10],
    ['Draw an arm on each side of it.', 8, 9],
    ['Draw two more arms, a bit wider.', 6, 7],
    ['Draw the last two arms, reaching out to the sides.', 4, 5],
    ['Draw three spots on its head.', 12, 13, 14],
    ['Draw bubbles all around.', 0, 1, 2],
  ] },
  { page: 'crab', title: 'Crab', group: ANIMALS, done: 'Snip snap! You drew a crab!', scene: 'dino', sceneData: { land: 'sea', shout: 'SNIP SNAP!', sound: 'pop' }, steps: [
    ['Draw a big wide oval for the body.', 10],
    ['Draw two eye stalks, with a round eye on top of each.', 8, 9, 11, 12],
    ['Draw a dot in each eye, and a big smile.', 'd0', 'd1', 'd2'],
    ['Draw two arms reaching up.', 2, 3],
    ['Draw a round claw on each arm.', 4, 5],
    ['Draw a triangle in each claw, so it can pinch.', 6, 7],
    ['Draw two legs on each side.', 'd3', 'd4', 'd5', 'd6'],
  ] },

  { page: 'big_robot', title: 'Robot', group: SPACE, place: 'space', done: 'Beep boop! You drew a robot!', scene: 'dino', sceneData: { shout: 'BEEP BOOP!', sound: 'beep' }, steps: [
    ['Draw a big box for the body.', 12],
    ['Draw a box for the head, with a little neck.', 17, 11],
    ['Draw two round eyes, with a dot in each.', 18, 19, 'd0', 'd1'],
    ['Draw a mouth, with lines for teeth.', 20, 'd3', 'd4', 'd5'],
    ['Draw an ear on each side, and an antenna on top.', 21, 22, 1, 2],
    ['Draw a screen on its chest, with a line across.', 13, 'd2'],
    ['Draw three round buttons.', 14, 15, 16],
    ['Draw two arms with round hands.', 3, 4, 5, 6],
    ['Draw two legs with flat feet.', 7, 8, 9, 10],
  ] },
  { page: 'flying_saucer', title: 'Flying Saucer', group: SPACE, done: 'Zoom! You drew a flying saucer!', scene: 'space', sceneData: { shout: 'ZOOM!' }, steps: [
    ['Draw a long flat oval. That is the saucer.', 8],
    ['Draw a dome on top.', 5],
    ['Draw a little alien inside the dome.', 6, 'd0', 'd1', 'd2'],
    ['Draw five round lights along the saucer.', 9, 10, 11, 12, 13],
    ['Draw the bottom of the saucer.', 7],
    ['Draw a beam of light shining down.', 4],
    ['Draw two stars and a planet.', 0, 1, 2],
  ] },
  { page: 'alien_friend', title: 'Alien Friend', group: SPACE, done: 'Hello! You drew an alien friend!', scene: 'space', sceneData: { shout: 'HELLO!' }, steps: [
    ['Draw a big wide head.', 12],
    ['Draw two big eyes, with a dot in each.', 13, 14, 'd2', 'd3'],
    ['Draw a smile.', 'd4'],
    ['Draw two antennas, with a ball on top of each.', 'd0', 'd1', 4, 5],
    ['Draw a round body.', 10],
    ['Draw a round tummy.', 11],
    ['Draw two arms and two legs.', 8, 9, 6, 7],
    ['Draw two stars and a planet.', 0, 1, 2],
  ] },
  { page: 'castle', title: 'Castle', group: SPACE, done: 'Wow! You drew a castle!', steps: [
    ['Draw a big wall in the middle.', 12],
    ['Draw a tall tower on each side.', 6, 7],
    ['Draw a pointy roof on each tower.', 2, 3],
    ['Draw a flag on top of each roof.', 4, 5],
    ['Draw four square blocks along the top of the wall.', 8, 9, 10, 11],
    ['Draw a big door with a round top.', 13, 14],
    ['Draw a line down the middle of the door.', 'd0'],
    ['Draw a window in each tower.', 15, 16],
  ] },
];

const PAGE = 400, MARGIN = 22;
const { pages } = loadColoringPages();

function build(entry) {
  const page = pages.find((p) => p.id === entry.page);
  if (!page) throw new Error('No coloring page called ' + entry.page);

  // The parts this lesson uses, and the coloring page with only those shapes on it.
  const used = new Set();
  entry.steps.forEach((step) => step.slice(1).forEach((part) => {
    if (used.has(part)) throw new Error(`${entry.page}: part ${part} is drawn twice`);
    used.add(part);
  }));
  const shapeIds = page.shapes.map((s, i) => i).filter((i) => used.has(i));
  const stack = shapeIds.map((i) => page.shapes[i]);

  // Fit everything that is used onto the square page.
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const stretch = (pts) => pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
  stack.forEach((s) => stretch(G.flatten(G.segmentsOf(s)).pts));
  [...used].filter((p) => typeof p === 'string').forEach((p) => {
    const d = page.details[Number(p.slice(1))];
    if (!d) throw new Error(`${entry.page}: no detail ${p}`);
    G.detailSegments(d).forEach((segs) => stretch(G.flatten(segs).pts));
  });
  const k = Math.min((PAGE - MARGIN * 2) / (x1 - x0), (PAGE - MARGIN * 2) / (y1 - y0));
  const T = { k, dx: PAGE / 2 - ((x0 + x1) / 2) * k, dy: PAGE / 2 - ((y0 + y1) / 2) * k };

  const steps = entry.steps.map((step) => {
    const strokes = [];
    step.slice(1).forEach((part) => {
      if (typeof part === 'string') {
        G.detailSegments(page.details[Number(part.slice(1))]).forEach((segs) => strokes.push(G.svgPath(segs, T)));
        return;
      }
      const at = shapeIds.indexOf(part);
      if (at < 0 || !page.shapes[part]) throw new Error(`${entry.page}: no shape ${part}`);
      const seen = G.visibleOutline(stack, at);
      if (seen.whole) strokes.push(G.svgPath(G.segmentsOf(stack[at]), T));
      else seen.runs.forEach((run) => strokes.push(G.svgRun(run, T)));
    });
    if (!strokes.length) throw new Error(`${entry.page}: nothing to draw in "${step[0]}"`);
    return { say: step[0], strokes };
  });

  const lesson = { id: entry.page, title: entry.title, group: entry.group, tricky: true,
    intro: `Let's draw ${/^[aeiou]/i.test(entry.title) ? 'an' : 'a'} ${entry.title.toLowerCase()}!`, done: entry.done };
  if (entry.place) lesson.place = entry.place;
  if (entry.scene) lesson.scene = entry.scene;
  if (entry.sceneData) lesson.sceneData = entry.sceneData;
  lesson.steps = steps;
  return lesson;
}

function write(lesson) {
  const head = Object.keys(lesson).filter((key) => key !== 'steps').map((key) => `  ${key}: ${JSON.stringify(lesson[key])},`).join('\n');
  const steps = lesson.steps.map((s) => `    {\n      say: ${JSON.stringify(s.say)},\n      strokes: [\n${s.strokes.map((d) => `        ${JSON.stringify(d)},`).join('\n')}\n      ],\n    },`).join('\n');
  return `DrawApp.addLesson({\n${head}\n  steps: [\n${steps}\n  ],\n});\n`;
}

const out = path.join(__dirname, '../lessons/from-coloring-book.js');
const lessons = BOOK.map(build);
fs.writeFileSync(out, `// Pictures from the coloring book, as drawing lessons.\n// Made by draw/tools/from-coloring.js. To change one, edit the list in that file and run it again.\n\n${lessons.map(write).join('\n')}`);
const strokes = lessons.reduce((n, l) => n + l.steps.reduce((m, s) => m + s.strokes.length, 0), 0);
console.log(`${lessons.length} lessons, ${strokes} strokes, ${Math.round(fs.statSync(out).size / 1024)} KB -> ${path.relative(process.cwd(), out)}`);
