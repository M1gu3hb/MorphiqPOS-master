import { grupoDe } from '~/data/grupos'
import { CARTA_INICIAL, cartaViva } from '~/data/menu'
import { enServicio } from '~/data/restaurante'
import { subyacente, type Mesa } from '~/data/salon'
import { brutoDe, cuentaAbierta, lineasDe, type Sesion } from '~/site/sesion'

import { cambiaCuenta, leeCuenta, type Entorno } from '../datos/almacen'
import { juntaCuentas, suelta, type Codigos } from '../datos/codigos'
import { avisa, caduco, termino } from '../datos/reglas'

// DE QUÉ MESA ES CADA CUENTA, visto desde el punto de venta. Una cuenta no es un número de mesa: el mesero la muda, junta dos
// mesas o cambia el mapa. Aquí se compara la sesión de antes con la de ahora, y el directorio (`codigos.ts`) queda al día.

const mesaDe = (s: Sesion, n: number | undefined) => s.mesas.find((m) => m.n === n)
/**
 * Ya pagó lo suyo y falta limpiarla. De dos unidas, la que pagó sigue «unida» hasta que pague la otra, y si llama se le borra que
 * estaba por limpiar; lo cobrado no se le borra.
 */
const yaPago = (s: Sesion, m: Mesa) => subyacente(m) === 'limpiar' || (m.unidaCon !== undefined && m.cobrado !== undefined && !cuentaAbierta(s, m.n))
export const tieneCuenta = (s: Sesion, m: Mesa) => enServicio(subyacente(m)) && !yaPago(s, m)

/**
 * LA MESA QUE LLEVA LA CUENTA de la mesa `n`: ella misma, o la primera de su grupo si está unida. `con`: cuál la llevaba
 * (`Codigos.con`), para cuando la sesión ya no lo dice.
 */
export function titular(s: Sesion, n: number, con: Codigos['con']): number {
  const m = mesaDe(s, n)
  const lleva = m?.grupo?.[0]
  const otra = m && mesaDe(s, lleva === undefined || lleva === n ? m.unidaCon : lleva)
  if (!m || !otra || (lleva === undefined && otra.unidaCon !== n)) return n
  // Una de las dos ya pagó y la otra no: la que pagó se queda con lo suyo, y la que falta también.
  if (yaPago(s, otra) || yaPago(s, m)) return n
  if (lleva !== undefined) return lleva
  if ((m.antes === 'libre') !== (otra.antes === 'libre')) return m.antes === 'libre' ? otra.n : n
  // Una llamada borra de dónde venía cada una: la lleva la que tiene algo que cobrar y, si ninguna, la que ya la llevaba.
  const [suyo, ajeno] = [brutoDe(s, n), brutoDe(s, otra.n)]
  if (suyo !== ajeno) return suyo > ajeno ? n : otra.n
  return con[n] === otra.n ? otra.n : con[otra.n] === n ? n : Math.min(n, otra.n)
}

/** Lo que le pasó a las cuentas entre un cambio y el siguiente. `null`: su mesa ya no está en el mapa. */
export type Paso = { van: ReadonlyMap<number, number | null>; acaban: ReadonlyMap<number, 'pagada' | 'cerrada'> }

/** Cambió el mapa: cada mesa se conoce por su id, aunque cambie de número. */
function renumeradas(antes: Sesion, s: Sesion): Paso['van'] {
  const ahora = new Map((s.mapa?.mesas ?? []).filter((m) => mesaDe(s, m.n)).map((m) => [m.id, m.n]))
  return new Map((antes.mapa?.mesas ?? []).map((m) => [m.n, ahora.get(m.id) ?? null] as const).filter(([de, a]) => de !== a))
}
/**
 * Mudaron una cuenta: una mesa se queda por limpiar sin haber cobrado, y otra que estaba sola recibe a la misma gente con su
 * misma comanda. Si no, pagar una y abrir otra de corrido llevaría a los que pagaron a la cuenta de otros.
 */
