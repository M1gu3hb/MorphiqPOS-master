import type { MomentoId } from '~/momentos'

import { esReceta, type Receta } from './biblioteca'
import { FAMILIA_IDS, sonidosDe, type Familia, type SonidosAMano } from './mapa'

// LO ELEGIDO A MANO: revisarlo cuando viene de fuera (lo guardado, lo pegado) y pasarlo a un texto que se manda por mensaje.

export const esMomento = (v: unknown): v is MomentoId => typeof v === 'string' && Object.hasOwn(sonidosDe('seda'), v)
const esFamilia = (v: unknown): v is Familia => (FAMILIA_IDS as readonly unknown[]).includes(v)
const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)

/** Sólo momentos y sonidos que existen. Lo que no es una lista, no vale. */
export function limpiarAMano(v: unknown): SonidosAMano | undefined {
  if (!esObjeto(v)) return undefined
  return Object.fromEntries(Object.entries(v).filter(([id, r]) => esMomento(id) && esReceta(r)))
}
/** Lo de antes era por familia (y al principio, sólo de Sound Lab): se queda lo que esa persona oye hoy. */
export function aManoDeAntes(v: unknown, familia: Familia): SonidosAMano {
  if (!esObjeto(v)) return {}
  const suyo = Object.keys(v).some(esFamilia) ? v[familia] : familia === 'soundLab' ? v : undefined
  return limpiarAMano(suyo) ?? {}
}

const MARCA = 'MORPHIQ POS sonidos 1'
/** Con todo elegido son menos de 1,800 letras: lo que pase de aquí no es esto. */
const MUCHO = 12_000

export const escribirSonidos = ({ familia, aMano }: { familia: Familia; aMano: SonidosAMano }) => [MARCA, familia, ...Object.entries(aMano).map(([id, r]) => `${id}=${r}`)].join(' ')

export type Leidos = Readonly<{ ok: true; familia: Familia; aMano: SonidosAMano; sobran: number }> | Readonly<{ ok: false }>
/** Lee el texto aunque llegue partido en renglones o con algo alrededor. `sobran`: lo que no se conoce y no entró. */
export function leerSonidos(texto: string): Leidos {
  if (texto.length > MUCHO) return { ok: false }
  const [, resto] = texto.replace(/\s+/g, ' ').split(`${MARCA} `)
  const [familia, ...pares] = (resto ?? '').split(' ')
  if (!esFamilia(familia)) return { ok: false }
  const dichos = pares.filter((p) => p.includes('=')).map((p) => p.split('=', 2) as [string, string])
  const buenos = dichos.map(([id, r]) => [id, r.replace(/\W+$/, '')] as const).filter((p): p is readonly [MomentoId, Receta] => esMomento(p[0]) && esReceta(p[1]))
  return { ok: true, familia, aMano: Object.fromEntries(buenos), sobran: dichos.length - buenos.length }
}
