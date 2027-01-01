import { anulados, foto, type Foto } from './libro'
import type { Estado, Junta, Movimiento, Premio, Programa } from './tipos'

// LO QUE SE ENSEÑA. A la página del cliente sólo sale lo suyo; al negocio, cómo va el programa.

const DIA = 86_400_000
/** `Map.groupBy`, que falta en tabletas de hace dos años. */
export function juntaPor<T, K>(xs: readonly T[], clave: (x: T) => K): Map<K, T[]> {
  const m = new Map<K, T[]>()
  for (const x of xs) {
    const k = clave(x)
    const junto = m.get(k)
    if (junto) junto.push(x)
    else m.set(k, [x])
  }
  return m
}
export type PremioPublico = Pick<Premio, 'id' | 'nombre' | 'en'>
/** Cómo va una tarjeta, listo para pintarse. */
export type Avance = Readonly<{ como: Junta; saldo: number; /** Con cuántas visitas se llena. */ cuantas: number; premios: readonly PremioPublico[]; ganados: readonly Readonly<{ id: string; premio: PremioPublico }>[]; /** Los que ya se llevó en esta vuelta. */ entregados?: readonly string[]; /** El que sigue y cuánto le falta. */ sigue: Readonly<{ premio: PremioPublico; falta: number }> | null }>
export const publico = ({ id, nombre, en }: Premio): PremioPublico => ({ id, nombre, en })

export function avanceDe(p: Pick<Programa, 'como' | 'visitas' | 'puntos'>, f: Pick<Foto, 'saldo' | 'ganados' | 'deEstaVuelta'>): Avance {
  const premios = p[p.como].premios
  // Ya lleva las que se piden, porque el negocio las bajó: gana en la siguiente.
  const llena = p.como === 'visitas' && f.saldo >= p.visitas.cuantas
  const sigue = llena ? premios.at(-1) : premios.find((x) => x.en > f.saldo && !(p.como === 'visitas' && f.deEstaVuelta.includes(x.id)))
  return { como: p.como, saldo: f.saldo, cuantas: p.visitas.cuantas, premios: premios.map(publico), ganados: f.ganados.map((g) => ({ id: g.id, premio: publico(g.premio) })), entregados: f.deEstaVuelta.filter((id) => !f.ganados.some((g) => g.premio.id === id)), sigue: sigue ? { premio: publico(sigue), falta: llena ? 1 : sigue.en - f.saldo } : null }
}
/** Lo que puede canjear ahora: lo ya ganado y, con puntos, lo que le alcanza. */
export const canjeables = (a: Avance): readonly Readonly<{ id: string; premio: PremioPublico }>[] => [...a.ganados, ...(a.como === 'puntos' ? a.premios.filter((x) => x.en <= a.saldo).map((premio) => ({ id: premio.id, premio })) : [])]

export type Renglon = Readonly<{ id: string; cuando: number; que: 'sumo' | 'gano' | 'canjeo' | 'regreso' | 'caduco'; cuanto: number; de: Junta; premio?: string }>
const QUE: Partial<Record<Movimiento['que'], Renglon['que']>> = { visita: 'sumo', puntos: 'sumo', mano: 'sumo', gana: 'gano', canje: 'canjeo', regresa: 'regreso', caduca: 'caduco' }
/** Su historia, de lo último a lo primero. Lo que se deshizo no sale: para el cliente nunca pasó. */
export function historia(movimientos: readonly Movimiento[], tarjeta: string, cuantos = 40): readonly Renglon[] {
  const suyos = movimientos.filter((m) => m.tarjeta === tarjeta)
  const deshechos = new Set(suyos.flatMap((m) => (m.que === 'deshace' ? [m.id, m.sobre!] : [])))
  return suyos
    .filter((m) => !deshechos.has(m.id) && QUE[m.que] && (m.que !== 'regresa' || m.cuanto !== 0))
    .map((m) => ({ id: m.id, cuando: m.cuando, que: m.que === 'regresa' && m.cuanto > 0 ? 'sumo' : QUE[m.que]!, cuanto: m.cuanto, de: m.de, ...(m.premio ? { premio: m.premio.nombre } : {}) }))
    .reverse()
    .slice(0, cuantos)
}
export type LoMio = Readonly<{ id: string; llave: string; secreto: string; /** El que no cambia, si es el único que tiene. */ fijo?: string; nombre: string; alta: number; avance: Avance; vence: number | null; historia: readonly Renglon[]; /** Premios que usó en una cuenta que ya se devolvió: gerencia se los puede regresar. */ porRegresar?: readonly PorRegresar[] }>
export type PorRegresar = Readonly<{ movimiento: string; nombre: string }>
export function loMio(e: Estado, tarjeta: string, ahora: number): LoMio | null {
  const t = e.tarjetas.find((x) => x.id === tarjeta && !x.borrada)
  if (!t) return null
  const f = foto(e, tarjeta, ahora)
  return { id: t.id, llave: t.llave, secreto: t.secreto, nombre: t.nombre, alta: t.alta, avance: avanceDe(e.programa, f), vence: f.vence !== null && ahora < f.vence && (f.saldo > 0 || f.ganados.length > 0) ? f.vence : null, historia: historia(e.movimientos, tarjeta) }
}

