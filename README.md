# Draw & Color

One app for small children with three things to do: learn to draw a picture step by step, color pictures in, and fly a toy helicopter. It runs in any browser on a touchscreen laptop, an Amazon Fire tablet or an iPad. There is nothing to install and no account.

## How it fits together

1. **Who's playing?** Each kid taps their name. Every kid has their own stars, drawings and colored pages.
2. **Draw, Color or Fly?** Three big doors. Fly is a flying game, described further down.
3. **Draw** teaches a picture one small step at a time. A voice says what to draw, a moving dot shows how, and the child draws it with a finger.
4. **Color** is the coloring book: 400 pages, 24 crayons, four brush sizes, zoom, and a report card.
5. **The crayon button joins the two.** It sends a finished drawing to the coloring book, where it becomes a page in My Pictures that any kid can color.

## Draw

Draw opens on **the world**: four places that fill up with the kid's own drawings.

| Place | Who lives there |
| --- | --- |
| Dino Land | The six dinosaurs and the dragon |
| Town | The house, the castle, the trucks, cars and train, the helicopter and airplane, and the pets |
| Sea | The submarine, shark, octopus and crab |
| Space | The rocket, flying saucer, alien and robot |

- **A dotted shadow is a picture waiting to be drawn.** Tapping it starts the lesson.
- **A finished drawing moves in and stays.** It arrives to confetti and a cheer, then walks, drives, flies or swims about with everything else the kid has drawn there.
- **Tapping a drawing** makes its noise and opens a small card: its stars, a button to draw it again at the next level, and the crayon that sends it to the coloring book.
- **Each place's tab counts** how many of its pictures are drawn, so it is easy to see what is missing.
- **A plain list** of all the pictures is one tap away, on the button with four squares.

The world shows the newest drawing of each picture. Each kid has their own world.

- **Four starter pictures**: a house, a long-neck dinosaur, a stegosaurus and a T-Rex. Each has six or seven steps made of simple shapes.
- **Five trickier pictures**: a triceratops, a pterodactyl, a roaring T-Rex, a fire-breathing dragon and a rocket. Each has nine to eleven steps with flowing curves and more detail.
- **Twenty pictures from the coloring book**, in three groups. They are the same pictures the kids color, so a kid can learn to draw a favorite page.
  - Things That Go: monster truck, fire truck, dump truck, police car, tractor, steam train, helicopter, airplane, submarine.
  - Animals: lion, teddy bear, kitty cat, puppy, shark, octopus, crab.
  - Robots, Space and Castles: robot, flying saucer, alien friend, castle.
- **Three levels for each picture**, shown as stars. A level opens when the one before it is finished.
  1. Trace over bold dots.
  2. The dots are faint.
  3. No dots. Copy the little picture.
- **No marks, no scores.** Nothing is ever shown as wrong. When a step has been traced, the dots fade, stars pop out, and the next step starts by itself. Every line of the step has to be drawn first, so nobody is moved on before the last eye or wheel. The green arrow skips ahead after any line at all, and is the way forward on the three-star level, where there are no dots to check against.
- **Full screen.** A button on the list of pictures and on the drawing page fills the whole screen, with no browser bars to tap by mistake. It is remembered while the app stays open, so coming back from the coloring book goes full screen again on the first tap. It is not offered on iPhones, which do not allow it, or when the app was opened from a home screen icon, where it already fills the screen.
- **Every picture has its own noise.** Dinosaurs roar, the pterodactyl screeches, trucks rev, the fire truck and police car sound a siren, the train whistles, the kitty meows, the puppy barks and the robot beeps.
- **My Drawings.** Finished pictures are kept, the newest 40 for each kid, and always the newest one of every picture. Each one can be watched being drawn again, played in a scene of its own, sent to the coloring book, saved as an image, or deleted with a press and hold. In its own scene the house switches between day and night with glowing windows, and the rocket blasts off.
- **For grown-ups** (the gear button): turn the voice and sounds off, open every level, or erase that kid's stars and drawings.

## Color

- **400 pages** in eleven groups, from trucks and dinosaurs to letters and patterns.
- **My Pictures** holds drawings sent over from Draw, and any picture a grown-up uploads.
- **Color stays inside the shape** the stroke started in. Going over a line counts as a mistake, in Easy or Strict mode.
- **I'm Done!** shows a report card with a grade and stars, and can save the picture.
- **Start over** needs a two second hold, and the old picture can always be brought back.

## For grown-ups

