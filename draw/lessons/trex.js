DrawApp.addLesson({
  id: 'trex',
  title: 'T-Rex',
  intro: "Let's draw a T-Rex!",
  done: 'Roar! You drew a T-Rex!',
  scene: 'dino',
  place: 'dino',
  steps: [
    {
      say: 'Draw a big box with round corners. That is the head.',
      strokes: ['M235 70 H335 Q355 70 355 90 V130 Q355 150 335 150 H235 Q215 150 215 130 V90 Q215 70 235 70'],
    },
    {
      say: 'Draw a big egg under the head. That is the body.',
      strokes: [DrawApp.oval(205, 240, 62, 92, 18)],
    },
    {
      say: 'Draw a long pointy tail.',
      strokes: ['M150 235 C110 250 65 285 22 335 C80 330 130 325 172 318'],
    },
    {
      say: 'Draw two legs with big feet.',
      strokes: ['M168 322 V365 H208 V350 H190 V328', 'M222 328 V365 H262 V350 H244 V322'],
    },
    {
      say: 'T-Rex has tiny arms. Draw two tiny arms.',
      strokes: ['M258 205 L292 215 L302 205', 'M252 235 L286 247 L296 238'],
    },
    {
      say: 'Draw an eye and zigzag teeth.',
      strokes: [DrawApp.circle(300, 95, 6), 'M240 125 L254 137 L268 125 L282 137 L296 125 L310 137 L324 125 L338 137 L352 127'],
    },
  ],
});