// ─── Para el negocio ────────────────────────────────────────────────────────
/** `misma-tarjeta`: una persona le suma seguido a la misma · `a-mano`: suma mucho sin cuenta · `con-pin`: muchos canjes con permiso. */
export type PorRevisar = Readonly<{ que: 'misma-tarjeta' | 'con-ticket' | 'a-mano' | 'con-pin'; quien: string; tarjeta?: string; veces: number }>
export type ComoVa = Readonly<{
  tarjetas: number
  /** Han venido dos veces o más. */
  volvieron: number
  nuevas: number
  /** Las visitas de cada una de las últimas ocho semanas; la de hoy al final. */
  semanas: readonly number[]
  canjes: number
  /** Lo que costaron los premios, en centavos, y lo que consumieron quienes traen tarjeta. */
  regalado: number
  consumido: number
  porVencer: number
  revisar: readonly PorRevisar[]
}>
const MISMA = 5
const VENTANA = 30 * DIA

export function comoVa(e: Estado, ahora: number): ComoVa {
  const nulos = anulados(e.movimientos)
  const vivos = e.movimientos.filter((m) => !nulos.has(m.id))
  const vino = vivos.filter((m) => m.que === 'visita' || m.que === 'puntos')
  const porTarjeta = juntaPor(vino, (m) => m.tarjeta)
  const vivas = e.tarjetas.filter((t) => !t.borrada)
  const canjes = vivos.filter((m) => m.que === 'canje')
  const recientes = vivos.filter((m) => ahora - m.cuando < VENTANA)
  const juntos = (ms: readonly Movimiento[], clave: (m: Movimiento) => string) => [...juntaPor(ms, clave).values()]
  const revisar: PorRevisar[] = [
    // Sin el código del cliente enfrente: es como se le suman visitas a un amigo con cuentas de otros.
    ...juntos(recientes.filter((m) => (m.que === 'visita' || m.que === 'puntos') && m.como === 'telefono'), (m) => `${m.quien} ${m.tarjeta}`).filter((x) => x.length >= MISMA).map((x) => ({ que: 'misma-tarjeta' as const, quien: x[0].quien, tarjeta: x[0].tarjeta, veces: x.length })),
    ...juntos(recientes.filter((m) => m.que === 'mano'), (m) => m.quien).filter((x) => x.length >= MISMA).map((x) => ({ que: 'a-mano' as const, quien: x[0].quien, veces: x.length })),
    ...juntos(recientes.filter((m) => m.que === 'canje' && m.autorizo), (m) => m.quien).filter((x) => x.length >= MISMA).map((x) => ({ que: 'con-pin' as const, quien: x[0].quien, veces: x.length })),
  ]
  return {
    tarjetas: vivas.length,
    volvieron: [...porTarjeta.values()].filter((x) => x.length >= 2).length,
    nuevas: vivas.filter((t) => ahora - t.alta < VENTANA).length,
    semanas: Array.from({ length: 8 }, (_, i) => vino.filter((m) => Math.floor((ahora - m.cuando) / (7 * DIA)) === 7 - i).length),
    canjes: canjes.length,
    regalado: canjes.reduce((s, m) => s + m.premio!.costo, 0),
    consumido: vino.reduce((s, m) => s + (m.consumo ?? 0), 0),
    porVencer: vivas.filter((t) => {
      const f = foto(e, t.id, ahora)
      return f.vence !== null && f.vence > ahora && f.vence - ahora < VENTANA && f.saldo > 0
    }).length,
    revisar,
  }
}
/** Todo lo que pasó, de lo último a lo primero: el registro que ve gerencia. */
export type Registro = Movimiento
export const registro = (e: Estado, cuantos = 60): readonly Registro[] => e.movimientos.filter((m) => m.que !== 'llena' && !(m.que === 'regresa' && m.cuanto === 0)).slice(-cuantos).reverse()
