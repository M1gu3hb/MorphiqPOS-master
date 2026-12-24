import { puertaDeCaso, type Caso } from './casos'
import type { Foto, Puerta } from './tipos'

// EL TELÉFONO DE «PORTAL QR». Es el portal de verdad con una mesa de muestra en memoria: se puede tocar y pedir, y no llega
// a ninguna mesa. Encima va lo que el negocio está eligiendo, todavía sin esperar a nada.

export type Viste = Pick<Foto, 'guardado' | 'colores' | 'puede' | 'negocio'> & { trayendo?: boolean }
/** En qué momento de la visita está la mesa de muestra. */
export type Momento = 'pidiendo' | 'comiendo' | 'pagada'
const CASO: Record<Momento, Caso> = { pidiendo: 'normal', comiendo: 'listo', pagada: 'pagada' }

export type PuertaDeMuestra = Puerta & { viste: (v: Viste, m?: Momento) => void }

export function puertaDeMuestra(inicial: Viste): PuertaDeMuestra {
  const mesas = new Map<Momento, Puerta>()
  const oyen = new Set<() => void>()
  const avisa = () => oyen.forEach((f) => f())
  let v = inicial
  let momento: Momento = 'pidiendo'
  let hecha: { de: Foto; v: Viste; foto: Foto } | null = null
  const mesa = () => {
    let p = mesas.get(momento)
    if (!p) {
      p = puertaDeCaso(CASO[momento])
      p.alCambiar(avisa)
      mesas.set(momento, p)
    }
    return p
  }
  return {
    foto() {
      const de = mesa().foto()
      if (hecha?.de !== de || hecha.v !== v) {
        const { trayendo = de.trayendo, ...puesto } = v
        hecha = { de, v, foto: { ...de, ...puesto, trayendo, parada: puesto.puede.encendido ? de.parada : 'apagado' } }
      }
      return hecha.foto
    },
    alCambiar(f) {
      oyen.add(f)
      return () => void oyen.delete(f)
    },
    hacer: (g) => mesa().hacer(g),
    viste(nuevo, m = momento) {
      v = nuevo
      momento = m
      avisa()
    },
  }
}