- **Kids** are added and removed on the Who's playing screen. Removing a kid removes their colored pages, stars and drawings.
- **Family Sync** keeps every device the same without any files to move. It is off until it is set up. See the next section.
- **Export Backup** saves every kid's colored pages, uploaded pictures, stars and drawings into one file. **Import Backup** merges such a file into another device without replacing newer work.
- **Mute** is shared: turning the sound off in one half of the app turns it off in the other.
- Everything is always stored on the device first. Clearing the browser's site data removes that copy.

## Family sync

With family sync on, a picture colored on the tablet shows up on the laptop, and stars earned on the laptop show up on the tablet. Nobody has to export or import anything.

- **Every device keeps its own full copy.** The app works exactly the same with no internet. Changes made offline are uploaded the next time there is internet.
- **The newest change wins** when the same page was colored on two devices. Stars are the exception: the higher level always wins, so a kid can never lose a star.
- **Deleting is shared too.** A drawing or kid removed on one device is removed on the others.
- **Turning it on uploads what is already there,** including anything brought in with Import Backup. Turning it off deletes nothing.

Not shared: the "Get My Picture Back" copy, the mute and open-every-level settings, and any single colored page bigger than about one megabyte, which is rare.

### Setting it up, once

The shared copy lives in a free Google Firebase database that you own. Setting it up takes about ten minutes.

