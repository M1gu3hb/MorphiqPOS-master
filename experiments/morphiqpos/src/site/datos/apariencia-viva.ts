import type { AparienciaDelNegocio, CambiosDelNegocio, NegocioEnPantalla } from '@morphiqpos/contracts'

import { personaActual } from '../persona'
import { comoElNegocio, comoSeVe, DEL_NEGOCIO, FABRICA, ponLoDelNegocio, type ClaveDelNegocio, type DelNegocio } from '../prefs'
import type { Contesto } from '../se-guarda'
import { comando } from './comandos/comando'
import { esDeGesto, NoSePudo } from './gesto'
import { alOlvidar, cuandoLlegueLaApariencia } from './lugar'
import { FalloMotor, pedir, SIN_RESPUESTA } from './motor'

// APARIENCIA, GUARDADA EN EL MOTOR: la luz, el color, el vidrio, los números y la animación son del negocio y se ven en todos sus aparatos.
// Llega con lo que el negocio dice de sí mismo (datos/lugar.ts), al entrar y en cuanto el pulso dice que cambió: aquí no se pregunta nada más. Este
// aparato lo recuerda para pintarse igual desde el primer cuadro (assets/head.js), y lo que se cambió a mano en él se queda aparte.
//
// En la pantalla cambia al tocar; aquí se manda sólo lo que quedó distinto, junto. Así, dos personas cambian cosas distintas sin pisarse.

/** Lo que se toca seguido va en un solo envío (ms). */
const JUNTA = 600

type Entera = Required<DelNegocio>
/** Lo último que dijo el servidor. */
let base: Entera | null = null
/** Lo que se cambió aquí y el servidor todavía no tiene. */
const tocadas = new Set<ClaveDelNegocio>()
let turno = 0

const igual = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function poner(son: AparienciaDelNegocio | undefined) {
  // Lo que se está cambiando aquí se queda encima de lo que llega: lo que cambió otra persona se ve, y no se le regresa.
  const ahora = comoElNegocio()
  const mio: DelNegocio = Object.fromEntries([...tocadas].map((k) => [k, ahora[k]]))
  base = comoSeVe((son ?? {}) as DelNegocio)
  ponLoDelNegocio({ ...base, ...mio })
}
/** Se deja de cambiar: se ve lo que de verdad hay. */
function comoEstaba() {
  turno++
  tocadas.clear()
  if (base) ponLoDelNegocio(base)
}

const preguntar = async () => poner((await pedir<NegocioEnPantalla>('negocio', {})).datos.apariencia)
const fijar = /* @__PURE__ */ comando('guardarApariencia', {
  ruta: 'guardar-negocio',
  nombre: 'negocio.guardar',
  arma: (apariencia: NonNullable<CambiosDelNegocio['apariencia']>) => ({
    sobre: 'apariencia',
    cuerpo: { apariencia } satisfies CambiosDelNegocio,
    si: 'La apariencia se guardó',
    no: 'La apariencia no se guardó',
    contesta: (datos) => poner((datos as NegocioEnPantalla).apariencia),
  }),
  luego: () => preguntar(),
})

const quien = () => personaActual()?.id
const SIN_RED: Contesto = { como: 'no', titulo: 'No se guardó', detalle: 'No hay conexión. Inténtalo cuando vuelva.' }
/** Ya se ve; se guarda en cuanto se deja de tocar. `null`: después se cambió otra cosa y va con ésa. */
async function guardar(claves: readonly ClaveDelNegocio[]): Promise<Contesto | null> {
  const [mio, de] = [++turno, quien()]
  claves.forEach((k) => tocadas.add(k))
  await new Promise<void>((listo) => window.setTimeout(listo, JUNTA))
  if (mio !== turno || de !== quien()) return null
  try {
    if (!base) await preguntar()
    const ahora = comoElNegocio()
    const van = DEL_NEGOCIO.filter((k) => tocadas.has(k) && !igual(base![k], ahora[k]))
    if (van.length) await fijar(Object.fromEntries(van.map((k) => [k, igual(ahora[k], FABRICA[k]) ? null : ahora[k]])))
  } catch (e) {
    if (mio !== turno) return null
    // Sin red se queda como se dejó, para «Reintentar». Si dijo que no, se ve lo que de verdad hay, y por qué.
    if ((e instanceof NoSePudo || e instanceof FalloMotor) && e.codigo === SIN_RESPUESTA) return SIN_RED
    comoEstaba()
    if (!esDeGesto(e)) throw e
    return { como: 'no', titulo: e.titulo, detalle: e.detalle }
  }
  if (mio !== turno) return null
  comoEstaba()
  return { como: 'si' }
}

/** Sin el motor es `null`, y nada de esto queda en el armado. */
export const aparienciaDelMotor =
  typeof __MOTOR__ !== 'undefined' && __MOTOR__
    ? {
        guardar,
        /** Una vez, al abrir la página. Lo que alguien dejó sin guardar no se queda pintado, ni sale con la sesión de otro. */
        preparar() {
          cuandoLlegueLaApariencia(poner)
          alOlvidar(comoEstaba)
        },
      }
    : null
