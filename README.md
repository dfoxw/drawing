# Draw & Color

One app for small children with two things to do: learn to draw a picture step by step, and color pictures in. It runs in any browser on a touchscreen laptop, an Amazon Fire tablet or an iPad. There is nothing to install and no account.

## How it fits together

1. **Who's playing?** Each kid taps their name. Every kid has their own stars, drawings and colored pages.
2. **Draw or Color?** Two big doors.
3. **Draw** teaches a picture one small step at a time. A voice says what to draw, a moving dot shows how, and the child draws it with a finger.
4. **Color** is the coloring book: 400 pages, 24 crayons, four brush sizes, zoom, and a report card.
5. **The crayon button joins the two.** It sends a finished drawing to the coloring book, where it becomes a page in My Pictures that any kid can color.

## Draw

- **Four starter pictures**: a house, a long-neck dinosaur, a stegosaurus and a T-Rex. Each has six or seven steps made of simple shapes.
- **Five trickier pictures**: a triceratops, a pterodactyl, a roaring T-Rex, a fire-breathing dragon and a rocket. Each has nine to eleven steps with flowing curves and more detail.
- **Three levels for each picture**, shown as stars. A level opens when the one before it is finished.
  1. Trace over bold dots.
  2. The dots are faint.
  3. No dots. Copy the little picture.
- **No marks, no scores.** Nothing is ever shown as wrong. When a step has been traced, the dots fade and stars pop out. The Next button works after any line at all.
- **A reward at the end.** The house gets smoke from its chimney, and a tap switches between day and night with glowing windows. Dinosaurs stomp across a volcano land and roar when tapped. The pterodactyl flies and screeches. The rocket floats in space and blasts off.
- **My Drawings.** Finished pictures are kept, the newest 40 for each kid. Each one can be watched being drawn again, brought back to life, sent to the coloring book, saved as an image, or deleted with a press and hold.
- **For grown-ups** (the gear button): turn the voice and sounds off, open every level, or erase that kid's stars and drawings.

## Color

- **400 pages** in eleven groups, from trucks and dinosaurs to letters and patterns.
- **My Pictures** holds drawings sent over from Draw, and any picture a grown-up uploads.
- **Color stays inside the shape** the stroke started in. Going over a line counts as a mistake, in Easy or Strict mode.
- **I'm Done!** shows a report card with a grade and stars, and can save the picture.
- **Start over** needs a two second hold, and the old picture can always be brought back.

## For grown-ups

- **Kids** are added and removed on the Who's playing screen. Removing a kid removes their colored pages, stars and drawings.
- **Export Backup** saves every kid's colored pages, uploaded pictures, stars and drawings into one file. **Import Backup** merges such a file into another device without replacing newer work.
- **Mute** is shared: turning the sound off in one half of the app turns it off in the other.
- Everything is stored on each device separately. Clearing the browser's site data removes it.

## How to use it

**On this computer:** open `index.html` in a browser.

**On tablets:** put it on the web with GitHub Pages, which is free.

1. On GitHub, open this repository's **Settings**, then **Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Pick the branch and the `/ (root)` folder, then **Save**.
4. After a minute the app is at `https://<your-user-name>.github.io/drawing/`.

Then open that address on each tablet and use the browser menu to **Add to Home Screen**. It opens full screen from its own icon, and keeps working without internet after the first visit.

## Adding a new picture to draw

A picture is one small file in `draw/lessons/`. Copy an existing one, change it, and add a `<script>` line for it in `draw/index.html` and in `draw/tools/preview.html`, next to the others.

```js
DrawApp.addLesson({
  id: 'ball',                       // unique, used to remember stars
  title: 'Ball',
  intro: "Let's draw a ball!",      // spoken at the start
  done: 'Wow! You drew a ball!',    // spoken at the end
  scene: 'dino',                    // 'house', 'dino', 'space', or leave out for a happy dance
  tricky: true,                     // leave out for a starter picture
  steps: [
    { say: 'Draw a big circle.', strokes: [DrawApp.circle(200, 200, 120)] },
    { say: 'Draw a curvy line across it.', strokes: ['M90 160 Q200 240 310 160'] },
  ],
});
```

- The page is a square, 400 wide and 400 tall. `0 0` is the top left corner.
- Each stroke is an [SVG path](https://developer.mozilla.org/en-US/docs/Web/SVG/Tutorial/Paths). The demo dot follows it from start to end, so write it in the direction a hand would draw it.
- `DrawApp.circle(cx, cy, r)` and `DrawApp.oval(cx, cy, rx, ry, tilt)` save writing curves by hand.
- Keep a starter picture to about six steps, and a tricky one to twelve at most. Each step is one idea and a short sentence.
- Open `draw/tools/preview.html` to see every step of every lesson side by side. Add `?only=dragon&big` to the address to look closely at one.

The `dino` scene works for any creature: it crops the drawing and walks it across the land. Add `sceneData: { fly: true, shout: 'SCREECH!', sound: 'screech' }` to make it fly, change the word in the bubble, or change the sound. The `space` scene suits anything that flies upward. The `house` scene needs the extra `sceneData` shown in `draw/lessons/house.js`.

Coloring pages live in `color/color.js`, in the `PAGES` list and the page builders after it.

## How it is built

Plain HTML, CSS and JavaScript. No build step and no dependencies. The app is two pages that share one set of kids.

| File | Job |
| --- | --- |
| `index.html` | Who's playing, the Draw or Color home, and the coloring book |
| `color/color.css`, `color/color.js` | The coloring book's looks and code, plus the home screen |
| `draw/index.html` | The drawing app's screens and its list of lessons |
| `draw/css/style.css` | The drawing app's looks and animations |
| `draw/js/core.js` | Which kid is drawing, lesson list, saved stars and drawings, stroke drawing |
| `draw/js/ink.js` | Finger, pen and mouse drawing on the page |
| `draw/js/guide.js` | The dots to trace, the demo, and noticing a finished trace |
| `draw/js/sound.js` | The voice and the sound effects, made in the browser |
| `draw/js/scenes.js` | The come-to-life scenes |
| `draw/js/app.js` | The flow between the drawing app's screens |
| `sw.js`, `manifest.webmanifest`, `icons/` | Home screen icon and offline use |

The two pages talk through the browser's storage:

| Name | Where | What it holds |
| --- | --- | --- |
| `dc_kid` | localStorage | The kid chosen on the home page |
| `lets-draw-v1:<kid id>` | localStorage | That kid's drawing stars and drawings |
| `tcb_muted` | localStorage | Sound on or off, for the whole app |
| `dc_pending_page` | sessionStorage | A drawing on its way to the coloring book |
| `TheColoringBookDB_v1` | IndexedDB | Kids, colored pages and My Pictures |

## Tests

```bash
node --test tests/*.test.js
```

checks the lesson files and that the two pages agree on their storage names. A second test plays the whole app in a real browser: it picks a kid, draws every picture at every level, sends a drawing to the coloring book and colors it, checks that a second kid starts fresh, and checks offline use. It takes a few minutes and needs [Playwright](https://playwright.dev):

```bash
npm install --no-save playwright
```

```bash
node tests/e2e.js
```
