import { tone } from '/js/kit/audio.js';

export const sounds = {
  flip: () => tone(1200, 40, { gain: 0.03 }),
  vote: () => tone(180, 90, { gain: 0.04 }),
  hurry: () => tone(880, 70, { gain: 0.04 }),
  stop: () => { tone(330, 240, { type: 'sawtooth', gain: 0.06 }); tone(220, 380, { type: 'sawtooth', gain: 0.06, at: 0.22 }); },
  // un ululato: sale, resta su, scende
  night: () => [220, 294, 370, 392, 392, 349, 262].forEach((f, i) => tone(f, 420, { type: 'sine', gain: 0.1, at: i * 0.22 })),
  dawn: () => [392, 494, 587].forEach((f, i) => tone(f, 260, { type: 'triangle', gain: 0.08, at: i * 0.16 })),
  out: () => [330, 262, 196].forEach((f, i) => tone(f, 320, { type: 'triangle', gain: 0.09, at: i * 0.22 })),
  reveal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 160, { type: 'triangle', gain: 0.1, at: i * 0.11 })),
};
