DrawApp.addLesson({
  id: 'house',
  title: 'House',
  intro: "Let's draw a house!",
  done: 'Wow! You drew a house!',
  scene: 'house',
  // Where the scene adds its magic: window panes [x, y, w, h], the chimney top [x, y]
  // and the floor line. bodySteps are the steps that fix where the house sits on the page.
  sceneData: {
    bodySteps: [0, 1],
    floor: 350,
    windows: [[130, 220, 36, 36], [234, 220, 36, 36]],
    chimney: [260, 92],
  },
  steps: [
    {
      say: 'Draw a big square.',
      strokes: ['M110 190 H290 V350 H110 Z'],
    },
    {
      say: 'Put a pointy triangle on top. That is the roof.',
      strokes: ['M90 190 L200 85 L310 190 Z'],
    },
    {
      say: 'Draw a tall door.',
      strokes: ['M180 350 V268 H220 V350', DrawApp.circle(211, 312, 4)],
    },
    {
      say: 'Draw two little square windows.',
      strokes: ['M130 220 H166 V256 H130 Z', 'M234 220 H270 V256 H234 Z'],
    },
    {
      say: 'Add a chimney on the roof.',
      strokes: ['M245 128 V92 H275 V157'],
    },
    {
      say: 'Draw a round sun, with lines all around it.',
      strokes: [
        DrawApp.circle(72, 72, 28),
        'M72 34 V18', 'M98.9 45.1 L110.2 33.8', 'M110 72 H126', 'M98.9 98.9 L110.2 110.2',
        'M72 110 V126', 'M45.1 98.9 L33.8 110.2', 'M34 72 H18', 'M45.1 45.1 L33.8 33.8',
      ],
    },
  ],
});
