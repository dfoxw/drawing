# Let's Draw!

A drawing teacher for small children. It runs in any browser on a touchscreen laptop, an Amazon Fire tablet or an iPad. There is nothing to install and no account.

Each picture is built one small step at a time. A voice says what to draw, a moving dot shows how, and the child draws it with a finger. At the end the child colours the picture in and it comes to life.

## What is in it

- **Four pictures**: a house, a long-neck dinosaur, a stegosaurus and a T-Rex.
- **Three levels for each picture**, shown as stars. A level opens when the one before it is finished.
  1. Trace over bold dots.
  2. The dots are faint.
  3. No dots. Copy the little picture.
- **No marks, no scores.** Nothing is ever shown as wrong. When a step has been traced, the dots fade and stars pop out. The Next button works after any line at all.
- **A reward at the end.** The house gets smoke from its chimney, and a tap switches between day and night with glowing windows. Dinosaurs stomp across a volcano land and roar when tapped.
- **My Drawings.** Every finished picture is kept. Each one can be watched being drawn again, brought back to life, saved as an image, or deleted with a press and hold.
- **For grown-ups** (the gear button): turn the voice and sounds off, open every level, or erase everything.

## How to use it

**On this computer:** open `index.html` in a browser.

**On tablets:** put it on the web with GitHub Pages, which is free.

1. On GitHub, open this repository's **Settings**, then **Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**.
3. Pick the branch and the `/ (root)` folder, then **Save**.
4. After a minute the app is at `https://<your-user-name>.github.io/drawing/`.

Then open that address on each tablet and use the browser menu to **Add to Home Screen**. It opens full screen from its own icon, and keeps working without internet after the first visit.

Drawings and stars are stored on each device separately. Clearing the browser's site data removes them.

## Adding a new picture

A picture is one small file in `lessons/`. Copy an existing one, change it, and add a `<script>` line for it in `index.html` next to the others.

```js
DrawApp.addLesson({
  id: 'ball',                       // unique, used to remember stars
  title: 'Ball',
  intro: "Let's draw a ball!",      // spoken at the start
  done: 'Wow! You drew a ball!',    // spoken at the end
  scene: 'dino',                    // 'house', 'dino', or leave out for a happy dance
  steps: [
    { say: 'Draw a big circle.', strokes: [DrawApp.circle(200, 200, 120)] },
    { say: 'Draw a curvy line across it.', strokes: ['M90 160 Q200 240 310 160'] },
  ],
});
```

- The page is a square, 400 wide and 400 tall. `0 0` is the top left corner.
- Each stroke is an [SVG path](https://developer.mozilla.org/en-US/docs/Web/SVG/Tutorial/Paths). The demo dot follows it from start to end, so write it in the direction a hand would draw it.
- `DrawApp.circle(cx, cy, r)` and `DrawApp.oval(cx, cy, rx, ry, tilt)` save writing curves by hand.
- Keep it to about six steps, each with one idea and a short sentence.
- Open `tools/preview.html` to see every step of every lesson side by side.

The `dino` scene works for any creature or vehicle: it crops the drawing and walks it across the land. The `house` scene needs the extra `sceneData` shown in `lessons/house.js`.

## How it is built

Plain HTML, CSS and JavaScript. No build step and no dependencies.

| File | Job |
| --- | --- |
| `index.html` | The screens and the list of lessons |
| `css/style.css` | All the looks and animations |
| `js/core.js` | Lesson list, saved stars and drawings, stroke drawing |
| `js/ink.js` | Finger, pen and mouse drawing on the page |
| `js/guide.js` | The dots to trace, the demo, and noticing a finished trace |
| `js/sound.js` | The voice and the sound effects, made in the browser |
| `js/scenes.js` | The come-to-life scenes |
| `js/app.js` | The flow between screens |
| `sw.js`, `manifest.webmanifest`, `icons/` | Home screen icon and offline use |

## Tests

```bash
node --test tests/*.test.js
```

checks the lesson files. A second test plays every lesson at every level in a real browser, on two screen sizes, and checks the gallery and offline use. It needs [Playwright](https://playwright.dev):

```bash
npm install --no-save playwright
```

```bash
node tests/e2e.js
```
