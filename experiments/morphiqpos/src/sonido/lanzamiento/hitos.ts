// HITOS Y ACCIONES. Los efectos del video juntos, como se oían al lado de cada cosa que pasaba en la pantalla: aire que llega,
// un golpe que asienta y vidrio que contesta.
import type { Layer, Recipe } from '../sound-lab/react-bits-sound'

import { ticDeDatos } from './datos'
import { burbuja } from './liquido'
import { brillo, FA5, FA6, LA4, LA5, MI5, RE4, RE5, RE6, SI5, vidro } from './vidrio'

const sala = (mix: number, decay: number) => ({ mix, decay, predelay: 0.012, damp: 5500, lowcut: 240 })
type Curva = [number, number][]
/** Aire que recorre `freq`. */
const aire = (at: number, freq: Curva, sube: number, baja: number, gain: number, pan = 0.5): Layer => ({
  type: 'noise', color: 'pink', at, gain, pan: { from: -pan, to: pan, time: sube + baja, curve: 1 }, filter: { type: 'bandpass', freq: { points: freq }, q: 0.9 }, env: { attack: sube, rise: 2, decay: baja, curve: 4.4 },
})
/** El golpe: abajo lo que se siente y, arriba, lo que sí da una bocina chica. */
const golpe = (at: number, gain: number, dura = 0.9): Layer[] => [
  { type: 'tone', at, gain, punch: true, freq: { from: 96, to: 55, time: 0.08, curve: 3 }, env: { attack: 0.004, hold: 0.02, decay: dura, curve: 4.8 } },
  { type: 'tone', at, gain: gain - 5, freq: { from: 330, to: 146.83, time: 0.07, curve: 3 }, partials: [[1, 1, 1], [2, 0.7, 0.6], [3, 0.3, 0.4]], env: { attack: 0.003, decay: dura * 0.45, curve: 5 } },
  { type: 'noise', at, gain: gain - 18, filter: { type: 'lowpass', freq: 3400, q: 0 }, env: { attack: 0.001, decay: 0.04 } },
]
const acorde = (at: number, notas: number[], decay: number, gain: number): Layer[] => notas.map((n, i) => vidro(at, n, decay, gain - i * 1.5))

