DrawApp.addLesson({
  id: 'stego',
  title: 'Stegosaurus',
  intro: "Let's draw a stegosaurus!",
  done: 'Wow! You drew a stegosaurus!',
  scene: 'dino',
  place: 'dino',
  steps: [
    {
      say: 'Draw a big hill. That is the body.',
      strokes: ['M80 285 C95 160 280 160 300 285 Z'],
    },
    {
      say: 'Draw a little head at the front.',
      strokes: ['M292 245 C320 228 372 240 374 262 C375 282 335 290 300 285'],
    },
    {
      say: 'Draw a pointy tail at the back.',
      strokes: ['M86 250 C60 250 35 240 14 218 C28 262 52 282 80 285'],
    },
    {
      say: 'Draw two strong legs.',
      strokes: ['M120 285 V342 H152 V285', 'M228 285 V342 H260 V285'],
    },
    {
      say: 'Draw pointy triangles along its back.',
      strokes: ['M108 222 L112 172 L140 196', 'M150 190 L170 138 L192 180', 'M202 180 L226 140 L242 194', 'M252 202 L276 174 L280 228'],
    },
    {
      say: 'Give your dinosaur an eye and a smile.',
      strokes: [DrawApp.circle(345, 252, 4), 'M346 272 Q358 274 366 264'],
    },
    {
      say: 'Add two spikes on the tail.',
      strokes: ['M40 239 L36 204 L56 245', 'M22 226 L10 192 L38 236'],
    },
  ],
});
