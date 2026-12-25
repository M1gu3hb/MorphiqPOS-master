// TOQUES. Lo que suena cien veces al día: cortos, suaves y sin cola. Mismo material que el video (vidrio, gota y aire), en
// chico. La energía va entre 400 y 1500 Hz: ahí la da cualquier bocina y no cansa.
import type { Layer, Recipe } from '../sound-lab/react-bits-sound'

import { burbuja } from './liquido'

const roza = (at: number, freq: number, dura: number, gain: number): Layer => ({ type: 'noise', at, gain, filter: { type: 'bandpass', freq, q: 0.8 }, env: { attack: 0.001, decay: dura, curve: 5 } })
const toca = (at: number, de: number, a: number, dura: number, gain = 0): Layer => ({ type: 'tone', at, gain, freq: { from: de, to: a, time: 0.03, curve: 2 }, partials: [[1, 1, 1], [2.76, 0.1, 0.35]], env: { attack: 0.0015, decay: dura, curve: 5 } })

export const tic: Recipe = { duration: 0.08, seed: 201, loudness: -22, lowpass: 9000, layers: [toca(0, 780, 698, 0.05), roza(0, 3200, 0.012, -14)] }
export const ticGrave: Recipe = { duration: 0.09, seed: 203, loudness: -22, lowpass: 7000, layers: [toca(0, 480, 415, 0.06), roza(0, 2200, 0.014, -15)] }
export const yema: Recipe = { duration: 0.1, seed: 207, loudness: -22, lowpass: 6000, layers: [toca(0, 560, 440, 0.07), roza(0, 1500, 0.02, -12)] }
export const punto: Recipe = { duration: 0.22, seed: 209, loudness: -22.5, lowpass: 9000, layers: [toca(0, 880, 880, 0.17), roza(0, 4200, 0.01, -20)] }
export const pop: Recipe = { duration: 0.18, seed: 211, loudness: -20, lowpass: 9000, layers: [burbuja(0.004, 300, 740, 0.11), roza(0, 2400, 0.012, -13), { type: 'tone', gain: -9, freq: { from: 260, to: 180, time: 0.05 }, env: { attack: 0.002, decay: 0.08 } }] }
export const popAbajo: Recipe = { duration: 0.18, seed: 213, loudness: -20, lowpass: 7000, layers: [burbuja(0.002, 700, 290, 0.12), roza(0, 1700, 0.012, -15)] }
export const gotita: Recipe = { duration: 0.14, seed: 217, loudness: -22, lowpass: 9000, layers: [burbuja(0.002, 620, 1175, 0.09), roza(0, 4500, 0.008, -22)] }
export const gotitaAbajo: Recipe = { duration: 0.14, seed: 219, loudness: -22.5, lowpass: 8000, layers: [burbuja(0.002, 1080, 587, 0.095), roza(0, 3600, 0.008, -24)] }
export const soplo: Recipe = {
  duration: 0.24, seed: 223, loudness: -25.4, lowpass: 9000,
  layers: [{ type: 'noise', color: 'pink', pan: { from: -0.4, to: 0.4, time: 0.2, curve: 1 }, filter: { type: 'bandpass', freq: { from: 900, to: 3200, time: 0.17, curve: 1 }, q: 1 }, env: { attack: 0.07, rise: 1.6, hold: 0.01, decay: 0.13, curve: 4 } }],
}
export const soploAbajo: Recipe = {
  duration: 0.24, seed: 227, loudness: -26.2, lowpass: 9000,
  layers: [{ type: 'noise', color: 'pink', pan: { from: 0.4, to: -0.4, time: 0.2, curve: 1 }, filter: { type: 'bandpass', freq: { from: 3000, to: 750, time: 0.18, curve: 1 }, q: 1 }, env: { attack: 0.05, rise: 1.4, hold: 0.01, decay: 0.15, curve: 4 } }],
}
/** Dos toques que suben y encajan; y los mismos, soltándose. */
export const encaje: Recipe = { duration: 0.26, seed: 229, loudness: -21.1, lowpass: 9000, layers: [toca(0, 600, 587, 0.06, -3), toca(0.07, 900, 880, 0.15), roza(0.07, 2600, 0.016, -14), { type: 'tone', at: 0.07, gain: -10, freq: { from: 240, to: 196, time: 0.04 }, env: { attack: 0.002, decay: 0.09 } }] }
export const suelta: Recipe = { duration: 0.26, seed: 233, loudness: -21, lowpass: 8000, layers: [toca(0, 890, 880, 0.06, -3), toca(0.07, 600, 587, 0.15), roza(0, 2600, 0.014, -16)] }
/** Una raya rápida que termina en un punto. */
export const tilde: Recipe = {
  duration: 0.24, seed: 239, loudness: -21, lowpass: 9500,
  layers: [{ type: 'noise', gain: -4, filter: { type: 'bandpass', freq: { from: 1800, to: 4600, time: 0.07, curve: 1 }, q: 1.2 }, env: { attack: 0.055, rise: 1.4, decay: 0.03 } }, toca(0.068, 1190, 1175, 0.14)],
}
