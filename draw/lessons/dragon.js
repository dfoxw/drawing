DrawApp.addLesson({
  id: 'dragon',
  title: 'Dragon',
  tricky: true,
  intro: "Let's draw a fire-breathing dragon!",
  done: 'Amazing! You drew a dragon!',
  scene: 'dino',
  place: 'dino',
  steps: [
    {
      say: 'Draw a long round head.',
      strokes: ['M242 118 C236 92 262 72 290 80 C312 84 332 92 332 106 C332 120 312 126 292 124 C274 132 252 132 242 118'],
    },
    {
      say: 'Draw two pointy horns.',
      strokes: ['M256 86 L244 52 L270 80', 'M278 79 L276 46 L292 80'],
    },
    {
      say: 'Draw a long curvy back, all the way down the tail.',
      strokes: ['M244 122 C218 150 222 185 198 208 C160 240 105 232 68 258 C45 274 34 296 30 318'],
    },
    {
      say: 'Draw a pointy tip on the tail, then the bottom of the tail.',
      strokes: ['M30 318 L10 312 L26 348 L38 326', 'M38 326 C58 300 88 292 120 298'],
    },
    {
      say: 'Draw the front of the neck and the chest.',
      strokes: ['M272 130 C262 160 270 200 262 240'],
    },
    {
      say: 'Draw two legs, and a tummy between them.',
      strokes: ['M120 298 V336 H158 V282', 'M262 240 V336 H226 V268', 'M158 282 C180 292 206 286 226 268'],
    },
    {
      say: 'Draw a big wing with a wavy edge.',
      strokes: ['M206 200 L150 62 C140 100 124 112 104 108 C108 140 96 158 74 160 C92 188 126 214 167 226'],
    },
    {
      say: 'Draw two lines inside the wing.',
      strokes: ['M206 200 L104 108', 'M206 200 L74 160'],
    },
    {
      say: 'Draw spikes down the neck and the tail.',
      strokes: ['M237 134 L216 130 L228 148', 'M224 157 L204 157 L219 173', 'M130 237 L114 216 L108 240', 'M96 245 L78 226 L74 252', 'M58 265 L38 252 L44 282'],
    },
    {
      say: 'Draw an eye, a nose and a smile.',
      strokes: [DrawApp.circle(286, 98, 4.5), DrawApp.circle(322, 100, 2), 'M330 110 C318 116 304 116 294 112'],
    },
    {
      say: 'Now make it breathe fire!',
      strokes: ['M334 100 L392 78 L372 100 L398 110 L372 116 L388 136 L334 114'],
    },
  ],
});
