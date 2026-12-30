import type { Dibujo, Grupo, GrupoId, Opciones, Platillo } from '../menu'
import { NIKKEI } from './nikkei'
import { TAQUERIA } from './taqueria'
import { ALERGENOS, type MenuDeMuestra, type MenuId } from './tipos'
import { TRATTORIA } from './trattoria'

// QUÉ MENÚ ENSEÑA LA DEMOSTRACIÓN. Se elige en la configuración de la demostración («Carta de muestra») y se lee una sola vez, al
// abrir: todo lo de ejemplo —mesas, cocina, bolsas, ventas, almacén— nace de él, y por eso cambiarlo vuelve a empezar el turno. Sin
// elegir, el de siempre. Con el motor no hay nada que elegir: la carta es la del negocio, y éstas no van en el archivo.

export const CLAVE_DE_MENU = 'morphiqpos-menu'

/** Los que se ofrecen además del de fábrica. */
export const MENUS: readonly MenuDeMuestra[] = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? [] : [TAQUERIA, TRATTORIA, NIKKEI]

function elegido(): MenuDeMuestra | null {
  try {
    const cual = localStorage.getItem(CLAVE_DE_MENU)
    return MENUS.find((m) => m.id === cual) ?? null
  } catch {
    return null
  }
}
/** El que se está enseñando. `null`: el de fábrica (data/menu.ts). */
export const MENU = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? null : elegido()

/** La carta de un menú, como la usan las pantallas: por sección, en su orden. */
export const cartaDe = (m: MenuDeMuestra): readonly Platillo[] =>
  m.secciones.flatMap((s) => (m.platillos[s.id] ?? []).map(({ estacion: _, ...p }): Platillo => ({ ...p, categoria: s.id })))

/** Los que no prepara la estación de su sección. */
export const aparteDe = (m: MenuDeMuestra): Readonly<Record<string, string>> =>
  Object.fromEntries(m.secciones.flatMap((s) => (m.platillos[s.id] ?? []).flatMap((p) => (p.estacion && p.estacion !== s.estacion ? [[p.id, p.estacion]] : []))))

/** Cuál de los seis dibujos de la casa le va a una sección. Las del menú de fábrica son los seis. */
export const dibujoDe = (seccion: string): Dibujo => MENU?.secciones.find((s) => s.id === seccion)?.parece ?? (seccion as Dibujo)

/** Lo que ya viene pedido o vendido está escrito con los ids del menú de fábrica: aquí se cambia por el que toma su lugar. */
export const deMuestra = (id: string): string => MENU?.equivale[id] ?? id

/** Lo que se eligió en lo de ejemplo, sólo con lo que ese platillo ofrece y sin que le falte nada de lo obligatorio. */
export function opcionesDeMuestra(p: Platillo, suyas: Opciones | undefined, grupos: Readonly<Record<GrupoId, Grupo>>): Opciones | undefined {
  if (!MENU) return suyas
  const quedan = (p.grupos ?? []).flatMap((g): [GrupoId, readonly string[]][] => {
    const { opciones, modo, minimo = 0, defecto } = grupos[g]
    // «Sin lácteos» sólo se le pide a lo que los lleva.
    const leTocan = (id: string) => g !== 'sin' || !(id in ALERGENOS) || !!p.alergenos?.some((x) => x === id)
    const pedidas = (suyas?.[g] ?? []).filter((id) => leTocan(id) && opciones.some((o) => o.id === id))
    const hacenFalta = modo === 'una' ? (defecto ? 0 : 1) : minimo
    const sinCosto = opciones.filter((o) => !o.precio && !pedidas.includes(o.id)).map((o) => o.id)
    const van = [...pedidas, ...sinCosto.slice(0, Math.max(0, hacenFalta - pedidas.length))]
    return van.length ? [[g, van]] : []
  })
  return Object.fromEntries(quedan)
}

export type { MenuDeMuestra, MenuId }
