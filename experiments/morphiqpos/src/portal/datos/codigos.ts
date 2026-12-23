import { cambiaCuenta, claveDeCuenta, guardaCuenta, leeCuenta, leeJson, type Entorno } from './almacen'
import { TOPE } from './esquema'
import { MESAS_DE_MUESTRA } from './ejemplo'
import { caduco, junta, termino, vence } from './reglas'
import type { Estado, Platillo } from './tipos'

// QUÉ CUENTA LE TOCA A CADA CÓDIGO. El código de la mesa sólo dice un número; la cuenta es otra cosa: se muda, se junta y se
// acaba. Aquí se anota cuál tiene cada mesa ahora. Lo lleva el punto de venta; el primer teléfono de una mesa la estrena.

export type Codigos = {
  /** Las mesas que hay. `null`: el punto de venta todavía no lo dice. */
  hay: readonly number[] | null
  /** Las unidas: cuál lleva la cuenta de ésa. */
  con: Readonly<Record<number, number>>
  /** La cuenta de cada mesa. */
  de: Readonly<Record<number, string>>
  /** Lo que cambió de la carta en este turno: precio en centavos, y lo que se acabó o ya no está. */
  carta: Readonly<Record<string, { precio?: number; agotado?: boolean; baja?: boolean }>>
  /** Las que ya acabaron, y cuándo: se borran al rato. */
  viejas: Readonly<Record<string, number>>
}
export const CLAVE_CODIGOS = 'morphiqpos-portal-codigos'
const NINGUNO: Codigos = { hay: null, con: {}, de: {}, carta: {}, viejas: {} }

const objeto = (x: unknown): Record<string, unknown> => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : {})
const numero = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0
const esMesa = (x: unknown): x is number => numero(x) && x >= 1 && x <= 999
const esId = (x: unknown): x is string => typeof x === 'string' && x.length <= TOPE.id && /^[\w.:-]+$/.test(x)
const cuales = <T>(x: unknown, clave: (k: string) => boolean, vale: (v: unknown) => v is T): Record<string, T> => Object.fromEntries(Object.entries(objeto(x)).filter((par): par is [string, T] => clave(par[0]) && vale(par[1])))

export function leeCodigos(t: Pick<Entorno, 'disco'>): Codigos {
  const x = objeto(leeJson(t.disco, CLAVE_CODIGOS))
  const mesa = (k: string) => esMesa(Number(k))
  return {
    hay: Array.isArray(x.hay) ? x.hay.filter(esMesa) : null,
    con: cuales(x.con, mesa, esMesa),
    de: cuales(x.de, mesa, esId),
    carta: Object.fromEntries(
      Object.entries(objeto(x.carta)).map(([id, c]) => {
        const { precio, agotado, baja } = objeto(c)
        return [id, { ...(numero(precio) && precio <= TOPE.dinero && { precio }), ...(typeof agotado === 'boolean' && { agotado }), ...(baja === true && { baja }) }]
      }),
    ),
    viejas: cuales(x.viejas, esId, numero),
  }
}

/** LA CUENTA DE UN CÓDIGO. `null`: la mesa existe y nadie la ha estrenado. `undefined`: esa mesa no existe. */
export function cuentaDelCodigo(c: Codigos, codigo: number | null): string | null | undefined {
  if (codigo === null || !(c.hay ? c.hay.includes(codigo) : codigo >= 1 && codigo <= MESAS_DE_MUESTRA)) return undefined
  return c.de[c.con[codigo] ?? codigo] ?? null
}

/** Cambia el directorio con su candado. Si no cambió nada, no se guarda. */
export const cambiaCodigos = (t: Entorno, cambio: (c: Codigos) => Codigos | Promise<Codigos>): Promise<Codigos> =>
  t.candado(CLAVE_CODIGOS, async () => {
    const antes = leeCodigos(t)
    const c = await cambio(antes)
    if (c === antes) return c
    const nuevo = barre(t, c)
    if (JSON.stringify(nuevo) !== JSON.stringify(antes)) t.disco.setItem(CLAVE_CODIGOS, JSON.stringify(nuevo))
    return nuevo
  })

/** Lo que acabó hace horas se borra del aparato. */
function barre(t: Entorno, c: Codigos): Codigos {
  const viejas = Object.entries(c.viejas).filter(([visita, cuando]) => {
    if (t.ahora() - cuando < TOPE.caduca) return true
    t.disco.removeItem(claveDeCuenta(visita))
    return false
  })
  return { ...c, viejas: Object.fromEntries(viejas) }
}

/** Esa mesa ya no tiene cuenta: el que lea su código estrena otra. */
export function suelta(c: Codigos, n: number, ahora: number): Codigos {
  const { [n]: visita, ...de } = c.de
  return visita === undefined ? c : { ...c, de, viejas: { ...c.viejas, [visita]: ahora } }
}

/** La cuenta de ese código; si nadie la ha estrenado o la que había ya se venció, una nueva. `null`: esa mesa no existe. */
export async function abreCuenta(t: Entorno, codigo: number | null, nueva: (n: number) => Estado, hayPos: boolean): Promise<Estado | null> {
  let e: Estado | null = null
  await cambiaCodigos(t, (c) => {
    const visita = cuentaDelCodigo(c, codigo)
    if (visita === undefined) return c
    const n = c.con[codigo!] ?? codigo!
    e = visita === null ? null : leeCuenta(t, visita)
    if (e && !caduco(e, t.ahora(), hayPos)) return c
    e = nueva(n)
    guardaCuenta(t, e)
    const libre = suelta(c, n, t.ahora())
    return { ...libre, de: { ...libre.de, [n]: e.visita } }
  })
  return e
}

/** La cuenta de la mesa `n` se suma a la de `a`: su gente y lo que llevaban se pasan, y sus teléfonos la siguen. */
export async function juntaCuentas(t: Entorno, c: Codigos, n: number, a: number): Promise<Codigos> {
  const suya = c.de[n]
  if (suya === undefined) return c
  const { [n]: _, ...de } = c.de
  // La otra no tenía teléfonos: se queda con ésta tal cual.
  if (de[a] === undefined) return { ...c, de: { ...de, [a]: suya } }
  const esta = leeCuenta(t, suya)
  const otra = esta && vence(esta, t.ahora())
  // Sólo pasan los que siguen ahí: quien leyó el código y se fue no entra a la cuenta de los demás.
  if (otra?.personas.length && !termino(otra)) {
    const queda = await cambiaCuenta(t, de[a], (e) => junta(vence(e, t.ahora()), otra, t.ahora()))
    if (queda) await cambiaCuenta(t, suya, (e) => ({ ...e, sigue: queda.visita }))
  }
  return { ...c, de, viejas: { ...c.viejas, [suya]: t.ahora() } }
}

/** La carta como está ahora mismo en el punto de venta. */
export const alDia = (carta: readonly Platillo[], c: Codigos['carta']): readonly Platillo[] =>
  carta.flatMap((p) => {
    const x = Object.hasOwn(c, p.id) ? c[p.id] : undefined
    return !x ? [p] : x.baja ? [] : [{ ...p, ...(x.precio !== undefined && { precio: x.precio }), ...(x.agotado !== undefined && { agotado: x.agotado }) }]
  })
