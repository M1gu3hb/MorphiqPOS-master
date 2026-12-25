import { generalDe, LAS_CATEGORIAS, type Cocina } from '~/data/estaciones'
import type { Categoria } from '~/data/menu'
import { aQueSeParece } from '~/data/parecido'

// EL PASE CON LA CARTA DE VERDAD. El pase dibuja seis platillos, uno por parte de la carta de ejemplo. Con el motor, cada dibujo
// se queda con la parte del negocio que más se le parece, o con la siguiente que no tenga dibujo; las demás se eligen en la lista.

/** Qué parte de la carta va en cada dibujo. */
export function dibujosDe(c: Pick<Cocina, 'partes'>): Partial<Record<Categoria, string>> {
  if (!c.partes) return Object.fromEntries(LAS_CATEGORIAS.map((k) => [k, k]))
  const va = new Map<Categoria, string>()
  for (const p of c.partes) if (!va.has(aQueSeParece(p.nombre))) va.set(aQueSeParece(p.nombre), p.id)
  const sobran = c.partes.filter((p) => ![...va.values()].includes(p.id)).map((p) => p.id)
  for (const k of LAS_CATEGORIAS) if (!va.has(k) && sobran.length) va.set(k, sobran.shift()!)
  return Object.fromEntries(va)
}
/** La cocina como la dibuja el pase. Un dibujo sin parte de la carta se queda en la general. */
export function paraElPase(c: Cocina): Cocina {
  if (!c.partes) return c
  const van = dibujosDe(c)
  return { ...c, de: Object.fromEntries(LAS_CATEGORIAS.map((k) => [k, c.de[van[k] ?? ''] ?? generalDe(c).id])) }
}
