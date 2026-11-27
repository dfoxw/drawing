DrawApp.addLesson({
  id: 'rocket',
  title: 'Rocket',
  tricky: true,
  intro: "Let's draw a space rocket!",
  done: 'Blast off! You drew a rocket!',
  scene: 'space',
  steps: [
    {
      say: 'Draw a tall rocket with a pointy top.',
      strokes: ['M200 40 C150 90 140 160 145 270 H255 C260 160 250 90 200 40'],
    },
    {
      say: 'Draw a curved line near the top.',
      strokes: ['M158 122 Q200 106 242 122'],
    },
    {
      say: 'Draw a round window, with a smaller circle inside.',
      strokes: [DrawApp.circle(200, 172, 27), DrawApp.circle(200, 172, 16)],
    },
    {
      say: 'Draw a fin on each side.',
      strokes: ['M145 215 C110 240 95 280 95 315 L145 285', 'M255 215 C290 240 305 280 305 315 L255 285'],
    },
    {
      say: 'Draw the engine at the bottom.',
      strokes: ['M165 270 L160 295 H240 L235 270'],
    },
    {
      say: 'Draw big flames shooting out.',
      strokes: ['M165 295 C160 330 180 350 200 388 C220 350 240 330 235 295', 'M185 297 C183 320 192 335 200 354 C208 335 217 320 215 297'],
    },
    {
      say: 'Draw a stripe across the rocket.',
      strokes: ['M146 232 H254', 'M146 246 H254'],
    },
    {
      say: 'Draw a planet with a ring.',
      strokes: [DrawApp.circle(330, 92, 20), DrawApp.oval(330, 92, 36, 9, 160)],
    },
    {
      say: 'Draw twinkly stars all around.',
      strokes: ['M60 96 V124', 'M46 110 H74', 'M62 222 V246', 'M50 234 H74', 'M340 214 V240', 'M327 227 H353'],
    },
  ],
});
