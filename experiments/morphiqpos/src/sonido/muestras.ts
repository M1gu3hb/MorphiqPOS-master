import type { Envelope, Recipe } from './sound-lab/react-bits-sound'

// LAS MUESTRAS: los sonidos de biblioteca que vienen como archivo (assets/sonidos/<familia>/). Nada se sintetiza:
// lo que suena es el archivo. El motor de Sound Lab ya sabe tocar muestras (una capa `sample`, PCM de 16 bits),
// así que aquí sólo se baja el archivo y se le entrega como receta. Con eso pasan por lo mismo que todo lo demás:
// el afinado (`Tune`), la sonoridad pareja, la precarga y las reglas del gestor.
//
// Lo único que una muestra puede pedir es afinarse: el tono, un ataque más suave, una cola más corta, un filtro
// que la redondea y una sala corta. Los archivos son WAV mono de 16 bits (cómo se prepararon, en LICENCIA-*.md).

export type Muestra = {
  /** Archivos bajo assets/sonidos/, sin extensión. Con varios, cada vez suena otro (nunca el mismo dos veces). */
  archivos: readonly string[]
  /** La sonoridad (dB) a la que el motor la deja: lo de paso va más quedito que un hito. */
  sonoridad: number
  /** Semitonos arriba o abajo del archivo. */
  tono?: number
  /** Milisegundos de entrada: un ataque más suave. */
  ataque?: number
  /** Segundos que suena entera y segundos que tarda en apagarse después: una cola más corta. */
  corte?: readonly [number, number]
  /** Un filtro que la redondea: deja pasar por debajo de esta frecuencia (Hz). */
  suaviza?: number
  /** Una sala corta: cuánto se mezcla (0–1) y cuánto dura su cola (s). */
  sala?: readonly [number, number]
}

/** La dirección de un archivo de sonido. */
export const direccion = (archivo: string) => `/morphiqpos/assets/sonidos/${archivo}.wav`
const RIFF = 0x52494646
const FMT = 0x666d7420
const DATA = 0x64617461

type Banco = { rate: number; data: string; segundos: number }

/** El PCM de un WAV mono de 16 bits, en base64, como lo pide el motor. */
async function pcm(archivo: string): Promise<Banco> {
  const res = await fetch(direccion(archivo))
  if (!res.ok) throw new Error(`Sonido ${archivo}: ${res.status}`)
  const b = new DataView(await res.arrayBuffer())
  if (b.byteLength < 44 || b.getUint32(0, false) !== RIFF) throw new Error(`Sonido ${archivo}: no es un WAV`)
  let rate = 0
  for (let p = 12; p + 8 <= b.byteLength; ) {
    const id = b.getUint32(p, false)
    const n = b.getUint32(p + 4, true)
    if (id === FMT) {
      // PCM sin comprimir, un canal, 16 bits: lo único que se guarda en assets/sonidos.
      if (b.getUint16(p + 8, true) !== 1 || b.getUint16(p + 10, true) !== 1 || b.getUint16(p + 22, true) !== 16) break
      rate = b.getUint32(p + 12, true)
    } else if (id === DATA && rate) {
      const bytes = new Uint8Array(b.buffer, p + 8, Math.min(n, b.byteLength - p - 8) & ~1)
      let bin = ''
      for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
      return { rate, data: btoa(bin), segundos: bytes.length / 2 / rate }
    }
    p += 8 + n + (n & 1)
  }
  throw new Error(`Sonido ${archivo}: formato que no se toca`)
}

/** La receta de una muestra: el archivo, con lo que pide afinarse. Si un archivo no baja, lanza (y se vuelve a pedir). */
export async function muestra(m: Muestra): Promise<Recipe> {
  const bancos = await Promise.all(m.archivos.map(pcm))
  if (bancos.some((b) => b.rate !== bancos[0].rate)) throw new Error(`Sonido ${m.archivos[0]}: sus tomas no van a la misma frecuencia`)
  const natural = Math.max(...bancos.map((b) => b.segundos)) / 2 ** ((m.tono ?? 0) / 12)
  const ataque = (m.ataque ?? 0) / 1000
  const [entera, apaga] = m.corte ?? [natural * 2, 0.03]
  const env: Envelope | undefined = m.ataque || m.corte ? { attack: Math.max(0.0005, ataque), hold: Math.max(0, entera - ataque), decay: apaga, curve: 3 } : undefined
  return {
    // Con margen: afinada más grave va más lenta y dura más; lo que sobra es silencio y el motor lo recorta.
    duration: (m.corte ? entera + apaga : natural) * 1.7 + 0.02,
    loudness: m.sonoridad,
    lowpass: m.suaviza,
    reverb: m.sala ? { mix: m.sala[0], decay: m.sala[1], predelay: 0.012, damp: 4200 } : undefined,
    samples: { rate: bancos[0].rate, data: bancos.map((b) => b.data) },
    layers: [{ type: 'sample', pitch: m.tono, env }],
  }
}
