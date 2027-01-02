import type { DemostracionEnPantalla, LadoDeDemostracion, PorReiniciar, RitmoDeDemostracion, VentasReiniciadas, VueltaDeDemostracion } from '@morphiqpos/contracts'

import { traerCajas } from './cajas-vivas'
import { cocinaYa } from './cocina-viva'
import { comando } from './comandos/comando'
import { no, oir, pide, porQueNoLlega } from './contesta'
import { conPin } from './gesto'
import { claveNueva } from './intentos'
import { demostracion, ponerDemostracion } from './lado'
import { traerMesas } from './mesas-vivas'
import { FalloMotor, pedir } from './motor'

// EL MODO AUTOMÁTICO CON EL MOTOR. Las ventas las hace el servidor; la pantalla abierta sólo le dice «ya toca». Con la pantalla escondida, sin
// red o cerrada no se pregunta nada, así que no corre nada.
//
// · Si le toca a esta pantalla lo dice una lectura que va dentro del pulso de siempre (datos/pulso.ts). Lleva el turno una sola: lo decide el servidor.
// · Lo que toque se hace en una llamada, y a lo más una por vuelta. Si falta historia, sigue en la siguiente.

/** Quién es esta pantalla para el turno: cada página abierta es otra. */
const PANTALLA = /* @__PURE__ */ claveNueva()
/** Si no se pudo, cuánto se espera para volver a intentarlo (ms). */
const DESPUES = 60_000

let hastaCuando = 0

async function leer(sola: boolean): Promise<DemostracionEnPantalla> {
  const { datos } = await pedir<DemostracionEnPantalla>('demostracion', { pantalla: PANTALLA }, { sola })
  ponerDemostracion({ como: datos })
  return datos
}

/**
 * Va al final de la vuelta del vigía: lo que cambia algo deja sin efecto lo que llegó junto en el pulso. Falso: el servidor dice que este negocio
 * ya no es el que se mueve, porque le quitaron la marca o porque otra pestaña se pasó al otro. Hay que volver a preguntar dónde está.
 */
export async function moverLaDemostracion(): Promise<boolean> {
  if (demostracion().lado !== 'viva' || performance.now() < hastaCuando) return true
  try {
    const { toca } = await leer(true)
    if (toca && !demostracion().cambiando) await pedir<VueltaDeDemostracion>('demostracion-vuelta', { pantalla: PANTALLA }, { sola: true, clave: claveNueva() })
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    hastaCuando = performance.now() + DESPUES
    return e.codigo !== 'SIN_PERMISO'
  }
  return true
}

/** Al abrir su sección del panel. Si no llega, se queda lo que se sabía. */
export async function traerLaDemostracion(): Promise<void> {
  if (demostracion().lado === null) return
  await leer(false).catch((e: unknown) => {
    if (!(e instanceof FalloMotor)) throw e
  })
}

// ─── El ritmo ───────────────────────────────────────────────────────────────

const fijarRitmo = /* @__PURE__ */ comando('ritmoDeDemostracion', {
  ruta: 'demostracion-ritmo',
  nombre: 'demostracion.ritmo',
  arma: (ritmo: RitmoDeDemostracion) => ({ sobre: 'ritmo', cuerpo: { ritmo }, si: 'El ritmo cambió', no: 'El ritmo no cambió' }),
  luego: () => traerLaDemostracion(),
})
export const cambiarRitmo = (ritmo: RitmoDeDemostracion) =>
  pide(['ritmo', ritmo], async () => {
    await fijarRitmo(ritmo)
    return {}
  })

// ─── Reiniciar ventas ───────────────────────────────────────────────────────

/** Lo que se borraría y lo que se queda, contado en este momento, y de cuál de los dos negocios es. */
export async function porReiniciar() {
  try {
    const { datos } = await pedir<PorReiniciar>('demostracion-por-reiniciar', {})
    return { ok: true, ...datos } as const
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    return no(porQueNoLlega(e))
  }
}

type Oye = (datos: unknown) => void
const reiniciar = /* @__PURE__ */ comando('reiniciarVentas', {
  ruta: 'demostracion-reiniciar',
  nombre: 'demostracion.reiniciar',
  arma: (lado: LadoDeDemostracion, contesta: Oye) => ({ sobre: 'ventas', cuerpo: { confirmo: true, lado }, si: 'Las ventas quedaron en ceros', no: 'Las ventas no se borraron', contesta }),
  // Ni las mesas, ni las cajas, ni las comandas están como se veían.
  luego: async () => void (await Promise.allSettled([traerMesas(), traerCajas(), cocinaYa()])),
})
/** `lado`: el de las ventas que se contaron. El PIN de gerencia viaja con lo que se pide, y el servidor dice si vale. */
export const reiniciarVentas = ({ lado, pin }: { lado: LadoDeDemostracion; pin: string }) =>
  pide(['reiniciar-ventas', lado, pin], async () => ({ autorizo: 'Gerencia', borradas: await oir<VentasReiniciadas>((oye) => conPin(pin, () => reiniciar(lado, oye))) }))
