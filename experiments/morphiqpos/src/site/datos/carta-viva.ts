import type { CartaEnPantalla, RenglonEnPantalla } from '@morphiqpos/contracts'

import { ponerCategorias, ponerGrupos, type Platillo } from '~/data/menu'

import { cartaDelServidor, ponerCartaDelMotor } from '../carta'
import { vieneEnElPulso } from './espejo'
import { pedir } from './motor'
import { fueraDeCarta, suPlatillo, traducirCarta } from './traducir-orden'

// LA CARTA QUE MANDA EL MOTOR, puesta donde la pantalla la lee (data/menu.ts, site/carta.ts): sus secciones, sus precios, sus
// medidas, lo que hay que elegir y lo agotado. Cuándo se pide lo decide datos/ordenes-vivas.ts. La última se guarda en la
// pestaña: al recargar, la comanda se lee completa desde el primer cuadro.

/** En una bolsa se ofrece una carta y en una mesa otra. */
type Donde = 'orden' | 'llevar'
const CLAVE: Readonly<Record<Donde, string>> = { orden: 'morphiqpos-carta', llevar: 'morphiqpos-carta-llevar' }
const DE_NADIE = { orden: { llego: -Infinity }, llevar: { llego: -Infinity } } as const
/** Lo último que se supo de cada una. */
let sabidas: Readonly<Record<Donde, { readonly llego: number; readonly datos?: CartaEnPantalla }>> = DE_NADIE
/** Cuál se está usando. */
let donde: Donde = 'orden'

let puesta = ''
/** La que se pidió primero y contesta al último ya no es la de ahora. */
let pedidas = 0
let puestas = 0
/** Los que ya no están en la carta y siguen en una cuenta. */
let fuera: ReadonlyMap<string, Platillo> = new Map()

/** Entró o salió alguien: lo que se estaba editando no es de quien sigue (datos/carta-editada.ts). */
let alEmpezar = () => {}
export const alEmpezarCarta = (hacer: () => void) => {
  alEmpezar = hacer
}
/** En la pantalla quedó la carta de Negocio, con lo que no se vende: al pedir ésta se pone, aunque sea la misma de antes. */
export const pusieronOtraCarta = () => {
  puesta = ''
  sabidas = DE_NADIE
}

/** La que está puesta es la de Orden: a ésa le falta lo que no se vende. */
export const estaLaDeOrden = () => puesta !== ''

export function empezarCarta() {
  alEmpezar()
  puesta = ''
  donde = 'orden'
  sabidas = { orden: { llego: -Infinity, datos: recordada('orden') }, llevar: { llego: -Infinity, datos: recordada('llevar') } }
  fuera = new Map()
  ponerCartaDelMotor([]) // Nunca se enseña la carta de ejemplo.
  ponerLlegada(sabidas.orden.datos ?? { categorias: [] })
}
/** La de antes de recargar. Si lo guardado no se entiende, se espera a lo que conteste el servidor. */
function recordada(de: Donde): CartaEnPantalla | undefined {
  try {
    const datos = JSON.parse(sessionStorage.getItem(CLAVE[de]) ?? 'null') as CartaEnPantalla
    traducirCarta(datos)
    return datos
  } catch {
    return undefined
  }
}
/** Se empieza a atender una bolsa, o se vuelve a una mesa: se pone la suya, si ya se conocía. */
export function cartaPara(otra: Donde) {
  if (otra === donde) return
  donde = otra
  const { datos } = sabidas[otra]
  if (datos) ponerLlegada(datos)
}
export function olvidarCarta() {
  alEmpezar()
  puesta = ''
  try {
    for (const una of Object.values(CLAVE)) sessionStorage.removeItem(una)
  } catch {}
}

/** Las secciones como las conoce el servidor, las de las mesas y las de llevar: con su id de allá, para lo que se guarda por sección. */
export const seccionesDeAlla = (): readonly Readonly<{ id: string; nombre: string }>[] => [
  ...new Map(Object.values(sabidas).flatMap(({ datos }) => (datos?.categorias ?? []).map(({ id, nombre }) => [id, { id, nombre }] as const))).values(),
]

/** Hace cuánto llegó (ms). */
export const cartaDeHace = () => performance.now() - sabidas[donde].llego
/** Ya venía en el pulso de esta vuelta: tomarla no cuesta otra llamada. Si no, irá en el que sigue. */
export const vieneLaCarta = () => vieneEnElPulso('carta', { donde })

/** `false`: sigue igual que la que estaba puesta. */
export async function traerCarta(sola = false): Promise<boolean> {
  const turno = ++pedidas
  const de = donde
  const { datos } = await pedir<CartaEnPantalla>('carta', { donde: de }, { sola })
  if (turno < puestas) return false
  puestas = turno
  sabidas = { ...sabidas, [de]: { llego: performance.now(), datos } }
  // Mientras venía se pasó a la otra: ésta se pone cuando se regrese.
  if (de === donde && !ponerLlegada(datos)) return false
  try {
    sessionStorage.setItem(CLAVE[de], JSON.stringify(datos))
  } catch {
    // Sin almacenamiento: al recargar se espera la respuesta.
  }
  return true
}

/** `false`: es la misma que ya estaba. */
function ponerLlegada(datos: CartaEnPantalla): boolean {
  const nueva = JSON.stringify(datos)
  if (nueva === puesta) return false
  puesta = nueva
  const { categorias, grupos, platillos } = traducirCarta(datos)
  ponerCategorias(categorias)
  ponerGrupos(grupos)
  const estan = new Set(platillos.map((p) => p.id))
  // Los que se acaban de quitar conservan su nombre y su sección: puede haber una cuenta que los traiga.
  fuera = new Map([...fuera, ...cartaDelServidor().filter((p) => !estan.has(p.id)).map((p) => [p.id, { ...p, baja: true }] as const)].filter(([id]) => !estan.has(id)))
  ponerCartaDelMotor([...platillos, ...fuera.values()])
  return true
}

/** Lo que trae una cuenta y la carta ya no: sin esto no habría cómo nombrarlo. */
export function conocer(renglones: readonly RenglonEnPantalla[]) {
  const estan = new Set(cartaDelServidor().map((p) => p.id))
  const faltan = renglones.filter((r) => !estan.has(suPlatillo(r)))
  if (!faltan.length) return
  fuera = new Map([...fuera, ...faltan.map((r) => [suPlatillo(r), fueraDeCarta(r)] as const)])
  ponerCartaDelMotor([...cartaDelServidor().filter((p) => !fuera.has(p.id)), ...fuera.values()])
}
