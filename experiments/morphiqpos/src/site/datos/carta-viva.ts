import type { CartaEnPantalla, RenglonEnPantalla } from '@morphiqpos/contracts'

import { ponerCategorias, ponerGrupos, type Platillo } from '~/data/menu'

import { cartaDelServidor, ponerCartaDelMotor } from '../carta'
import { pedir } from './motor'
import { fueraDeCarta, suPlatillo, traducirCarta } from './traducir-orden'

// LA CARTA QUE MANDA EL MOTOR, puesta donde la pantalla la lee (data/menu.ts, site/carta.ts): sus secciones, sus precios, sus
// medidas, lo que hay que elegir y lo agotado. Cuándo se pide lo decide datos/ordenes-vivas.ts. La última se guarda en la
// pestaña: al recargar, la comanda se lee completa desde el primer cuadro.

const CLAVE = 'morphiqpos-carta'

let puesta = ''
let llego = -Infinity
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
  llego = -Infinity
}

/** La que está puesta es la de Orden: a ésa le falta lo que no se vende. */
export const estaLaDeOrden = () => puesta !== ''

export function empezarCarta() {
  alEmpezar()
  puesta = ''
  llego = -Infinity
  fuera = new Map()
  ponerCartaDelMotor([]) // Nunca se enseña la carta de ejemplo.
  let recordada: CartaEnPantalla = { categorias: [] }
  try {
    recordada = (JSON.parse(sessionStorage.getItem(CLAVE) ?? 'null') as CartaEnPantalla | null) ?? recordada
    ponerLlegada(recordada)
  } catch {
    ponerLlegada({ categorias: [] }) // Lo guardado no se entiende: se espera a lo que conteste el servidor.
  }
}
export function olvidarCarta() {
  alEmpezar()
  puesta = ''
  try {
    sessionStorage.removeItem(CLAVE)
  } catch {}
}

/** Hace cuánto llegó (ms). */
export const cartaDeHace = () => performance.now() - llego

export async function traerCarta(sola = false) {
  const turno = ++pedidas
  const { datos } = await pedir<CartaEnPantalla>('carta', {}, { sola })
  if (turno < puestas) return
  puestas = turno
  llego = performance.now()
  if (!ponerLlegada(datos)) return
  try {
    sessionStorage.setItem(CLAVE, JSON.stringify(datos))
  } catch {
    // Sin almacenamiento: al recargar se espera la respuesta.
  }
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
