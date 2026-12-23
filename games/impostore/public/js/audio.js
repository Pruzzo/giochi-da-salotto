import { tone } from '/js/kit/audio.js';

export const sounds = {
  flip: () => tone(1200, 40, { gain: 0.03 }),
  turn: () => { tone(523, 90, { type: 'triangle', gain: 0.08 }); tone(784, 140, { type: 'triangle', gain: 0.08, at: 0.09 }); },
  hurry: () => tone(880, 70, { gain: 0.04 }),
  stop: () => { tone(330, 240, { type: 'sawtooth', gain: 0.06 }); tone(220, 380, { type: 'sawtooth', gain: 0.06, at: 0.22 }); },
  vote: () => tone(180, 90, { type: 'square', gain: 0.04 }),
  caught: () => [392, 330, 262].forEach((f, i) => tone(f, 260, { type: 'sawtooth', gain: 0.05, at: i * 0.2 })),
  reveal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 160, { type: 'triangle', gain: 0.1, at: i * 0.11 })),
};
