import { tone } from '/js/kit/audio.js';

export const sounds = {
  beat: () => tone(660, 120, { type: 'square', gain: 0.04 }),
  // la sirena: due note che si alternano
  siren: () => [0, 1, 2, 3].forEach((k) => tone(k % 2 ? 660 : 880, 230, { type: 'sawtooth', gain: 0.04, at: k * 0.24 })),
  bump: () => tone(90, 160, { type: 'sawtooth', gain: 0.07 }),
  escape: () => [392, 523, 659, 784].forEach((f, i) => tone(f, 160, { type: 'square', gain: 0.05, at: i * 0.09 })),
  reveal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 160, { type: 'triangle', gain: 0.1, at: i * 0.11 })),
};
