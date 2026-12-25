// AIRE. Los latigazos, los roces y las subidas del video de lanzamiento, hechos con ruido y filtros: ningún archivo.
import type { Recipe } from '../sound-lab/react-bits-sound'

/** Un latigazo: el aire que se abre y cae. */
export const latigazo: Recipe = {
  duration: 0.68, seed: 11, loudness: -17.5, lowpass: 14000,
  layers: [
    { type: 'noise', color: 'pink', gain: 5, filter: { type: 'bandpass', freq: { points: [[0, 184], [0.1, 384], [0.18, 344], [0.32, 120], [0.55, 48]] }, q: 1.6 }, env: { attack: 0.106, rise: 0.8, hold: 0.046, decay: 0.4, curve: 6.5 } },
    { type: 'noise', color: 'brown', gain: -12, filter: { type: 'lowpass', freq: { points: [[0, 183], [0.5, 69]] }, q: 1 }, env: { attack: 0.117, rise: 0.5, hold: 0.026, decay: 0.65, curve: 2.8 } },
    { type: 'noise', gain: -30, pan: { from: -0.6, to: 0.6, time: 0.3, curve: 1 }, filter: { type: 'highpass', freq: 900, q: 0 }, env: { attack: 0.125, rise: 2, decay: 0.2, curve: 4 } },
  ],
}
/** El mismo, más seco y con peso. */
export const latigazoGrave: Recipe = {
  duration: 0.68, seed: 23, loudness: -18.1, lowpass: 15000,
  layers: [
    { type: 'noise', color: 'pink', gain: 19.8, filter: { type: 'bandpass', freq: { points: [[0, 160], [0.08, 205], [0.2, 190], [0.45, 90]] }, q: 2.6 }, env: { attack: 0.09, rise: 2, hold: 0.052, decay: 0.225, curve: 5.5 } },
    { type: 'tone', gain: -14, freq: { points: [[0, 60], [0.1, 44], [0.4, 24]] }, env: { attack: 0.13, rise: 3.6, hold: 0.046, decay: 0.49, curve: 3 } },
    { type: 'noise', gain: -20, pan: { from: 0.5, to: -0.5, time: 0.3, curve: 1 }, filter: { type: 'highpass', freq: 350, q: 0 }, env: { attack: 0.1, rise: 2.2, hold: 0.03, decay: 0.33, curve: 3.4 } },
    { type: 'noise', color: 'pink', gain: 5, filter: { type: 'bandpass', freq: 661, q: 0.5 }, env: { attack: 0.094, rise: 2.6, hold: 0.02, decay: 0.256, curve: 4 } },
  ],
}
/** El largo: pasa algo grande. */
export const latigazoLargo: Recipe = {
  duration: 1.36, seed: 37, loudness: -17.4, lowpass: 9000,
  layers: [
    { type: 'noise', color: 'pink', gain: 19, filter: [{ type: 'bandpass', freq: { points: [[0, 63], [0.2, 87], [0.5, 56], [1, 38]] }, q: 1.5 }, { type: 'lowpass', freq: 260, q: 0 }], env: { attack: 0.2, rise: 0.6, hold: 0.078, decay: 0.66, curve: 5 } },
    // Lo grave no sale de una bocina de teléfono: este cuerpo es el que se oye ahí.
    { type: 'noise', color: 'pink', gain: 13, pan: { from: -0.6, to: 0.6, time: 0.6, curve: 1 }, filter: { type: 'bandpass', freq: { points: [[0, 320], [0.2, 640], [0.7, 260]] }, q: 0.7 }, env: { attack: 0.21, rise: 1.7, decay: 0.55, curve: 4.4 } },
  ],
}
/** Un roce de aire que se corta en seco. */
export const roce: Recipe = {
  duration: 0.5, seed: 41, loudness: -24.1, lowpass: 14000,
  layers: [
    { type: 'noise', gain: -9.6, filter: { type: 'highpass', freq: 2180, q: 0 }, env: { attack: 0.307, rise: 1.7, decay: 0.045, curve: 5.2 } },
    { type: 'noise', color: 'pink', gain: 1.6, filter: [{ type: 'highpass', freq: 661, q: 0 }, { type: 'lowpass', freq: { points: [[0, 13000], [0.285, 9000], [0.34, 1800]] }, q: 0 }], env: { attack: 0.3, rise: 15, hold: 0.011, decay: 0.099, curve: 4.5 } },
    { type: 'noise', color: 'brown', gain: -7.2, filter: { type: 'lowpass', freq: 175, q: 0 }, env: { attack: 0.3, rise: 10.4, decay: 0.143, curve: 4.1 } },
  ],
}
/** Aire suave: llega y se va. */
export const brisa: Recipe = {
  duration: 1.5, seed: 53, loudness: -25.9, lowpass: 13000,
  layers: [
    { type: 'noise', gain: -5, pan: { from: -0.4, to: 0.4, time: 1.2, curve: 1 }, filter: [{ type: 'bandpass', freq: { points: [[0, 5968], [0.5, 7143], [1.3, 7731]] }, q: 3.6 }, { type: 'highpass', freq: 3200, q: 0 }], env: { attack: 0.42, rise: 1.5, hold: 0.142, decay: 0.731, curve: 2.6 } },
    { type: 'noise', color: 'pink', gain: -20, filter: { type: 'bandpass', freq: 1875, q: 0.5 }, env: { attack: 0.5, rise: 3, decay: 0.5, curve: 3 } },
  ],
}
/** La marea: crece con brillo y se retira. */
export const marea: Recipe = {
  duration: 2.6, seed: 59, loudness: -23.8, lowpass: 12500, width: 0.9,
  layers: [
    { type: 'noise', gain: -12, filter: { type: 'bandpass', freq: { points: [[0, 4480], [1.4, 5360], [2.4, 5840]] }, q: 3 }, env: { attack: 1.69, rise: 4.8, hold: 0.078, decay: 0.619, curve: 5.2 } },
    { type: 'noise', color: 'pink', gain: -25, filter: { type: 'highpass', freq: 1200, q: 0 }, env: { attack: 1.716, rise: 4, decay: 0.7, curve: 3.6 } },
    { type: 'tone', gain: -16, voices: 2, detune: 5, freq: 1567.98, partials: [[4, 1], [4.73, 0.5], [5.67, 0.45], [1.75, 0.16], [0.5, 0.05]], env: { attack: 1.69, rise: 2.4, hold: 0.077, decay: 0.846, curve: 5.2 } },
  ],
}
/** Una subida: anuncia que algo va a pasar. Se corta sola. */
export const subida: Recipe = {
  duration: 1.02, seed: 61, loudness: -22.1, lowpass: 14000, width: 0.8,
  layers: [
    { type: 'noise', gain: 1.9, filter: { type: 'bandpass', freq: { points: [[0, 2880], [0.4, 4000], [0.78, 4800]] }, q: 0.9 }, env: { attack: 0.884, rise: 2, hold: 0.08, decay: 0.03 } },
    { type: 'tone', gain: -13, voices: 2, detune: 9, freq: { from: 2020, to: 2079, time: 0.75, curve: 1 }, partials: [[1, 1], [1.645, 0.8], [2.02, 1], [2.4, 0.7], [2.83, 0.7]], env: { attack: 0.893, rise: 2.2, hold: 0.07, decay: 0.03, curve: 3 } },
    { type: 'noise', color: 'pink', gain: -9.8, filter: { type: 'bandpass', freq: { points: [[0, 700], [0.7, 900], [0.78, 1500]] }, q: 0.3 }, env: { attack: 0.875, rise: 4, hold: 0.08, decay: 0.03 } },
  ],
}
/** El imán: el aire se junta y cae en un golpe. */
export const iman: Recipe = {
  duration: 1.28, seed: 67, loudness: -18.3, lowpass: 14000,
  layers: [
    { type: 'noise', gain: 0.4, filter: { type: 'bandpass', freq: { points: [[0, 4160], [0.5, 4960], [0.72, 5600]] }, q: 1.1 }, env: { attack: 0.684, rise: 1.7, hold: 0.044, decay: 0.143, curve: 5.1 } },
    { type: 'noise', color: 'pink', at: 0.36, gain: 7.9, filter: { type: 'lowpass', freq: { points: [[0, 119], [0.26, 420], [0.55, 110]] }, q: 0 }, env: { attack: 0.325, rise: 5.1, hold: 0.031, decay: 0.49, curve: 3.6 } },
    { type: 'tone', at: 0.4, gain: -10, freq: { points: [[0, 40], [0.22, 58], [0.6, 40]] }, env: { attack: 0.273, rise: 3.3, hold: 0.039, decay: 0.463, curve: 3 } },
    { type: 'noise', color: 'pink', at: 0.44, gain: -12, filter: { type: 'bandpass', freq: 520, q: 0.6 }, env: { attack: 0.24, rise: 2.4, decay: 0.16, curve: 4 } },
  ],
}
