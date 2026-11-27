DrawApp.addLesson({
  id: 'bigrex',
  title: 'Roaring T-Rex',
  tricky: true,
  intro: "Let's draw a roaring T-Rex!",
  done: 'Roar! You drew a roaring T-Rex!',
  scene: 'dino',
  place: 'dino',
  steps: [
    {
      say: 'Draw the top of the head, with a big round nose.',
      strokes: ['M255 120 C255 85 285 70 320 75 C350 78 372 95 370 118 C355 126 320 130 290 140'],
    },
    {
      say: 'Draw the bottom jaw, wide open.',
      strokes: ['M290 140 C315 150 340 160 358 160 C362 175 340 190 310 190 C295 190 280 185 270 175'],
    },
    {
      say: 'Draw a long back, all the way to the tip of the tail.',
      strokes: ['M255 120 C235 150 200 175 160 190 C110 205 60 215 15 200'],
    },
    {
      say: 'Draw the bottom of the tail.',
      strokes: ['M15 200 C60 235 110 245 150 250'],
    },
    {
      say: 'Draw the chest and tummy.',
      strokes: ['M270 175 C280 212 272 246 248 266'],
    },
    {
      say: 'Draw a big strong leg with a foot.',
      strokes: ['M158 252 C152 286 166 308 182 318 L176 348 H228 C230 338 220 334 208 334 L212 312 C228 302 236 286 236 268'],
    },
    {
      say: 'Draw the other leg behind it.',
      strokes: ['M228 296 L242 348 H288 C290 338 280 334 268 334 L250 266'],
    },
    {
      say: 'Draw two tiny arms with claws.',
      strokes: ['M266 212 L294 224 L304 214', 'M294 224 L302 234', 'M262 234 L286 246 L296 238'],
    },
    {
      say: 'Draw sharp zigzag teeth, top and bottom.',
      strokes: ['M298 139 L306 150 L314 136 L322 148 L330 133 L338 145 L346 129 L354 141 L362 124', 'M304 148 L312 156 L320 150 L328 159 L336 153 L344 162 L352 157'],
    },
    {
      say: 'Draw an angry eye and a nose hole.',
      strokes: [DrawApp.circle(300, 102, 6), 'M286 88 L314 94', DrawApp.circle(354, 96, 2.5)],
    },
    {
      say: 'Draw stripes down the back.',
      strokes: ['M205 174 L212 196', 'M172 187 L178 210', 'M138 198 L143 222', 'M102 207 L106 230', 'M68 211 L72 232'],
    },
  ],
});
