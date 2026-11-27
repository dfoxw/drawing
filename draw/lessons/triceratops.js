DrawApp.addLesson({
  id: 'triceratops',
  title: 'Triceratops',
  tricky: true,
  intro: "Let's draw a triceratops!",
  done: 'Amazing! You drew a triceratops!',
  scene: 'dino',
  place: 'dino',
  steps: [
    {
      say: 'Draw the face. It is round at the back, with a pointy beak at the front.',
      strokes: ['M328 122 C352 146 378 178 388 204 C392 218 386 230 374 232 C350 240 318 246 285 236 C278 200 296 150 328 122'],
    },
    {
      say: 'Draw a big curved frill behind the face, like a rainbow.',
      strokes: ['M286 236 C226 226 208 100 290 88 C310 86 326 100 326 122'],
    },
    {
      say: 'Triceratops has three horns. Draw two long ones and one little one.',
      strokes: ['M330 125 L346 70 L345 140', 'M350 146 L378 98 L361 159', 'M372 174 L394 156 L381 189'],
    },
    {
      say: 'Draw a big round back.',
      strokes: ['M234 160 C185 112 95 130 62 208'],
    },
    {
      say: 'Draw a pointy tail.',
      strokes: ['M62 208 C50 232 32 248 10 256 C36 268 60 268 82 258'],
    },
    {
      say: 'Draw two strong legs.',
      strokes: ['M82 258 V332 H124 V274', 'M214 270 V332 H254 V224'],
    },
    {
      say: 'Join the legs with a round tummy.',
      strokes: ['M124 274 C152 288 188 286 214 270'],
    },
    {
      say: 'Draw an eye, a nose and a smile.',
      strokes: [DrawApp.circle(326, 180, 5), DrawApp.circle(372, 206, 2.5), 'M382 220 C366 231 348 231 332 222'],
    },
    {
      say: 'Put round spots on the frill, and toes on the feet.',
      strokes: [
        DrawApp.circle(252, 196, 8), DrawApp.circle(246, 152, 8), DrawApp.circle(268, 116, 8),
        'M96 332 V320', 'M110 332 V320', 'M226 332 V320', 'M240 332 V320',
      ],
    },
  ],
});
