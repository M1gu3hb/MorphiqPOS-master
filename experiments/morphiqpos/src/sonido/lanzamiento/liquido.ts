// LÍQUIDO. Las gotas, la caída y el estirón del video. Una gota es un tono corto que sube: la burbuja que se cierra.
import type { Layer, Recipe } from '../sound-lab/react-bits-sound'

/** Una burbuja: de `de` a `a` Hz. */
export const burbuja = (at: number, de: number, a: number, dura: number, gain = 0, curve = 4.4): Layer => ({
  type: 'tone', at, gain, freq: { from: de, to: a, time: Number((dura * 0.75).toFixed(3)), curve: 0.7 }, partials: [[1, 1, 1], [2, 0.08, 0.5]], env: { attack: 0.006, decay: dura, curve },
})
const salpica = (at: number, gain: number): Layer => ({ type: 'noise', at, gain, filter: { type: 'highpass', freq: 3000, q: 0 }, env: { attack: 0.002, decay: 0.035 } })

/** Dos gotas: cae una y salpica otra. */
export const gota: Recipe = {
  duration: 0.6, seed: 83, loudness: -20, lowpass: 12000,
  layers: [
    { type: 'tone', at: 0.01, gain: -8.2, freq: 620, env: { attack: 0.019, decay: 0.05 } },
    { type: 'tone', at: 0.045, gain: 5.8, freq: { from: 1040, to: 1230, time: 0.05, curve: 1 }, env: { attack: 0.012, decay: 0.091, curve: 2.1 } },
    burbuja(0.055, 292, 760, 0.17, -5, 2.9), salpica(0.055, -26),
    { type: 'tone', at: 0.27, gain: -18, freq: { from: 1740, to: 1900, time: 0.04 }, env: { attack: 0.002, decay: 0.085, curve: 3.1 } },
    burbuja(0.268, 380, 900, 0.19, -14, 3.1), salpica(0.27, -28),
  ],
}
/** Algo espeso que cae y burbujea. */
export const caida: Recipe = {
  duration: 0.8, seed: 89, loudness: -18.6, lowpass: 9000,
  layers: [
    { type: 'noise', color: 'pink', gain: 15, tremolo: { rate: 19, depth: 0.55 }, filter: { type: 'bandpass', freq: { points: [[0, 292], [0.18, 230], [0.4, 118], [0.65, 77]] }, q: 0.6 }, env: { attack: 0.14, rise: 0.7, hold: 0.03, decay: 0.383, curve: 5 } },
    { type: 'noise', color: 'brown', gain: 8, filter: { type: 'lowpass', freq: 149, q: 0 }, env: { attack: 0.133, rise: 0.5, hold: 0.08, decay: 0.406, curve: 4.4 } },
    burbuja(0.1, 640, 430, 0.2, -5, 2.9), burbuja(0.19, 560, 400, 0.22, -3, 2.4), burbuja(0.29, 470, 540, 0.14, -15), burbuja(0.38, 420, 610, 0.1, -18), burbuja(0.5, 330, 420, 0.12, -24),
  ],
}
/** Un estirón: la gota se alarga, se suelta y vuelve. */
export const estiron: Recipe = {
  duration: 1.05, seed: 97, loudness: -19, lowpass: 9000,
  layers: [
    burbuja(0.02, 330, 420, 0.12, -16, 3.4), burbuja(0.145, 400, 520, 0.15, -3, 3.4), burbuja(0.32, 480, 535, 0.17), burbuja(0.435, 520, 565, 0.13, -5),
    burbuja(0.56, 440, 560, 0.09, -23), burbuja(0.665, 560, 585, 0.15, -6.8), burbuja(0.785, 570, 595, 0.15, -14, 3.4), burbuja(0.92, 480, 540, 0.08, -25),
    { type: 'tone', at: 0.665, gain: -13, freq: 1401, env: { attack: 0.004, decay: 0.078, curve: 3.8 } },
    { type: 'noise', color: 'pink', gain: -10, tremolo: { rate: 6, depth: 0.5 }, filter: { type: 'bandpass', freq: 875, q: 0.4 }, env: { attack: 0.02, hold: 0.632, decay: 0.28, curve: 3 } },
    { type: 'noise', color: 'brown', gain: -10, filter: { type: 'lowpass', freq: 49, q: 0 }, env: { attack: 0.05, hold: 0.7, decay: 0.25, curve: 3 } },
  ],
}