1. Go to <https://console.firebase.google.com> and sign in with a Google account. Create a project. Any name will do, and Analytics can be off.
2. In the left menu open **Build**, then **Firestore Database**. Choose **Create database**, pick a location near you, and start in **production mode**.
3. Choose a **family password**: lowercase letters, numbers and dashes, at least twelve characters. Treat it like a house key.
4. Open the database's **Rules** tab, replace everything there with the rules below, put your family password between the quotes, and choose **Publish**.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /families/{family}/items/{item} {
      allow read, write: if family == 'put-your-family-password-here';
    }
  }
}
```

5. Open **Project settings** (the gear), and under **Your apps** add a **Web app**. Firebase then shows a block of settings. Two of them are needed: `projectId` and `apiKey`.
6. Put those two values into `sync/config.js` in this repository. They identify the database. They are not passwords, and are safe to commit.
7. On each device, open the app, and on the Who's playing screen choose **Family Sync**. Type the family password and choose **Turn On**.

The button then shows **On**, **Offline** or **Problem**. Tapping it says when the last sync was and how many changes are waiting.

### Good to know

- **Who can see the pictures.** The kids' first names and pictures are stored in your Firebase project. Anyone who has both the project ID, which is public in this repository, and the family password could read or change them. Choose a long password and do not share it.
- **Cost.** At the time of writing the free Firebase plan allows 1 GB stored, 50,000 reads a day and 20,000 writes a day. A family is far inside that. Checking for news costs one read.
- **Changing the family password** means changing it in the rules, then turning sync off and on again on each device.
- **Clocks.** "Newest" is judged by each device's own clock, so a device with a badly wrong date can win when it should not.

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

The `dino` scene works for any creature or vehicle: it crops the drawing and moves it across the land. Its `sceneData` options are:

| Option | What it does |
| --- | --- |
| `fly: true` | Glides through the air, or swims, instead of stomping |
| `drive: true` | Rolls along smoothly, for things with wheels |
| `faces: 'left'` | Says the picture is drawn facing left, so it still moves forwards |
| `land: 'sea'` | An undersea world instead of the volcano land |
| `shout: 'VROOM!'` | The word in the bubble |
| `sound: 'vroom'` | One of the sounds in `draw/js/sound.js` |

The `space` scene suits anything that flies upward. The `house` scene needs the extra `sceneData` shown in `draw/lessons/house.js`. A lesson can also name a `group`, which becomes a heading on the list of pictures.

A new picture finds its own home in the world. Anything with the `space` scene lives in Space, anything with `land: 'sea'` lives in the Sea, and everything else lives in Town. Add `place: 'dino'`, `'town'`, `'sea'` or `'space'` to choose. How it moves there follows the same options: `fly`, `drive`, or hopping. A picture with the `house` scene or no scene stands still, like a building.

### Turning a coloring page into a drawing lesson

The twenty coloring book pictures were not redrawn by hand. A small tool reads the page out of the coloring book and writes the lesson:

```bash
node draw/tools/from-coloring.js
```

It rewrites `draw/lessons/from-coloring-book.js`. To add another page, add an entry to the `BOOK` list at the top of `draw/tools/from-coloring.js`: the page's id, a title, and for each step a sentence and the numbers of the shapes drawn in that step. The tool keeps only the outlines that can be seen on the finished page, so nobody is asked to draw a line that another shape covers. Leaving a shape out of every step leaves it out of the lesson, which is how the ground and clouds were dropped. It needs [Node.js](https://nodejs.org) and nothing else.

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
| `draw/js/scenes.js` | The backgrounds, and the single-drawing scenes played from My Drawings |
| `draw/js/world.js` | The world: the four places, where everything stands, and how it moves |
| `draw/js/app.js` | The flow between the drawing app's screens |
| `sync/config.js` | Which cloud database family sync uses. Empty means sync is off |
| `sync/sync.js` | Family sync: uploads local changes and brings in other devices' changes |
| `sw.js`, `manifest.webmanifest`, `icons/` | Home screen icon and offline use |

The two pages talk through the browser's storage:

| Name | Where | What it holds |
| --- | --- | --- |
| `dc_kid` | localStorage | The kid chosen on the home page |
| `lets-draw-v1:<kid id>` | localStorage | That kid's drawing stars and drawings |
| `tcb_muted` | localStorage | Sound on or off, for the whole app |
| `dc_pending_page` | sessionStorage | A drawing on its way to the coloring book |
| `TheColoringBookDB_v1` | IndexedDB | Kids, colored pages and My Pictures |
| `dc_sync_family` | localStorage | The family password, on this device |
| `dc_sync_state` | localStorage | When each shared item last changed, and what still has to upload |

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

A third test checks family sync with three browsers acting as three devices: uploading what is already there, a new device receiving everything, deleting, playing with no internet, the star rule and a wrong password. It talks to a stand-in for the cloud database, `tests/mock-cloud.js`, so it needs no account.

```bash
node tests/sync-e2e.js
```

## Fly: Helicopter Hills

The third door on the home screen opens `helicopter-hills.html`, a 3D flying game in one file. A toy helicopter flies over a candy-coloured island. There is no reading and no losing.

- **Steering:** drag anywhere on the left side of the screen. The helicopter flies forward by itself.
- **Three round buttons:** the rocket goes fast, the drop lets go of paint, rubber ducks and water balloons, and the horn honks at the animals.
- **Things to find:** hoops, stars and balloons, sheep, cows, pigs, chickens and penguins, a sleepy dragon, a piñata, a rain cloud, jelly domes, a bell, whales and dolphins, and toys to pick up on a rope.
- **Full screen:** the four-corners button at the top fills the screen and gives it back. On a touch screen the play button fills the screen too.
- **The house button** goes back to the home screen for the same kid. It only shows when the game was opened from the Fly door.
- **Works offline** after the first visit, like the rest of the app. The file also plays by itself when saved to a tablet and opened there.
- **It keeps nothing:** no stars or scores are saved, and it shares nothing with Draw or Color.

The game is built in a separate private project and copied here as one finished file, so it is not edited in this repository. Its test opens it from the home screen at three screen sizes, flies, tries full screen and comes home:

```bash
node tests/fly-e2e.js
```

## Brain Break

`brain-break.html` is a separate game in one file. It is not part of Draw & Color and shares nothing with it.

The players stand back from the device and move their whole bodies: step left, step right, jump, duck, dance and freeze. The camera watches which way they move. Several kids can play at once.

The main game is **World Run**: a first-person run through a bright 3D world, drawn the way early 3D games drew theirs, with nothing scary in it. Running on the spot moves the player forward, and the faster they run the faster they go. Along the way there are fences to jump, banners to duck under, things to dodge to the left or right, and stars to collect. There are five worlds to pick from, each with its own course:

| Run | World |
| --- | --- |
| Dino Canyon | Sandstone canyon walls with fossils, dinosaurs and palm trees |
| Space Station | Metal corridors with windows onto the stars, aliens and robots |
| Candy Castle | Striped candy walls, cakes and sweets |
| Deep Sea Tunnel | Coral walls with portholes, fish and turtles |
| Truck City | Brick streets with garage doors, trucks and road barriers |

A run's course is the same every time, so kids can learn it. The length setting makes the course longer or shorter. A player who reaches an obstacle without doing the move simply waits there, and is helped past after a few seconds, so nobody gets stuck.

There are also three shorter games: Follow the Arrows, This or That, and Freeze Dance.

- **The camera picture never leaves the device.** Each picture is compared with the one before it to find movement. Nothing is recorded, saved or sent.
- **Nothing is downloaded.** The movement detection, the voice, the sounds and the music are all in the file.
- **It needs a secure address** to use the camera: the GitHub Pages address works, and so does opening the file in Chrome on a computer.
- **With no camera** it still plays, using on-screen buttons or the arrow keys. In World Run, hold the orange button or the space bar to run.
- **For grown-ups** (the gear button): how easily moves are noticed, set-up tips, and a way to try the camera with the numbers showing.

Its test plays every game and every run with buttons and keys, then feeds the browser a made-up camera video of a figure that steps left and right, jumps, ducks, dances and freezes, and checks the game notices each move:

```bash
node tests/brain-break-e2e.js
```
