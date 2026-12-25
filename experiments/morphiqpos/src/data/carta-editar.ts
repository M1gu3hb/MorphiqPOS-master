import type { GrupoId, Platillo } from './menu'

// Lo que se le puede hacer a la carta, sin pantalla ni estado: entra una carta, sale otra.

/** Cuánto suben o bajan varios precios a la vez. `cierra`: en qué terminan (1 es tal cual). */
export type CambioDePrecios = { readonly cuanto: number; readonly en: 'porcentaje' | 'pesos'; readonly cierra: 1 | 5 | 10 }

/** El precio con el cambio. El cierre nunca voltea lo que se pidió: una subida no baja un precio ni al revés. Lo que no cuesta sigue sin costar. */
export function precioNuevo(precio: number, { cuanto, en, cierra }: CambioDePrecios): number {
  if (cuanto === 0 || precio === 0) return precio
  // En centavos enteros: ni 118 × 1.08 trae decimales de más, ni medio centavo se pierde.
  const centavos = Math.round(precio * 100)
  const exacto = (en === 'pesos' ? centavos + Math.round(cuanto * 100) : Math.round((centavos * (100 + cuanto)) / 100)) / 100
  const cerrado = Math.round(exacto / cierra) * cierra
  return cuanto > 0 ? Math.max(cierra, cerrado, precio) : Math.min(precio, Math.max(cierra, cerrado))
}

/** Lo pone antes de otro, o al final de su sección. */
export function acomodar(carta: readonly Platillo[], id: string, antesDe: string | null): readonly Platillo[] {
  const p = carta.find((x) => x.id === id)
  if (!p || id === antesDe) return carta
  const sin = carta.filter((x) => x !== p)
  const lugar = antesDe ? sin.findIndex((x) => x.id === antesDe) : sin.map((x) => x.categoria).lastIndexOf(p.categoria) + 1
  return lugar < 0 ? carta : [...sin.slice(0, lugar), p, ...sin.slice(lugar)]
}

/** Los platillos que llevan esas opciones. */
export const usanGrupo = (carta: readonly Platillo[], grupo: GrupoId) => carta.filter((p) => !p.baja && p.grupos?.includes(grupo))
