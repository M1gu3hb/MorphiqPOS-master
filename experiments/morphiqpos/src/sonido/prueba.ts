import { receta, type Receta } from './biblioteca'
import { renderSound, type Tune } from './sound-lab/react-bits-sound'

// OÍR PARA ELEGIR. Aquí los sonidos van de uno en uno: el que se pide calla al que estaba sonando. Lo usa sólo el gestor.

type Suena = { fuente: AudioBufferSourceNode; nivel: GainNode }
let contexto: AudioContext | null = null
let suena: Suena | null = null
let turno = 0
const listos = new Map<string, Promise<AudioBuffer>>()
const CUANTOS = 80
/** Lo que tarda en callarse (s): de golpe truena. */
const SE_CALLA = 0.03

const audio = () => (contexto ??= new AudioContext({ latencyHint: 'interactive' }))

/** Deja listo un sonido: al bajar el dedo, antes de que se suelte. */
export function preparar(r: Receta, { volume: _, variation: __, ...forma }: Tune = {}): Promise<AudioBuffer> {
  const clave = r + JSON.stringify(forma)
  const ya = listos.get(clave)
  if (ya) return ya
  const va = receta(r).then((de) => renderSound(de, forma, { sampleRate: audio().sampleRate }))
  listos.set(clave, va)
  // Sin red no llegó: a la siguiente se vuelve a pedir.
  va.catch(() => listos.delete(clave))
  if (listos.size > CUANTOS) listos.delete(listos.keys().next().value!)
  return va
}
export function callar() {
  turno++
  if (!suena) return
  const { fuente, nivel } = suena
  suena = null
  const { currentTime } = audio()
  nivel.gain.setTargetAtTime(0, currentTime, SE_CALLA / 3)
  fuente.stop(currentTime + SE_CALLA * 2)
}
/** Suena sólo éste. Nulo: mientras se preparaba se pidió otro. */
export async function tocarSolo(r: Receta, afinado: Tune, ganancia: number): Promise<AudioBuffer | null> {
  callar()
  const mio = turno
  const a = audio()
  if (a.state === 'suspended') void a.resume()
  const b = await preparar(r, afinado)
  if (mio !== turno) return null
  const fuente = a.createBufferSource()
  const nivel = a.createGain()
  fuente.buffer = b
  nivel.gain.value = ganancia * 10 ** ((afinado.volume ?? 0) / 20)
  fuente.connect(nivel).connect(a.destination)
  fuente.start()
  suena = { fuente, nivel }
  return b
}
