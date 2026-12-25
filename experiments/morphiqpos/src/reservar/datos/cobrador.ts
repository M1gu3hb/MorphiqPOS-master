import type { Entorno } from '~/portal/datos/almacen'

import { leerJson } from './disco'
import { firma, firmaSirve } from './firmas'
import type { AvisoDePago, Pago } from './base'
import type { Mueve } from './pagos'
import type { Centavos, ConQue } from './tipos'

// EL COBRO, DETRÁS DE UNA SOLA PIEZA. La página sólo sabe que hay un `Cobrador`: abre un cobro y contesta a dónde ir. Aquí va el de
// ejemplo, que ni pide tarjetas ni cobra nada; el de verdad (Stripe, Mercado Pago, el que use cada negocio) tendrá la misma forma y
// vivirá en el servidor, con las llaves de ese negocio.

export type Cobro = Readonly<{ referencia: string; suyo: string; monto: Centavos; con: ConQue; tipo: 'anticipo' | 'garantia'; concepto: string; regresaA: string; vence: number; estado: 'abierto' | 'cerrado' | 'pagado' | 'guardada' | 'no-paso' | 'devuelto' | 'cobrado' }>
export type Cobrador = Readonly<{
  abre: (p: Omit<Cobro, 'suyo' | 'estado'>) => Promise<{ url: string; suyo: string }>
  /** Que ya no se pueda pagar. */
  cierra: (referencia: string) => Promise<void>
  /** Devuelve o cobra. La referencia es la clave: repetirlo no lo mueve dos veces. `false`: no se pudo. */
  mueve: (m: Mueve) => Promise<boolean>
  /** Lo que dice un aviso, si la firma es suya. */
  aviso: (cuerpo: string, firma: string | null) => Promise<AvisoDePago | null>
}>

const CLAVE = 'morphiqpos-proveedor'
const CLAVE_SECRETO = 'morphiqpos-proveedor-firma'
const lee = (t: Pick<Entorno, 'disco'>) => (leerJson(t.disco, CLAVE) ?? {}) as Readonly<Record<string, Cobro>>
const pon = (t: Entorno, c: Cobro) => t.disco.setItem(CLAVE, JSON.stringify(Object.fromEntries(Object.entries({ ...lee(t), [c.suyo]: c }).slice(-200))))
/** Con qué firma el proveedor de ejemplo: cada aparato hace el suyo, no va escrito en ningún lado. */
function secreto(t: Entorno): string {
  const ya = t.disco.getItem(CLAVE_SECRETO)
  if (ya) return ya
  const nuevo = t.id()
  t.disco.setItem(CLAVE_SECRETO, nuevo)
  return nuevo
}

/** Los pagos de la gente de ejemplo también son de este proveedor: así se pueden devolver. */
export function conoceLosDeEjemplo(t: Entorno, pagos: readonly Pago[]) {
  for (const p of pagos)
    if (p.suyo?.startsWith('ej_siembra_') && p.estado === 'pagado' && !lee(t)[p.suyo]) pon(t, { referencia: p.referencia, suyo: p.suyo, monto: p.monto, con: p.con, tipo: p.tipo, concepto: '', regresaA: '', vence: 0, estado: 'pagado' })
}

export function cobradorDeEjemplo(t: Entorno, pagina: string): Cobrador {
  const marca = (de: (c: Cobro) => boolean, estado: Cobro['estado']) => {
    const c = Object.values(lee(t)).find(de)
    if (c) pon(t, { ...c, estado })
    return !!c
  }
  return {
    async abre(p) {
      const suyo = `ej_${p.referencia.slice(0, 24)}`
      if (!lee(t)[suyo]) pon(t, { ...p, suyo, estado: 'abierto' })
      return { suyo, url: `${pagina}?pago=${suyo}` }
    },
    cierra: async (referencia) => void marca((c) => c.referencia === referencia && c.estado === 'abierto', 'cerrado'),
    mueve: async ({ que, suyo }) => marca((c) => c.suyo === suyo, que === 'devolver' ? 'devuelto' : 'cobrado'),
    async aviso(cuerpo, dice) {
      if (!(await firmaSirve(cuerpo, dice, secreto(t), t.ahora()))) return null
      const x = JSON.parse(cuerpo) as AvisoDePago
      return typeof x.evento === 'string' && typeof x.suyo === 'string' && Number.isInteger(x.monto) ? x : null
    },
  }
}

/** La página del proveedor de ejemplo, por dentro: qué se cobra, y mandar el aviso firmado al decidir. */
export function proveedorDeEjemplo(t: Entorno, avisa: (cuerpo: string, firma: string) => Promise<void>) {
  return {
    cobro: (suyo: string) => lee(t)[suyo] ?? null,
    async decide(suyo: string, paga: boolean): Promise<Cobro | null> {
      const c = lee(t)[suyo]
      if (!c || c.estado !== 'abierto') return c ?? null
      const estado = !paga ? 'no-paso' : c.tipo === 'garantia' ? 'guardada' : 'pagado'
      pon(t, { ...c, estado })
      const cuerpo = JSON.stringify({ evento: `ev_${t.id()}`, referencia: c.referencia, suyo, que: estado, monto: c.monto })
      await avisa(cuerpo, await firma(cuerpo, secreto(t), t.ahora()))
      return { ...c, estado }
    },
  }
}
export type ProveedorDeEjemplo = ReturnType<typeof proveedorDeEjemplo>
