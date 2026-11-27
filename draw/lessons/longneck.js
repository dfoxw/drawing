DrawApp.addLesson({
  id: 'longneck',
  title: 'Long Neck',
  intro: "Let's draw a long neck dinosaur!",
  done: 'Wow! You drew a long neck dinosaur!',
  scene: 'dino',
  place: 'dino',
  steps: [
    {
      say: 'Draw a big egg lying down. That is the tummy.',
      strokes: [DrawApp.oval(185, 235, 88, 55, 0)],
    },
    {
      say: 'Draw a long, long neck going up, with a little round head.',
      strokes: ['M228 187 C250 160 268 125 280 92 C288 62 345 58 348 88 C350 108 325 114 312 116 C304 150 290 185 266 213'],
    },
    {
      say: 'Draw a pointy tail at the back.',
      strokes: ['M108 208 C75 212 45 235 18 272 C55 268 85 268 106 260'],
    },
    {
      say: 'Draw two strong legs.',
      strokes: ['M140 282 V345 H172 V289', 'M208 288 V345 H240 V278'],
    },
    {
      say: 'Give your dinosaur an eye and a smile.',
      strokes: [DrawApp.circle(322, 82, 4), 'M322 100 Q334 106 344 96'],
    },
    {
      say: 'Draw some round spots on its back.',
      strokes: [DrawApp.circle(150, 215, 10), DrawApp.circle(185, 203, 10), DrawApp.circle(220, 218, 10)],
    },
  ],
});
