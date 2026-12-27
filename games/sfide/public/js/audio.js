import { tone } from '/js/kit/audio.js';

export const sounds = {
  intro: () => [523, 659, 784].forEach((f, i) => tone(f, 120, { type: 'triangle', gain: 0.09, at: i * 0.1 })),
  done: () => tone(1200, 40, { gain: 0.03 }),
  hurry: () => tone(880, 70, { gain: 0.04 }),
  stop: () => tone(260, 260, { type: 'sawtooth', gain: 0.05 }),
  card: () => { tone(620, 60, { type: 'triangle', gain: 0.08 }); tone(930, 90, { type: 'triangle', gain: 0.08, at: 0.07 }); },
  reveal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 160, { type: 'triangle', gain: 0.1, at: i * 0.11 })),
};
