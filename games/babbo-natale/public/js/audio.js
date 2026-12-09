import { tone } from '/js/kit/audio.js';

export const sounds = {
  hurry: () => tone(880, 70, { gain: 0.04 }),
  arrive: () => { tone(1175, 90, { type: 'triangle', gain: 0.06 }); tone(1568, 160, { type: 'triangle', gain: 0.06, at: 0.09 }); },
  news: () => [392, 523, 392, 523].forEach((f, i) => tone(f, 120, { type: 'square', gain: 0.05, at: 0.3 + i * 0.13 })),
  gift: () => { tone(784, 90, { type: 'triangle', gain: 0.08 }); tone(1047, 140, { type: 'triangle', gain: 0.08, at: 0.08 }); },
  houses: () => [659, 784, 988].forEach((f, i) => tone(f, 140, { type: 'triangle', gain: 0.08, at: i * 0.1 })),
  found: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 170, { type: 'triangle', gain: 0.1, at: i * 0.1 })),
};
