// DATOS. Lo digital del video: la falla, el barrido y los tics.
import type { Layer, Recipe } from '../sound-lab/react-bits-sound'

/** Un pedazo de señal rota: [cuándo, tono, cuánto dura, qué tan fuerte, qué tan angosto]. */
const pedazo = (at: number, freq: number, dura: number, gain: number, q = 1.4): Layer => ({
  type: 'noise', at, gain, filter: [{ type: 'bandpass', freq, q }, { type: 'bandpass', freq, q: 0.84 }], env: { attack: 0.002, hold: dura * 0.5, decay: dura * 0.6, curve: 4 },
})
/** La falla: la señal se rompe y vuelve. */
export const falla: Recipe = {
  duration: 0.62, seed: 101, loudness: -23.9, lowpass: 14000,
  layers: [
    pedazo(0.04, 1470, 0.018, 7.4, 1.7), pedazo(0.095, 1700, 0.016, 4, 1.7), pedazo(0.172, 5300, 0.016, -2), pedazo(0.232, 5000, 0.018, 3, 1), pedazo(0.415, 5600, 0.014, -2), pedazo(0.42, 2100, 0.012, 0), pedazo(0.495, 4000, 0.016, 0, 0.6), pedazo(0.545, 3600, 0.014, -3),
    { type: 'noise', gain: -9, tremolo: { rate: 31, depth: 0.5 }, filter: { type: 'bandpass', freq: { points: [[0, 10464], [0.2, 8284], [0.35, 10246], [0.5, 7630]] }, q: 1.3 }, env: { attack: 0.004, hold: 0.46, decay: 0.123, curve: 2.6 } },
  ],
}
/** El barrido: una luz que recorre. */
export const barrido: Recipe = {
  duration: 1, seed: 103, loudness: -27, lowpass: 14000, width: 0.7,
  layers: [
    { type: 'tone', gain: -8, voices: 2, detune: 14, freq: { points: [[0, 10080], [0.45, 9100], [0.95, 9270]] }, env: { attack: 0.015, hold: 0.163, decay: 0.523, sustain: 0.4, release: 0.03, curve: 3.7 } },
    { type: 'tone', gain: -10.6, voices: 2, detune: 11, freq: { points: [[0, 7005], [0.45, 7360], [0.95, 8900]] }, env: { attack: 0.12, hold: 0.35, decay: 0.48, sustain: 0.35, release: 0.03, curve: 2.4 } },
    { type: 'noise', gain: -13.2, filter: { type: 'bandpass', freq: { points: [[0, 11250], [0.95, 9500]] }, q: 1.1 }, env: { attack: 0.03, hold: 0.319, decay: 0.6, sustain: 0.4, release: 0.03, curve: 2.9 } },
  ],
}
/** Un tic de máquina. */
export const ticDeDatos = (at: number, freq = 9860, gain = 0): Layer => ({
  type: 'tone', at, gain, freq, partials: [[1, 1, 1], [0.58, 0.22, 0.7], [0.087, 0.09, 0.8]], env: { attack: 0.006, rise: 1, hold: 0.012, decay: 0.05, curve: 4.4 },
})
/** Datos pasando. */
export const datos: Recipe = {
  duration: 1.6, seed: 107, loudness: -26.7, lowpass: 13000,
  layers: [
    ...Array.from({ length: 19 }, (_, i) => ticDeDatos(i * 0.084, i % 4 === 3 ? 9540 : 9860, i % 3 === 0 ? 0 : -2)),
    { type: 'noise', gain: -30, filter: { type: 'highpass', freq: 5000, q: 0 }, env: { attack: 0.01, hold: 1.5, decay: 0.06 } },
  ],
}
