import { versionesDe } from '~/data/foto-guardada'
import { cartaViva, type Platillo } from '~/data/menu'
import type { FotoPlatillo } from '~/portal/datos/tipos'

import { editorDelMotor } from '../carta'
import { vozDe, type Quedo } from '../se-guarda'
import { FalloMotor } from './motor'
import { subirImagen, type Piezas, type Subida } from './subir-imagen'

// LA FOTO DE CADA PLATILLO, GUARDADA EN EL SERVIDOR: la dirección viaja con la carta, y así la ven todos los aparatos. La que se acaba de
// poner se ve ya y se sube por su lado (datos/subir-imagen.ts); cuando llegó, su dirección se guarda en el platillo. Qué pasó lo dice la
// señal de la ficha.

/** Las que van subiendo, por platillo. */
const van = new Map<string, Readonly<{ foto: FotoPlatillo; subida: Subida }>>()
/** Las que subió este aparato, por su dirección: mientras no se cierre la página no se vuelven a pedir. */
const deAqui = new Map<string, FotoPlatillo>()
let alCambiar = () => {}

let deCual: readonly Platillo[] | null = null
let enLaCarta: ReadonlyMap<string, FotoPlatillo> = new Map()
function deLaCarta(id: string): FotoPlatillo | undefined {
  const carta = cartaViva()
  if (carta !== deCual) {
    deCual = carta
    enLaCarta = new Map(carta.flatMap(({ id: suyo, foto }) => {
      const versiones = foto && (deAqui.get(foto) ?? versionesDe(foto))
      return versiones ? [[suyo, versiones] as const] : []
    }))
  }
  return enLaCarta.get(id)
}
const direccionDe = (id: string) => cartaViva().find((p) => p.id === id)?.foto

/** Queda en el platillo, o sin ninguna. `veia`: la que tenía. Devuelve cómo regresarla. */
function guarda(id: string, foto: string | undefined, veia: string | undefined): () => Quedo {
  const voz = vozDe(`foto ${id}`)
  void editorDelMotor()
    .ponerFoto(id, foto, veia, voz.no)
    .then((bien) => bien && voz.si())
  return () => {
    guarda(id, veia, foto)
    return 'va'
  }
}
function suelta(id: string) {
  const suya = van.get(id)
  if (!suya) return
  van.delete(id)
  suya.subida.suelta()
  alCambiar()
}

function poner(id: string, foto: FotoPlatillo, piezas: Piezas): () => Quedo {
  const veia = direccionDe(id)
  const voz = vozDe(`foto ${id}`)
  // Si escogió otra mientras iba la primera, ésa ya no hace falta.
  suelta(id)
  const subida = subirImagen('platillo', piezas, { que: 'la foto de un platillo', alEsperar: voz.espera })
  const esta = { foto, subida }
  van.set(id, esta)
  alCambiar()
  let regresa: (() => Quedo) | null = null
  const acaba = () => void (van.get(id) === esta && van.delete(id))
  subida.listo.then(
    (direccion) => {
      if (direccion !== null) {
        deAqui.set(direccion, foto)
        regresa = guarda(id, direccion, veia)
      }
      acaba()
      alCambiar()
    },
    (e: unknown) => {
      acaba()
      alCambiar()
      if (!(e instanceof FalloMotor)) throw e
      voz.no({ titulo: 'La foto no se guardó', detalle: e.message || 'Falló el servidor. Ponla otra vez en un momento.' })
    },
  )
  return () => {
    if (regresa) return regresa()
    if (van.get(id) === esta) suelta(id)
    return true
  }
}

/** Con esto apagado, todo lo del servidor se queda fuera del archivo. */
export const fotosDelMotor =
  typeof __MOTOR__ !== 'undefined' && __MOTOR__
    ? {
        fotoDe: (id: string): FotoPlatillo | undefined => van.get(id)?.foto ?? deLaCarta(id),
        poner,
        quitar(id: string): () => Quedo {
          suelta(id)
          return guarda(id, undefined, direccionDe(id))
        },
        cuandoCambie: (f: () => void) => void (alCambiar = f),
      }
    : null