/** Entrar al turno: una subida corta, el golpe y el acorde que se abre. */
export const despegue: Recipe = {
  duration: 2, seed: 401, loudness: -15.5, lowpass: 12000, reverb: sala(0.18, 1.1),
  layers: [aire(0, [[0, 700], [0.34, 4200]], 0.34, 0.1, 0), ...golpe(0.35, 0, 0.9), ...acorde(0.36, [RE5, LA4, FA5, LA5], 1.1, -4), ...brillo(0.42, -20, 7, 0.06)],
}
/** Cobrado: contesta en seco y se abre hacia arriba. */
export const cobrado: Recipe = {
  duration: 1.7, seed: 403, loudness: -16.5, lowpass: 12000, reverb: sala(0.18, 1),
  layers: [...golpe(0, -5, 0.5), vidro(0, RE5, 0.34, -3), vidro(0.065, FA5, 0.34, -3), vidro(0.13, LA5, 0.4, -2), vidro(0.195, RE6, 1), vidro(0.195, RE5, 0.9, -6), ...brillo(0.26, -18, 7, 0.05)],
}
/** Turno cerrado: el aire se va, cae el golpe y queda el acorde. */
export const cierre: Recipe = {
  duration: 2.6, seed: 409, loudness: -15.3, lowpass: 9000, reverb: sala(0.2, 1.4),
  layers: [aire(0, [[0, 2600], [0.24, 900], [0.6, 240]], 0.16, 0.45, -2), ...golpe(0.2, 0, 1.5), ...acorde(0.22, [LA4, RE4, FA5], 1.6, -3), vidro(0.5, RE5, 1.5, -6)],
}
/** Caja abierta: el aire se junta y suelta dos campanas. */
export const apertura: Recipe = {
  duration: 1.7, seed: 419, loudness: -17, lowpass: 12000, reverb: sala(0.16, 1),
  layers: [{ type: 'noise', gain: -10, filter: { type: 'bandpass', freq: { from: 3600, to: 5600, time: 0.24, curve: 1 }, q: 1 }, env: { attack: 0.23, rise: 2.2, decay: 0.04 } }, ...golpe(0.24, -2, 0.8), vidro(0.25, LA5, 0.5, -3), vidro(0.36, RE6, 0.9, -1), vidro(0.36, RE5, 0.8, -7)],
}
/** Mandar: sale volando y deja un punto. */
export const despacho: Recipe = {
  duration: 0.7, seed: 421, loudness: -20.1, lowpass: 11000, reverb: sala(0.1, 0.5),
  layers: [aire(0, [[0, 500], [0.16, 2400], [0.3, 4600]], 0.13, 0.17, 2, 0.8), burbuja(0.12, 420, 1175, 0.12, -6), vidro(0.19, LA5, 0.26, -9)],
}
/** Llegó: un latido y una campana baja. */
export const llegada: Recipe = {
  duration: 0.75, seed: 431, loudness: -20.5, lowpass: 9000, reverb: sala(0.1, 0.5),
  layers: [{ type: 'tone', gain: -4, freq: { from: 280, to: 196, time: 0.06 }, partials: [[1, 1, 1], [2, 0.4, 0.6]], env: { attack: 0.004, decay: 0.12 } }, vidro(0.07, FA5, 0.4)],
}
/** El papel: tics que corren y el corte. */
export const papel: Recipe = {
  duration: 0.55, seed: 433, loudness: -20.8, lowpass: 9500,
  layers: [...Array.from({ length: 6 }, (_, i): Layer => ({ type: 'noise', at: Number((i * 0.048).toFixed(3)), gain: i % 2 ? -3 : -1, filter: { type: 'bandpass', freq: i % 2 ? 2300 : 2800, q: 2.4 }, env: { attack: 0.002, decay: 0.026 } })), aire(0.27, [[0, 1500], [0.07, 5200]], 0.055, 0.05, 3, 0.3), burbuja(0.33, 560, 940, 0.09, -9)],
}
/** Una rebaja: la gota y un escalón hacia abajo. */
export const rebaja: Recipe = { duration: 0.65, seed: 439, loudness: -20, lowpass: 9000, reverb: sala(0.1, 0.5), layers: [burbuja(0, 1180, 740, 0.1, -3), vidro(0.08, FA5, 0.2, -3), vidro(0.17, RE5, 0.36)] }
/** Dos que se vuelven una; y una que se vuelve dos. */
export const junta: Recipe = { duration: 0.6, seed: 443, loudness: -19.5, lowpass: 9000, reverb: sala(0.1, 0.5), layers: [{ ...burbuja(0, 330, 560, 0.16, -3), pan: -0.7 }, { ...burbuja(0.02, 990, 600, 0.16, -4), pan: 0.7 }, vidro(0.15, RE5, 0.34), { type: 'tone', at: 0.15, gain: -9, freq: { from: 240, to: 196, time: 0.04 }, env: { attack: 0.003, decay: 0.12 } }] }
export const separa: Recipe = { duration: 0.5, seed: 449, loudness: -18.6, lowpass: 9000, layers: [burbuja(0, 480, 590, 0.12, -2), { ...burbuja(0.11, 600, 380, 0.13, -2), pan: -0.7 }, { ...burbuja(0.13, 620, 1080, 0.13, -3), pan: 0.7 }] }
/** Algo que se arrastra a su nuevo lugar. */
export const arrastre: Recipe = {
  duration: 0.6, seed: 457, loudness: -18.2, lowpass: 9000,
  layers: [aire(0, [[0, 420], [0.2, 1500], [0.42, 700]], 0.2, 0.2, 2, 0.9), { type: 'tone', at: 0.3, gain: -4, freq: { from: 300, to: 196, time: 0.05 }, partials: [[1, 1, 1], [2, 0.4, 0.6], [2.76, 0.12, 0.4]], env: { attack: 0.003, decay: 0.14 } }],
}
/** El tiempo se regresa. */
export const rebobina: Recipe = { duration: 0.5, seed: 461, loudness: -19.4, lowpass: 9000, layers: [aire(0, [[0, 3600], [0.2, 900]], 0.16, 0.08, 2, -0.5), burbuja(0.09, 1000, 620, 0.09, -5), burbuja(0.19, 760, 440, 0.13, -1)] }
/** Se asienta en la mesa. */
export const asienta: Recipe = { duration: 0.6, seed: 463, loudness: -20, lowpass: 8000, reverb: sala(0.08, 0.4), layers: [{ type: 'tone', freq: { from: 320, to: 220, time: 0.05 }, partials: [[1, 1, 1], [2, 0.35, 0.6], [3, 0.12, 0.4]], env: { attack: 0.003, decay: 0.16 } }, vidro(0.05, LA5, 0.34, -5), { type: 'noise', gain: -18, filter: { type: 'bandpass', freq: 1800, q: 0.7 }, env: { attack: 0.001, decay: 0.02 } }] }
/** Bienvenida: una gota y una quinta que se abre. */
export const bienvenida: Recipe = { duration: 0.95, seed: 467, loudness: -19.5, lowpass: 10000, reverb: sala(0.14, 0.7), layers: [burbuja(0, 380, 700, 0.1, -4), vidro(0.075, RE5, 0.4, -1), vidro(0.17, LA5, 0.55)] }
/** Se deshace y se va. */
export const desvanece: Recipe = { duration: 1, seed: 479, loudness: -21.4, lowpass: 7000, reverb: sala(0.16, 0.8), layers: [vidro(0, LA5, 0.24, -3), vidro(0.12, FA5, 0.28, -2), vidro(0.25, RE5, 0.5), aire(0.05, [[0, 2200], [0.5, 350]], 0.14, 0.42, -5)] }
/** Limpio: una pasada y su destello. */
export const limpio: Recipe = { duration: 0.65, seed: 487, loudness: -22.6, lowpass: 11000, reverb: sala(0.12, 0.5), layers: [aire(0, [[0, 900], [0.16, 3800]], 0.12, 0.09, 1, 0.8), vidro(0.17, RE6, 0.28, -5), vidro(0.22, FA6, 0.32, -7)] }
/** Contar: cuatro pasos y el total. */
export const conteo: Recipe = { duration: 0.75, seed: 491, loudness: -20.6, lowpass: 10000, reverb: sala(0.08, 0.4), layers: [vidro(0, LA5, 0.07, -4), vidro(0.05, SI5, 0.07, -4), vidro(0.1, LA5, 0.07, -4), vidro(0.15, SI5, 0.07, -4), vidro(0.22, RE6, 0.36), ...[0, 0.05, 0.1, 0.15].map((t) => ticDeDatos(t, 7000, -30))] }
/** Algo salió mal: dos golpes sordos y la señal que se quiebra. */
const sordo = (at: number, gain: number): Layer => ({ type: 'tone', at, gain, freq: { from: 262, to: 208, time: 0.05 }, partials: [[1, 1, 1], [1.414, 0.45, 0.8], [2, 0.5, 0.6], [3, 0.2, 0.4]], env: { attack: 0.003, hold: 0.02, decay: 0.16, curve: 4.4 } })
const quiebra = (at: number, freq: number, gain: number): Layer => ({ type: 'noise', at, gain, filter: { type: 'bandpass', freq, q: 1.6 }, env: { attack: 0.001, hold: 0.012, decay: 0.012 } })
export const choque: Recipe = { duration: 0.6, seed: 499, loudness: -17.3, lowpass: 8000, drive: 0.1, layers: [sordo(0, 0), sordo(0.16, 0), quiebra(0.004, 1700, -8), quiebra(0.05, 2900, -14), quiebra(0.164, 1300, -8), quiebra(0.21, 2300, -14)] }
export const negado: Recipe = { duration: 0.4, seed: 503, loudness: -17.7, lowpass: 7000, layers: [sordo(0, -1), sordo(0.1, 0), quiebra(0.002, 1400, -12), quiebra(0.102, 1100, -12)] }
/** La subida corta de mi a si: un paso más. */
export const avance: Recipe = { duration: 0.5, seed: 509, loudness: -19.9, lowpass: 9000, layers: [burbuja(0, 420, 660, 0.09, -5), vidro(0.05, MI5, 0.12, -3), vidro(0.11, LA5, 0.28)] }
