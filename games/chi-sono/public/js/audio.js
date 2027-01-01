import { tone } from '/js/kit/audio.js';

export const sounds = {
  done: () => tone(1200, 40, { gain: 0.03 }),
  turn: () => { tone(523, 90, { type: 'triangle', gain: 0.08 }); tone(784, 140, { type: 'triangle', gain: 0.08, at: 0.09 }); },
  guessed: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 160, { type: 'triangle', gain: 0.08, at: i * 0.1 })),
};