function mudadas(antes: Sesion, s: Sesion): Paso['van'] {
  const cobraron = (m: Mesa) => grupoDe(antes.mesas, m.n).some((n) => mesaDe(s, n)?.cobrado !== undefined)
  const reciben = s.mesas.filter((m) => tieneCuenta(s, m) && !tieneCuenta(antes, mesaDe(antes, m.n) ?? m))
  const deja = (m: Mesa) => tieneCuenta(antes, m) && mesaDe(s, m.n)?.estado === 'limpiar' && !cobraron(m)
  const esLaMisma = (era: Mesa, m: Mesa) => era.comensales === m.comensales && era.mesero === m.mesero && lineasDe(antes, era.n).every((l) => lineasDe(s, m.n).some((x) => x.id === l.id))
  return new Map(
    antes.mesas.filter(deja).flatMap((era) => {
      const son = reciben.filter((m) => esLaMisma(era, m))
      // Si dos podrían ser, no se lleva a nadie: mejor que lean el código otra vez a que vean lo de otra mesa.
      return son.length === 1 ? [[era.n, son[0]!.n] as const] : []
    }),
  )
}
export function pasoDe(antes: Sesion, s: Sesion, con: Codigos['con'] = {}): Paso | null {
  if (antes.mesas === s.mesas && antes.mapa === s.mapa) return null
  const van = antes.mapa !== s.mapa ? renumeradas(antes, s) : mudadas(antes, s)
  const acaban = new Map<number, 'pagada' | 'cerrada'>()
  for (const m of antes.mesas) {
    const ahora = mesaDe(s, m.n)
    if (van.has(m.n) || !ahora || !tieneCuenta(antes, m) || tieneCuenta(s, ahora) || titular(antes, m.n, con) !== m.n || titular(s, m.n, con) !== m.n) continue
    // En un grupo, lo cobrado se anota en la mesa desde la que se cobró.
    acaban.set(m.n, grupoDe(antes.mesas, m.n).some((n) => ((x) => x && subyacente(x) === 'limpiar' && x.cobrado !== undefined)(mesaDe(s, n))) ? 'pagada' : 'cerrada')
  }
  return van.size || acaban.size ? { van, acaban } : null
}

const cierra = (t: Entorno, visita: string, estado: 'pagada' | 'cerrada') => cambiaCuenta(t, visita, (e) => avisa(e, { que: 'mesa', estado }, t.ahora()))

/** `de` se suma a la cuenta `a`: lo que el punto de venta sabía de una pasa a la otra. */
type AlJuntar = (de: string, a: string) => void

async function da(t: Entorno, antes: Codigos, { van, acaban }: Paso, alJuntar: AlJuntar): Promise<Codigos> {
  let c = antes
  for (const [n, como] of acaban) if (c.de[n]) await cierra(t, c.de[n], como)
  // Se cambiaron y leyeron el código de la mesa nueva antes de que el mesero los mudara: todos quedan en la que se mudó.
  for (const [n, a] of van) {
    if (a === null || van.has(a) || !c.de[n] || !c.de[a]) continue
    alJuntar(c.de[a], c.de[n])
    c = await juntaCuentas(t, c, a, n)
  }
  const [de, viejas]: [Record<number, string>, Record<string, number>] = [{}, { ...c.viejas }]
  for (const [clave, visita] of Object.entries(c.de)) {
    const [n, a] = [Number(clave), van.get(Number(clave))]
    if (a !== null) de[a ?? n] = visita
    else {
      await cierra(t, visita, 'cerrada')
      viejas[visita] = t.ahora()
    }
  }
  return { ...c, de, viejas }
}

/** Lo que cambió de la carta en este turno. Lo que se apagó en «Menú de la mesa» se va de los teléfonos igual que lo que se dio de baja. */
const cambiosDeCarta = (): Codigos['carta'] =>
  Object.fromEntries(
    cartaViva().flatMap((p) => {
      const era = CARTA_INICIAL.find((x) => x.id === p.id)
      const c = era && { ...(p.precio !== era.precio && { precio: Math.round(p.precio * 100) }), ...(!!p.agotado !== !!era.agotado && { agotado: !!p.agotado }), ...((p.baja || p.oculto?.includes('mesa')) && { baja: true }) }
      return c && Object.keys(c).length ? [[p.id, c]] : []
    }),
  )

/** El directorio al día con el punto de venta: qué mesas hay, cuáles van juntas y de quién es cada cuenta. */
export async function acomoda(t: Entorno, antes: Codigos, pasos: readonly Paso[], s: Sesion, alJuntar: AlJuntar): Promise<Codigos> {
  let c = antes
  for (const p of pasos) c = await da(t, c, p, alJuntar)
  for (const n of Object.keys(c.de).map(Number)) {
    const e = leeCuenta(t, c.de[n])
    const m = mesaDe(s, n)
    // La que se pagó se queda en su mesa hasta que la limpian: quien lea el código ve que ya pagaron.
    if (!e || !m || (termino(e) && !(e.estado === 'pagada' && yaPago(s, m))) || caduco(e, t.ahora(), true)) {
      c = suelta(c, n, t.ahora())
      continue
    }
    const a = titular(s, n, antes.con)
    if (a === n) continue
    if (c.de[a]) alJuntar(c.de[n], c.de[a])
    c = await juntaCuentas(t, c, n, a)
  }
  const con = Object.fromEntries(s.mesas.map((m) => [m.n, titular(s, m.n, antes.con)]).filter(([n, a]) => n !== a))
  return { ...c, hay: s.mesas.map((m) => m.n), con, carta: cambiosDeCarta() }
}
