import { foto } from './datos/libro'
import { anotaCuenta, canjear, sumar, VACIO } from './datos/servidor'
import { alta } from './datos/tarjetas'
import type { Contexto, Estado, Programa } from './datos/tipos'
import { canjeables, loMio, type Avance, type LoMio } from './datos/vista'

// LA TARJETA DE PRUEBA DEL EDITOR: la de una clienta inventada, movida con los mismos comandos de siempre. No toca la de nadie.

const DIA = 86_400_000
const CUENTA = 45_000
export type Prueba = Readonly<{ e: Estado; tarjeta: string; cuando: number; n: number }>
const QUIEN = { id: 'prueba', rol: 'duena' } as const
/** Las reglas que se están armando, sin lo que detendría a la prueba: aquí cada toque es otro día y siempre alcanza. */
const suelto = (p: Programa): Programa => ({ ...p, encendido: true, fuera: [], conDescuento: true, topes: { porDia: 5 } })
const c = (x: Pick<Prueba, 'cuando' | 'n'>): Contexto => {
  let i = 0
  return { ahora: x.cuando, quien: QUIEN, id: () => `p${x.n}-${++i}` }
}
export const avance = (x: Prueba, p: Programa): Avance => mia(x, p).avance
export const mia = (x: Prueba, p: Programa): LoMio => loMio({ ...x.e, programa: suelto(p) }, x.tarjeta, x.cuando)!

export function nueva(p: Programa, visitas = 0): Prueba {
  const base = { cuando: Date.UTC(2026, 0, 5, 18), n: 0 }
  const { estado, r } = alta({ ...VACIO, programa: suelto(p) }, { nombre: 'Ana Ejemplo', telefono: '5555501037' }, c(base), { llave: () => 'A'.repeat(26), secreto: () => '0'.repeat(40) })
  let x: Prueba = { e: estado, tarjeta: r.ok ? r.tarjeta : '', ...base }
  for (let i = 0; i < visitas; i++) x = suma(x, p)
  return x
}
export function suma(x: Prueba, p: Programa): Prueba {
  const y = { ...x, cuando: x.cuando + DIA, n: x.n + 1 }
  const folio = `P-${y.n}`
  const consumo = Math.max(CUENTA, p.visitas.minimo)
  const e = anotaCuenta({ ...y.e, programa: suelto(p) }, { folio, mesa: 'Mesa 5', cuando: y.cuando, consumo, rebaja: 0, llevar: false, por: { brasa: consumo }, pase: folio })
  return { ...y, e: sumar(e, { tarjeta: y.tarjeta, cuenta: folio, como: 'codigo', intento: folio }, c(y)).estado }
}
/** Hasta ganar el último premio. Con puntos muy caros, hasta donde ya se entiende. */
export function llena(x: Prueba, p: Programa): Prueba {
  const [antes, tope] = [avance(x, p), p.puntos.premios.at(-1)!.en]
  let y = x
  for (let i = 0; i < 60; i++) {
    y = suma(y, p)
    const a = avance(y, p)
    if (p.como === 'visitas' ? a.saldo <= antes.saldo && a.saldo === 0 : a.saldo >= tope) break
  }
  return y
}
export const puedeCanjear = (x: Prueba, p: Programa) => canjeables(avance(x, p))[0] ?? null
export function canjea(x: Prueba, p: Programa): Prueba {
  const que = puedeCanjear(x, p)
  if (!que) return x
  const y = { ...x, cuando: x.cuando + DIA, n: x.n + 1 }
  const e = { ...y.e, programa: suelto(p), lecturas: [{ id: 'l', tarjeta: y.tarjeta, quien: QUIEN.id, hasta: y.cuando + DIA, fijo: false }] }
  return { ...y, e: canjear(e, { tarjeta: y.tarjeta, premio: que.id, lectura: 'l', vio: { saldo: foto(e, y.tarjeta, y.cuando).saldo, en: que.premio.en }, intento: `c${y.n}` }, c(y)).estado }
}
