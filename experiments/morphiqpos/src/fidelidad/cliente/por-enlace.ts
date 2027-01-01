import type { TarjetaPorEnlace } from '@morphiqpos/contracts'

import { leerCara } from '../cara/estilos'
import type { Casa, PorEnlace } from '../datos/puerta'
import type { LoMio } from '../datos/vista'

// SU TARJETA, CON EL ENLACE QUE LE DIO EL NEGOCIO. El enlace va después de `#`: no viaja al abrir la página ni se queda en ningún
// registro, y se manda dentro de la petición. Se queda en la dirección para que al recargar siga siendo la suya.
//
// Se pide al abrirla, al volver a ella, al recuperar la conexión y al guardar el código. Nada pregunta con reloj.

const FORMA = /^#([\w-]{43})$/
export const enlaceEn = (hash: string): string | null => FORMA.exec(hash)?.[1] ?? null

/** `ya-no`: ese enlace no abre ninguna tarjeta. `no-llega`: no se sabe todavía; hay que volver a pedirla. */
export type Contesta = Readonly<{ ok: true; datos: TarjetaPorEnlace } | { ok: false; porque: 'ya-no' | 'no-llega' }>
export type DelTelefono = Readonly<{
  pide: (enlace: string) => Promise<Contesta>
  /** Volvió a la página o a tener conexión. */
  alVolver: (f: () => void) => () => void
}>

const TOPE = 10_000
export const esteTelefono: DelTelefono = {
  async pide(enlace) {
    const corta = new AbortController()
    const reloj = setTimeout(() => corta.abort(), TOPE)
    try {
      const r = await fetch('/api/motor/tarjeta-por-enlace', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'content-type': 'application/json', 'x-morphiqpos-request': '1' }, body: JSON.stringify({ enlace }), signal: corta.signal })
      const c = (await r.json()) as { ok?: boolean; datos?: TarjetaPorEnlace; error?: { codigo?: string } }
      if (r.ok && c.ok && c.datos) return { ok: true, datos: c.datos }
      return { ok: false, porque: ['NO_ENCONTRADO', 'SIN_PERMISO'].includes(c.error?.codigo ?? '') ? 'ya-no' : 'no-llega' }
    } catch {
      return { ok: false, porque: 'no-llega' }
    } finally {
      clearTimeout(reloj)
    }
  },
  alVolver(f) {
    const vuelve = () => document.visibilityState === 'visible' && f()
    document.addEventListener('visibilitychange', vuelve)
    addEventListener('online', f)
    return () => {
      document.removeEventListener('visibilitychange', vuelve)
      removeEventListener('online', f)
    }
  },
}

const casaDe = ({ negocio, cara, programa: p }: TarjetaPorEnlace['casa']): Casa => {
  const { como, conDescuento, paraLlevar, caduca, guardaDias } = p
  const { premios: _v, ...visitas } = p.visitas
  const { premios: _p, ...puntos } = p.puntos
  return { abierta: true, negocio, cara: leerCara(cara), programa: { como, conDescuento, paraLlevar, caduca, guardaDias, fuera: [], visitas, puntos, premios: p[como].premios } }
}
const miaDe = ({ nombre, alta, avance, vence, historia, codigo }: TarjetaPorEnlace['mia']): LoMio => ({
  id: '',
  llave: '',
  secreto: '',
  fijo: codigo,
  nombre,
  alta: Date.parse(alta),
  avance,
  vence: vence === null ? null : Date.parse(vence),
  historia: historia.map(({ premio, cuando, ...x }) => ({ ...x, cuando: Date.parse(cuando), ...(premio !== null && { premio }) })),
})

export function puertaPorEnlace(enlace: string | null, telefono: DelTelefono = esteTelefono): PorEnlace {
  const oyen = new Set<() => void>()
  let casa: Casa = enlace ? { abierta: false, falta: 'espera' } : { abierta: false }
  let mia: LoMio | null = null
  let pidiendo = false
  const mira = async () => {
    if (!enlace || pidiendo) return
    pidiendo = true
    const r = await telefono.pide(enlace)
    pidiendo = false
    // Sin conexión se queda lo último que se vio.
    if (!r.ok && r.porque === 'no-llega') {
      if (casa.abierta) return
      casa = { abierta: false, falta: 'no-llega' }
    } else [casa, mia] = r.ok ? [casaDe(r.datos.casa), miaDe(r.datos.mia)] : [{ abierta: false }, null]
    oyen.forEach((f) => f())
  }
  let deja: (() => void) | undefined
  return {
    casa: () => casa,
    mia: () => mia,
    mira: () => void mira(),
    oye(f) {
      if (!oyen.size) {
        deja = telefono.alVolver(() => void mira())
        void mira()
      }
      oyen.add(f)
      return () => {
        oyen.delete(f)
        if (!oyen.size) deja?.()
      }
    },
  }
}
