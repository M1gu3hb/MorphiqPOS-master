import { generalDe, type Cocina } from '~/data/estaciones'
import { CATEGORIAS, DIBUJOS, type Dibujo } from '~/data/menu'
import { dibujoDe, MENU } from '~/data/menus'
import { aQueSeParece } from '~/data/parecido'

// EL PASE CON LA CARTA DE VERDAD. El pase dibuja seis platillos, uno por parte de la carta de ejemplo. Con el motor, cada dibujo
// se queda con la parte del negocio que más se le parece, o con la siguiente que no tenga dibujo; las demás se eligen en la lista.
// Con otra carta de muestra es igual, sólo que cada sección ya trae dicho a qué dibujo se parece.

/** Qué parte de la carta va en cada dibujo. */
export function dibujosDe(c: Pick<Cocina, 'partes'>): Partial<Record<Dibujo, string>> {
  if (!c.partes && !MENU) return Object.fromEntries(DIBUJOS.map((k) => [k, k]))
  const partes = c.partes?.map((p) => ({ id: p.id, parece: aQueSeParece(p.nombre) })) ?? CATEGORIAS.map((k) => ({ id: k.id as string, parece: dibujoDe(k.id) }))
  const va = new Map<Dibujo, string>()
  for (const p of partes) if (!va.has(p.parece)) va.set(p.parece, p.id)
  const sobran = partes.filter((p) => ![...va.values()].includes(p.id)).map((p) => p.id)
  for (const k of DIBUJOS) if (!va.has(k) && sobran.length) va.set(k, sobran.shift()!)
  return Object.fromEntries(va)
}
/** La cocina como la dibuja el pase. Un dibujo sin parte de la carta se queda en la general. */
export function paraElPase(c: Cocina): Cocina {
  if (!c.partes && !MENU) return c
  const van = dibujosDe(c)
  return { ...c, de: Object.fromEntries(DIBUJOS.map((k) => [k, c.de[van[k] ?? ''] ?? generalDe(c).id])) }
}
