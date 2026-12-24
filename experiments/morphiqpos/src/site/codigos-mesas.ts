import { useMemo, useState } from 'react'

import { DISENO_CODIGO, MEDIDAS, type CodigoMesa, type DisenoCodigo } from '~/data/codigos'
import { CLAVE_CODIGOS, esLlave, LARGO_LLAVE, llaveNueva } from '~/data/llaves'

import { CLAVE_DEL_MAPA } from './datos/estado'
import { enEsteAparato } from './en-este-aparato'
import { nombreDeMesa, sesion } from './sesion'

// LOS CÓDIGOS QUE TIENE EL NEGOCIO: la llave de cada mesa, qué se imprimió ya y con qué nombre, y el diseño, que es uno para
// todas. Una mesa nueva recibe su llave sola: no hay nada que generar. Cada código es de una mesa del mapa, no de su número:
// si a la 5 le ponen 30, el suyo abre la 30.

type Suyo = Omit<CodigoMesa, 'n'>
export type Codigos = {
  diseno: DisenoCodigo
  /** Con cuál salió lo que está en las mesas. */
  salio: DisenoCodigo | null
  /** Por el id de la mesa en el mapa. */
  mesas: Readonly<Record<string, Suyo>>
}
export type Papel = { n: number; llave: string; nombre: string }
const idDe = (n: number) => sesion().mapa?.mesas.find((m) => m.n === n)?.id ?? `m${n}`

const leeDiseno = (x: unknown): DisenoCodigo | null => {
  if (!x || typeof x !== 'object') return null
  const d = x as Partial<DisenoCodigo>
  return {
    color: typeof d.color === 'string' && /^#[0-9a-f]{6}$/i.test(d.color) ? d.color : DISENO_CODIGO.color,
    punto: d.punto === 'redondo' ? 'redondo' : 'cuadro',
    logo: d.logo === true,
    negocio: d.negocio !== false,
    escanea: d.escanea !== false,
    mide: MEDIDAS.find((m) => m === d.mide) ?? DISENO_CODIGO.mide,
  }
}
const leeMesas = (x: unknown): Codigos['mesas'] =>
  Object.fromEntries(
    Object.entries((x ?? {}) as Record<string, Partial<Suyo> | null>).flatMap(([n, m]) => {
      if (!m || !esLlave(m.llave)) return []
      const i = m.impreso
      return [[n, { llave: m.llave, ...(i && esLlave(i.llave) && typeof i.nombre === 'string' && { impreso: { llave: i.llave, nombre: i.nombre } }) }]]
    }),
  )
const entiende = (crudo: unknown): Codigos => {
  const x = (crudo ?? {}) as Record<keyof Codigos, unknown>
  return { diseno: leeDiseno(x.diseno) ?? DISENO_CODIGO, salio: leeDiseno(x.salio), mesas: leeMesas(x.mesas) }
}
const guardado = enEsteAparato(CLAVE_CODIGOS, entiende)

/** El restaurante de ejemplo ya tenía sus códigos puestos: faltan los de sus dos mesas más nuevas, y a una le cambiaron el nombre. */
function deEjemplo(ns: readonly number[]): Codigos {
  const llave = (n: number) => {
    let h = 2166136261 ^ (n * 7919)
    return Array.from({ length: LARGO_LLAVE }, () => 'abcdefghjkmnpqrstvwxyz23456789'[(h = Math.imul(h ^ (h >>> 13), 16777619) >>> 0) % 30]!).join('')
  }
  const nuevas = ns.length > 3 ? 2 : 0
  const mesas = Object.fromEntries(ns.map((n, i) => [idDe(n), { llave: llave(n), ...(i < ns.length - nuevas && { impreso: { llave: llave(n), nombre: i === 13 ? 'Mesa 30' : nombreDeMesa(n) } }) }]))
  return { diseno: DISENO_CODIGO, salio: DISENO_CODIGO, mesas }
}
/** Pone la llave a las mesas que no tienen. No toca las demás. */
function completa(ns: readonly number[]) {
  const hay = guardado.lee()
  const faltan = ns.map(idDe).filter((id) => !hay.mesas[id])
  if (!faltan.length) return
  const deSiempre = !Object.keys(hay.mesas).length && localStorage.getItem(CLAVE_DEL_MAPA) === null
  if (deSiempre) return void guardado.guarda(() => deEjemplo(ns))
  guardado.guarda((g) => ({ ...g, mesas: { ...Object.fromEntries(faltan.map((id) => [id, { llave: llaveNueva() }])), ...g.mesas } }))
}

export function useCodigos(ns: readonly number[]): { diseno: DisenoCodigo; salio: DisenoCodigo | null; codigos: readonly CodigoMesa[] } {
  const ids = ns.map(idDe)
  const cuales = ids.join()
  const [listas, setListas] = useState('')
  if (listas !== cuales) {
    completa(ns)
    setListas(cuales)
  }
  const g = guardado.usa()
  return useMemo(() => ({ diseno: g.diseno, salio: g.salio, codigos: ns.flatMap((n, i) => (g.mesas[ids[i]!] ? [{ n, ...g.mesas[ids[i]!]! }] : [])) }), [g, cuales, ns])
}

export const ponDiseno = (si: Partial<DisenoCodigo>) => guardado.guarda((g) => ({ ...g, diseno: { ...g.diseno, ...si } }))
/** Otra llave: la de antes deja de abrir en ese momento. */
export const cambiaLlave = (n: number) => guardado.guarda((g) => ({ ...g, mesas: { ...g.mesas, [idDe(n)]: { ...g.mesas[idDe(n)], llave: llaveNueva() } } }))
/** Deshacer: esas mesas vuelven a como estaban. */
export const regresa = (antes: readonly CodigoMesa[], salio?: DisenoCodigo | null) =>
  guardado.guarda((g) => ({ ...g, ...(salio !== undefined && { salio }), mesas: { ...g.mesas, ...Object.fromEntries(antes.map(({ n, ...suyo }) => [idDe(n), suyo])) } }))
/** Salieron de la impresora, con la llave y el nombre que llevaba cada papel. */
export const quedanImpresos = (papeles: readonly Papel[], conCual?: DisenoCodigo) =>
  guardado.guarda((g) => ({ ...g, ...(conCual && { salio: conCual }), mesas: { ...g.mesas, ...Object.fromEntries(papeles.map(({ n, llave, nombre }) => [idDe(n), { ...(g.mesas[idDe(n)] ?? { llave }), impreso: { llave, nombre } }])) } }))
