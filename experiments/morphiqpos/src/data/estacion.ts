import { enCocina, nombreDePieza, porVer, type Comanda, type Pieza } from './cocina'
import { platillo, type Dibujo } from './menu'
import { dibujoDe } from './menus'

// LA PANTALLA DE UNA ESTACIÓN (P29), en cuentas: qué le toca, qué puede esperar para que la mesa salga junta, a quién detiene,
// lo igual de varias mesas en un montón y cómo va cada pedido en el pase.

/** Minutos que suele tardar cada parte de la carta (con el motor, la mediana de cada platillo). Las bebidas salen luego luego: ni esperan ni detienen. */
const TARDA: Record<Dibujo, number | null> = { entradas: 6, brasa: 12, mar: 8, tacos: 7, postres: 4, bebidas: null }
const tardaDe = (p: Pieza) => (p.nombre === undefined ? TARDA[dibujoDe(platillo(p.platillo).categoria)] : (p.tarda ?? null))
/** Las bebidas no hacen esperar a nadie. Con el motor, uno que no se sabe cuánto tarda sí cuenta. */
const haceEsperar = (p: Pieza) => p.nombre !== undefined || tardaDe(p) !== null
/** Con menos que esto no vale la pena decir que espere. */
const VALE = 2

export const porHacer = (p: Pieza) => !p.hecha && p.cantidad > 0
export { porVer }
export const loDeLaEstacion = (c: Comanda, id: string) => c.piezas.filter((p) => p.estacion === id)
/** Todo lo de esa mesa ya está en el pase. */
export const completa = (c: Comanda) => c.piezas.some((p) => p.cantidad > 0) && c.piezas.every((p) => p.hecha || p.cantidad === 0)

/** Las comandas que esta pantalla tiene colgadas: las que aún le piden algo, de la más vieja a la más nueva. `quedan`: lo recién terminado, que se puede regresar. */
export const colgadas = (cocina: readonly Comanda[], id: string, quedan: ReadonlySet<string>) =>
  cocina.filter((c) => (enCocina(c) || c.piezas.some((p) => quedan.has(p.id))) && loDeLaEstacion(c, id).some((p) => porHacer(p) || porVer(p) || quedan.has(p.id))).sort((a, b) => a.entro - b.entro)

/** Minutos que conviene esperar antes de empezar ésta, para que salga con lo más tardado de su mesa. Cero: ya. */
export function espera(c: Comanda, p: Pieza, ahora: number): number {
  const mio = tardaDe(p)
  if (mio === null) return 0
  const lleva = (ahora - c.entro) / 60_000
  const falta = Math.max(0, ...c.piezas.filter((x) => x.id !== p.id && porHacer(x)).map((x) => (tardaDe(x) ?? 0) - lleva))
  const minutos = Math.round(falta - mio)
  return minutos >= VALE ? minutos : 0
}

/** Lo demás de la mesa ya está en el pase: sólo falta esta estación. */
export function laDetiene(c: Comanda, id: string): boolean {
  const cuenta = c.piezas.filter((p) => p.cantidad > 0 && haceEsperar(p))
  const otras = cuenta.filter((p) => p.estacion !== id)
  return otras.length > 0 && otras.every((p) => p.hecha) && cuenta.some((p) => p.estacion === id && !p.hecha)
}

/** Lo mismo pedido por varias mesas: se cocina junto. */
export type Monton = { platillo: string; nombre: string; entro: number; cuantos: number; piezas: { c: Comanda; p: Pieza }[] }
/** Con el motor, él dice cuáles son iguales; el que trae nota va solo. */
const montonDe = (p: Pieza) => (p.nombre === undefined ? p.platillo : (p.igualA ?? p.id))
export function montones(comandas: readonly Comanda[], id: string, quedan: ReadonlySet<string>): Monton[] {
  const m = new Map<string, Monton>()
  for (const c of comandas) {
    for (const p of loDeLaEstacion(c, id)) {
      if (!porHacer(p) && !porVer(p) && !quedan.has(p.id)) continue
      const suyo = montonDe(p)
      const ya = m.get(suyo) ?? { platillo: suyo, nombre: nombreDePieza(p), entro: c.entro, cuantos: 0, piezas: [] }
      m.set(suyo, { ...ya, entro: Math.min(ya.entro, c.entro), cuantos: ya.cuantos + (porHacer(p) ? p.cantidad : 0), piezas: [...ya.piezas, { c, p }] })
    }
  }
  return [...m.values()].sort((a, b) => a.entro - b.entro)
}

/** Los pedidos que se están juntando en el pase y tienen algo de esta estación: primero los completos, luego los más viejos. */
export const enElPase = (cocina: readonly Comanda[], id: string) =>
  cocina
    .filter((c) => c.llego !== undefined && !c.servida && c.piezas.some((p) => p.hecha && p.cantidad > 0) && loDeLaEstacion(c, id).some((p) => p.cantidad > 0))
    .sort((a, b) => Number(completa(b)) - Number(completa(a)) || a.entro - b.entro)

/** A quién espera un pedido, con cuántas piezas. */
export function faltan(c: Comanda): { estacion: string; cuantas: number }[] {
  const m = new Map<string, number>()
  for (const p of c.piezas) if (porHacer(p)) m.set(p.estacion, (m.get(p.estacion) ?? 0) + p.cantidad)
  return [...m].map(([estacion, cuantas]) => ({ estacion, cuantas }))
}
