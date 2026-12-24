import { tone } from '/js/kit/audio.js';

export const sounds = {
  go: () => [523, 784].forEach((f, i) => tone(f, 140, { type: 'triangle', gain: 0.1, at: i * 0.12 })),
  guessed: () => [784, 1047].forEach((f, i) => tone(f, 110, { type: 'triangle', gain: 0.1, at: i * 0.08 })),
  caught: () => tone(140, 520, { type: 'sawtooth', gain: 0.12 }),
  passed: () => tone(420, 80, { type: 'triangle', gain: 0.06 }),
  hurry: () => tone(880, 70, { gain: 0.04 }),
  stop: () => { tone(330, 240, { type: 'sawtooth', gain: 0.06 }); tone(220, 380, { type: 'sawtooth', gain: 0.06, at: 0.22 }); },
};
