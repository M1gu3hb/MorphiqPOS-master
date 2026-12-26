import type { Categoria } from '~/data/menu'

import { foto } from './libro'
import { DE_FABRICA } from './programa'
import { anotaCuenta, canjear, sumar, VACIO } from './servidor'
import { alta } from './tarjetas'
import type { Contexto, Cuenta, Estado, Quien } from './tipos'

// EL NEGOCIO DE EJEMPLO. Se arma con los mismos comandos de siempre, así que cuadra igual que uno de verdad. Nombres y teléfonos
// inventados. Sale apagado: encenderlo es de la dueña.

const MINUTO = 60_000
const DIA = 1440 * MINUTO
const CAJA: Quien = { id: 'miguel', rol: 'caja' }
const MESERA: Quien = { id: 'itzel', rol: 'mesero' }

/** Nombre, teléfono, cada cuántos días viene, hace cuántos empezó y cuánto deja, en pesos. */
const GENTE: readonly (readonly [string, string, number, number, number])[] = [
  ['Daniela Ortiz', '5543901182', 9, 58, 420],
  ['Familia Robles', '5527184406', 12, 96, 1180],
  ['Ernesto Luna', '5510479925', 6, 74, 390],
  ['Mariana Vega', '5566123078', 21, 88, 510],
  ['Sofía Paz', '5539216650', 14, 60, 300],
  ['Héctor Ríos', '5587042219', 11, 66, 480],
  ['Lucía Marín', '5571450836', 8, 40, 260],
  ['Bruno Castell', '5524687713', 30, 32, 640],
  ['Renata Solís', '5560917745', 10, 35, 350],
  ['Iván Trejo', '5535826094', 60, 20, 280],
  ['Paulina Cruz', '5518473362', 7, 22, 330],
  ['Omar Bernal', '5591203457', 45, 90, 720],
  ['Ximena Lara', '5548261170', 60, 4, 410],
]
/** Al azar, pero siempre igual. */
const dado = (semilla: number) => () => (semilla = (semilla * 48_271) % 2_147_483_647) / 2_147_483_647
const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export function muestra(ahora: number): Estado {
  const azar = dado(20_261_224)
  let n = 0
  const id = () => `e${(++n).toString(36)}`
  const texto = (largo: number, de = LETRAS) => Array.from({ length: largo }, () => de[Math.floor(azar() * de.length)]).join('')
  const mediodia = new Date(ahora).setHours(14, 0, 0, 0)
  let e: Estado = { ...VACIO, programa: { ...DE_FABRICA, encendido: true } }
  const c = (cuando: number, quien = CAJA): Contexto => ({ ahora: cuando, quien, id })
  let folio = 4_100
  const cuenta = (cuando: number, pesos: number): Cuenta => {
    const consumo = Math.round(pesos) * 100
    const bebidas = Math.floor(consumo / 4)
    return { folio: `A-${++folio}`, mesa: `Mesa ${1 + Math.floor(azar() * 14)}`, cuando, consumo, rebaja: 0, llevar: false, por: { brasa: consumo - bebidas, bebidas } satisfies Partial<Record<Categoria, number>>, pase: texto(26) }
  }

  type Visita = { cuando: number; quien: number; pesos: number }
  const visitas: Visita[] = []
  GENTE.forEach(([, , cada, hace, deja], quien) => {
    for (let d = hace; d >= 1; d -= Math.max(1, Math.round(cada * (0.7 + azar() * 0.6)))) visitas.push({ quien, cuando: mediodia - d * DIA + Math.floor(azar() * 420) * MINUTO, pesos: deja * (0.7 + azar() * 0.6) })
  })
  const suyas = new Map<number, string>()
  for (const v of visitas.sort((a, b) => a.cuando - b.cuando)) {
    if (!suyas.has(v.quien)) {
      const [nombre, telefono] = GENTE[v.quien]
      const r = alta(e, { nombre, telefono }, c(v.cuando), { llave: () => texto(26), secreto: () => texto(40, '0123456789abcdef') })
      e = r.estado
      if (r.r.ok) suyas.set(v.quien, r.r.tarjeta)
    }
    const tarjeta = suyas.get(v.quien)!
    const q = cuenta(v.cuando, v.pesos)
    const quien = azar() < 0.5 ? CAJA : MESERA
    e = sumar(anotaCuenta(e, q), { tarjeta, cuenta: q.folio, como: 'codigo', intento: id() }, c(v.cuando + 2 * MINUTO, quien)).estado
    const g = foto(e, tarjeta, v.cuando).ganados[0]
    // Los premios se quedan esperando a la siguiente visita. Daniela y Ernesto traen uno sin usar.
    if (g && g.cuando < v.cuando && v.quien !== 0 && v.quien !== 2) {
      const lectura = id()
      e = { ...e, lecturas: [{ id: lectura, tarjeta, quien: quien.id, hasta: v.cuando + 9 * MINUTO, fijo: false }] }
      e = canjear(e, { tarjeta, premio: g.id, lectura, vio: { saldo: foto(e, tarjeta, v.cuando).saldo, en: g.premio.en }, intento: id() }, c(v.cuando + 4 * MINUTO, quien)).estado
    }
  }
  // Las de hoy, recién pagadas y sin tarjeta.
  for (const [hace, pesos] of [[96, 1_240], [58, 385], [24, 760], [6, 432]] as const) e = anotaCuenta(e, cuenta(ahora - hace * MINUTO, pesos))
  // Las cuentas de antes ya no hacen falta: lo que contó va en cada movimiento.
  return { ...e, programa: DE_FABRICA, lecturas: [], hechos: [], cuentas: e.cuentas.slice(-4) }
}
