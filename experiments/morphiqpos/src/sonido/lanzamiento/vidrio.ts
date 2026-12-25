// VIDRIO. Las notas de la familia: campanas de vidrio en re mayor (re, mi, fa sostenido, la, si), con aire y brillo encima.
import type { Layer, Recipe } from '../sound-lab/react-bits-sound'

export const RE4 = 293.66, LA4 = 440, RE5 = 587.33, MI5 = 659.26, FA5 = 739.99, LA5 = 880, SI5 = 987.77, RE6 = 1174.66, FA6 = 1479.98, LA6 = 1760

/** Una campana de vidrio. */
export const vidro = (at: number, freq: number, decay: number, gain = 0): Layer => ({
  type: 'tone', at, gain, freq, partials: [[1, 1, 1], [2, 0.12, 0.6], [2.76, 0.14, 0.4], [5.4, 0.045, 0.18]], env: { attack: 0.0025, decay, curve: 5 },
})
/** El brillo: puntos agudos que suben, repartidos a los lados. */
export const brillo = (at: number, gain: number, cuantos = 7, cada = 0.042): Layer[] =>
  Array.from({ length: cuantos }, (_, i) => ({
    type: 'tone', at: Number((at + i * cada).toFixed(3)), gain: gain - Math.abs(i - 2) * 1.2, pan: i % 2 ? 0.55 : -0.55, freq: [RE6, FA6, LA6, RE6 * 2, FA6 * 2, LA6 * 2, RE6 * 4][i % 7]!, env: { attack: 0.004, decay: 0.26, curve: 4.5 },
  }))
const sala = (mix: number, decay: number) => ({ mix, decay, predelay: 0.012, damp: 6000, lowcut: 220 })

/** Una campana sola. */
export const vidrio: Recipe = { duration: 0.8, seed: 301, loudness: -20.8, lowpass: 10000, reverb: sala(0.12, 0.6), layers: [vidro(0, LA5, 0.55)] }
export const dosVidrios: Recipe = { duration: 0.85, seed: 303, loudness: -20.9, lowpass: 10000, reverb: sala(0.12, 0.6), layers: [vidro(0, LA5, 0.3, -2), vidro(0.095, RE6, 0.5)] }
export const dosVidriosAbajo: Recipe = { duration: 0.85, seed: 307, loudness: -20.8, lowpass: 9000, reverb: sala(0.12, 0.6), layers: [vidro(0, LA5, 0.3, -2), vidro(0.11, RE5, 0.5)] }
/** El destello: sube y se deshace. */
export const destello: Recipe = {
  duration: 1.1, seed: 311, loudness: -23.6, lowpass: 12000, reverb: sala(0.24, 1),
  layers: [...brillo(0, -2), { type: 'noise', gain: -20, filter: { type: 'bandpass', freq: { from: 3500, to: 8000, time: 0.4, curve: 1 }, q: 1.2 }, env: { attack: 0.2, rise: 1.6, decay: 0.35, curve: 4 } }],
}
/** El mismo, al revés: baja y se apaga en una nota honda. */
export const anochece: Recipe = {
  duration: 1.2, seed: 313, loudness: -21.1, lowpass: 7000, reverb: sala(0.2, 0.9),
  layers: [vidro(0, FA6, 0.2, -9), vidro(0.06, RE6, 0.24, -7), vidro(0.12, LA5, 0.3, -5), vidro(0.19, FA5, 0.36, -3), vidro(0.27, RE5, 0.6), vidro(0.27, RE4, 0.7, -4), { type: 'noise', color: 'pink', gain: -16, filter: { type: 'bandpass', freq: { from: 2400, to: 400, time: 0.35, curve: 1 }, q: 0.9 }, env: { attack: 0.12, decay: 0.3 } }],
}
/** Un timbre: dos campanas, dos veces. */
export const timbre: Recipe = {
  duration: 1.3, seed: 317, loudness: -17, lowpass: 10000, reverb: sala(0.12, 0.7),
  layers: [vidro(0, LA5, 0.24, -1), vidro(0.11, RE6, 0.34), vidro(0.42, LA5, 0.24, -1), vidro(0.53, RE6, 0.6), { type: 'tone', gain: -12, freq: RE4, env: { attack: 0.003, decay: 0.12 } }, { type: 'tone', at: 0.42, gain: -12, freq: RE4, env: { attack: 0.003, decay: 0.12 } }],
}
/** La alerta: un latido y dos campanas iguales. Se oye en una cocina. */
export const alerta: Recipe = {
  duration: 1.1, seed: 319, loudness: -17, lowpass: 11000, reverb: sala(0.1, 0.6),
  layers: [
    { type: 'tone', gain: -5, freq: { from: 260, to: 147, time: 0.07 }, partials: [[1, 1, 1], [2, 0.5, 0.6], [3, 0.2, 0.4]], env: { attack: 0.003, decay: 0.2 } },
    { type: 'noise', gain: -14, filter: { type: 'bandpass', freq: 2600, q: 0.8 }, env: { attack: 0.001, decay: 0.03 } },
    vidro(0.02, RE6, 0.2), vidro(0.17, RE6, 0.2), vidro(0.32, FA6, 0.6), vidro(0.32, LA5, 0.5, -6),
  ],
}
/** Un aviso tranquilo: una campana que pregunta. */
export const aviso: Recipe = { duration: 0.8, seed: 323, loudness: -20, lowpass: 9000, reverb: sala(0.12, 0.6), layers: [vidro(0, MI5, 0.22, -1), vidro(0.12, SI5, 0.5)] }
/** El pase: tres campanas y su brillo. */
export const pase: Recipe = {
  duration: 1.3, seed: 329, loudness: -18.4, lowpass: 12000, reverb: sala(0.16, 0.8),
  layers: [vidro(0, FA5, 0.24, -2), vidro(0.1, LA5, 0.28, -1), vidro(0.2, FA6, 0.7), vidro(0.2, RE5, 0.5, -7), ...brillo(0.26, -21, 5)],
}
/** El logro: un arpegio que sube sobre aire. */
export const logro: Recipe = {
  duration: 1.4, seed: 331, loudness: -17.5, lowpass: 12000, reverb: sala(0.18, 0.9),
  layers: [
    { type: 'noise', color: 'pink', gain: -9, pan: { from: -0.5, to: 0.5, time: 0.3, curve: 1 }, filter: { type: 'bandpass', freq: { from: 500, to: 3200, time: 0.24, curve: 1 }, q: 0.9 }, env: { attack: 0.19, rise: 1.8, decay: 0.16, curve: 4 } },
    vidro(0.02, RE5, 0.3, -2), vidro(0.09, FA5, 0.3, -2), vidro(0.16, LA5, 0.34, -1), vidro(0.23, RE6, 0.8), vidro(0.23, RE5, 0.7, -6), { type: 'tone', at: 0.23, gain: -8, freq: { from: 210, to: 146.83, time: 0.06 }, partials: [[1, 1, 1], [2, 0.5, 0.6]], env: { attack: 0.004, decay: 0.3 } },
  ],
}
