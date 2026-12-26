import { tone } from '/js/kit/audio.js';

export const sounds = {
  turn: () => { tone(523, 90, { type: 'triangle', gain: 0.08 }); tone(784, 140, { type: 'triangle', gain: 0.08, at: 0.09 }); },
  right: () => { tone(784, 90, { type: 'triangle', gain: 0.09 }); tone(1175, 160, { type: 'triangle', gain: 0.09, at: 0.08 }); },
  hint: () => tone(660, 160, { type: 'triangle', gain: 0.07 }),
  hurry: () => tone(880, 70, { gain: 0.04 }),
  reveal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 160, { type: 'triangle', gain: 0.1, at: i * 0.11 })),
};
