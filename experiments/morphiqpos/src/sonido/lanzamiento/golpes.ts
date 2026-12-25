// GOLPES. Los graves del video. En una bocina de teléfono lo de abajo de 300 Hz no suena: cada uno lleva encima un cuerpo que
// sí se oye ahí. Por eso traen más arriba que los del video.
import type { Layer, Recipe } from '../sound-lab/react-bits-sound'

/** El cuerpo: un tono que cae y un soplo corto, los dos arriba de 300 Hz. */
const cuerpo = (gain: number, dura: number, sube = 0.003): Layer[] => [
  { type: 'tone', gain, freq: { from: 620, to: 330, time: 0.06, curve: 3 }, partials: [[1, 1, 1], [1.5, 0.4, 0.7], [2, 0.3, 0.5]], env: { attack: sube, decay: dura, curve: 5 } },
  { type: 'noise', color: 'pink', gain: gain + 2, filter: { type: 'bandpass', freq: { from: 900, to: 420, time: 0.1, curve: 2 }, q: 0.8 }, env: { attack: sube, decay: dura * 0.5, curve: 5 } },
]

/** Un golpe hondo que se apaga. */
export const golpeGrave: Recipe = {
  duration: 1.7, seed: 71, loudness: -14.6, lowpass: 9000,
  layers: [
    { type: 'tone', punch: true, freq: { from: 92, to: 48, time: 0.09, curve: 3 }, env: { attack: 0.004, hold: 0.03, decay: 1.55, curve: 4.6 } },
    { type: 'tone', gain: -11, freq: { from: 260, to: 147, time: 0.08, curve: 3 }, partials: [[1, 1, 1], [2, 0.55, 0.6], [3, 0.2, 0.4]], env: { attack: 0.004, decay: 0.5, curve: 5 } },
    ...cuerpo(-6, 0.3),
  ],
}
/** El último: se queda sonando. */
export const golpeFinal: Recipe = {
  duration: 2.1, seed: 73, loudness: -13.9, lowpass: 9000, drive: 0.12,
  layers: [
    { type: 'tone', punch: true, freq: { points: [[0, 58], [0.3, 50], [0.8, 42], [1.5, 37]] }, env: { attack: 0.02, hold: 0.62, decay: 1.25, curve: 3.8 } },
    { type: 'tone', gain: -12, voices: 2, detune: 6, freq: 146.83, partials: [[1, 1, 1], [2, 0.8, 0.8], [3, 0.4, 0.6]], env: { attack: 0.012, hold: 0.1, decay: 1.2, curve: 4.4 } },
    ...cuerpo(-8, 0.42, 0.008),
  ],
}
/** Un latido corto. */
export const pulso: Recipe = {
  duration: 0.72, seed: 79, loudness: -16.9, lowpass: 6000,
  layers: [
    { type: 'tone', punch: true, freq: { from: 72, to: 49, time: 0.1, curve: 2 }, env: { attack: 0.022, rise: 0.8, hold: 0.02, decay: 0.62, curve: 4.6 } },
    { type: 'tone', gain: -11, freq: { from: 220, to: 147, time: 0.07 }, partials: [[1, 1, 1], [2, 0.5, 0.6], [3, 0.18, 0.4]], env: { attack: 0.012, decay: 0.24, curve: 5 } },
    ...cuerpo(-3, 0.17, 0.012),
  ],
}
