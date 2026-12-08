import { tone } from '/js/kit/audio.js';

export const sounds = {
  gift: () => { tone(784, 90, { type: 'triangle', gain: 0.08 }); tone(1047, 140, { type: 'triangle', gain: 0.08, at: 0.08 }); },
  houses: () => [659, 784, 988].forEach((f, i) => tone(f, 140, { type: 'triangle', gain: 0.08, at: i * 0.1 })),
  found: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 170, { type: 'triangle', gain: 0.1, at: i * 0.1 })),
};
