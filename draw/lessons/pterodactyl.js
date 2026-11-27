DrawApp.addLesson({
  id: 'pterodactyl',
  title: 'Pterodactyl',
  tricky: true,
  intro: "Let's draw a flying pterodactyl!",
  done: 'Amazing! You drew a pterodactyl!',
  scene: 'dino',
  place: 'dino',
  sceneData: { fly: true, shout: 'SCREECH!', sound: 'screech' },
  steps: [
    {
      say: 'Draw a small egg shape for the head.',
      strokes: [DrawApp.oval(245, 135, 26, 22, 0)],
    },
    {
      say: 'Draw a long pointy beak.',
      strokes: ['M266 122 L372 138 L264 151'],
    },
    {
      say: 'Draw a pointy crest on the back of the head.',
      strokes: ['M232 116 L160 82 L221 128'],
    },
    {
      say: 'Draw the neck and a round tummy hanging down.',
      strokes: ['M228 152 C205 185 190 220 196 255 C200 280 232 282 240 256 C250 220 252 185 256 156'],
    },
    {
      say: 'Draw the top of a big wing.',
      strokes: ['M204 200 C150 135 85 118 22 140'],
    },
    {
      say: 'Draw the wavy bottom of the wing, with three bumps.',
      strokes: ['M22 140 C55 160 72 185 76 212 C104 204 128 220 134 246 C156 236 180 244 197 258'],
    },
    {
      say: 'Now draw the other wing the same way.',
      strokes: ['M250 205 C290 170 345 172 388 205', 'M388 205 C360 215 345 232 340 252 C316 244 296 256 290 274 C274 264 256 262 242 262'],
    },
    {
      say: 'Draw two little legs with claws.',
      strokes: ['M206 272 L198 304 L186 312', 'M198 304 L206 316', 'M228 272 L228 306 L218 316', 'M228 306 L238 316'],
    },
    {
      say: 'Draw an eye, and a line along the beak.',
      strokes: [DrawApp.circle(248, 130, 4), 'M270 138 L360 138'],
    },
    {
      say: 'Draw the bones inside the wings.',
      strokes: ['M204 200 L76 212', 'M204 200 L134 246', 'M250 205 L340 252', 'M250 205 L290 274'],
    },
  ],
});
