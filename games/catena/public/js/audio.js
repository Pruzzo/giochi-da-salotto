import { tone } from '/js/kit/audio.js';

export const sounds = {
  letter: () => tone(1200, 45, { type: 'triangle', gain: 0.05 }),
  taken: () => { tone(659, 90, { type: 'triangle', gain: 0.09 }); tone(988, 150, { type: 'triangle', gain: 0.09, at: 0.08 }); },
  hurry: () => tone(880, 70, { gain: 0.04 }),
  reveal: () => [392, 523, 659].forEach((f, i) => tone(f, 170, { type: 'triangle', gain: 0.1, at: i * 0.1 })),
};
