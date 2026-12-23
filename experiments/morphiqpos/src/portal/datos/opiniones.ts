import { leeJson, type Entorno } from './almacen'
import type { Estado } from './tipos'

// Lo que contestan en «¿Cómo estuvo?». Se guarda aparte de la cuenta, porque la cuenta se borra. Falta la pantalla donde
// el negocio lo lea: mientras, el portal no promete que alguien lo leyó.

export type Opinion = { cuando: number; mesa: string; mesero: string; nota: number; comentario: string }
export const CLAVE_OPINIONES = 'morphiqpos-portal-opiniones'
const CABEN = 300

const esOpinion = (x: unknown): x is Opinion => {
  const o = x as Opinion | null
  return typeof o === 'object' && o !== null && Number.isInteger(o.cuando) && Number.isInteger(o.nota) && o.nota >= 1 && o.nota <= 5 && [o.mesa, o.mesero, o.comentario].every((t) => typeof t === 'string')
}
export function leeOpiniones(t: Entorno): readonly Opinion[] {
  const x = leeJson(t.disco, CLAVE_OPINIONES)
  return Array.isArray(x) ? x.filter(esOpinion) : []
}
export const guardaOpinion = (t: Entorno, e: Estado, nota: number, comentario: string) =>
  t.candado(CLAVE_OPINIONES, () => t.disco.setItem(CLAVE_OPINIONES, JSON.stringify([...leeOpiniones(t), { cuando: t.ahora(), mesa: e.mesa.nombre, mesero: e.mesa.mesero, nota, comentario }].slice(-CABEN))))
