import * as T from 'three'

import { SIN_LUZ } from '~/tokens'

import type { Taller } from './taller'

// Lo que falta configurar se queda sin luz (P01): su forma y sus sombras siguen, en un solo tono. Al terminarlo recupera su color.

const APAGADO = new T.Color(SIN_LUZ)
/** Cuánto de su color pierde. */
const PIERDE = 0.82

function mate(m: T.Material) {
  const { color, map } = m as T.MeshStandardMaterial
  const suyo = map ? APAGADO.clone() : (color ?? APAGADO).clone().lerp(APAGADO, PIERDE)
  return new T.MeshPhysicalMaterial({ color: suyo, map: map ?? null, roughness: 0.95, clearcoat: 0, transparent: m.transparent, opacity: m.opacity, side: m.side })
}

/** Deja sin luz a esos y le regresa la suya a los demás. Con ninguno, todo queda como se armó. */
export function ponSinLuz({ grupos }: Pick<Taller, 'grupos'>, ids: readonly string[]) {
  for (const [id, g] of grupos)
    g.traverse((o) => {
      // Las manchas de sombra del piso no son del objeto.
      if (!(o instanceof T.Mesh) || o.renderOrder !== 0) return
      const suyo = o.userData.conLuz as T.Material | T.Material[] | undefined
      if (ids.includes(id) === (suyo !== undefined)) return
      if (suyo === undefined) {
        o.userData.conLuz = o.material
        o.material = Array.isArray(o.material) ? o.material.map(mate) : mate(o.material as T.Material)
        return
      }
      for (const m of [o.material].flat() as T.Material[]) m.dispose()
      o.material = suyo
      delete o.userData.conLuz
    })
}
