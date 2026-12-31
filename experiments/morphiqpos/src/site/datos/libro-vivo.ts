import type { DiaDelLibro, LibroDeReservas, ReservaDelLibro, TelefonoBloqueado } from '@morphiqpos/contracts'

import { personaActual } from '../persona'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'

// EL LIBRO DE LO RESERVADO EN LÍNEA, COMO LO DICE EL SERVIDOR. El de hoy llega con cada vuelta de Mesas, junto con la lista de espera
// (datos/espera-viva.ts). Los otros días, cuántas hay en cada uno y quién no puede reservar, sólo con el libro abierto. Los nombres y los
// teléfonos viven nada más en la página abierta: no se guardan en el aparato, y al salir se van.

/** Apagadas, o si contestó que no: cada cuánto se vuelve a ver (ms). */
const MAS_ESPACIADO = 60_000
/** Lo demás del libro abierto (ms): lo que más cambia, lo de hoy y lo que espera respuesta, va en cada vuelta. */
const CADA_LO_DEMAS = 15_000

/** Qué se está viendo del libro: ese día, cuántas hay en éstos y, a quien le toca, quién no puede reservar. */
type Viendo = Readonly<{ dia: string; dias: readonly string[]; bloqueados: boolean }>
type Vivo = Readonly<{
  hoy: LibroDeReservas | null
  dias: ReadonlyMap<string, readonly ReservaDelLibro[]>
  cuentas: ReadonlyMap<string, DiaDelLibro>
  bloqueados: readonly TelefonoBloqueado[]
  /** El día que no se pudo traer. */
  noLlego: string | null
}>
const NADA: Vivo = { hoy: null, dias: new Map(), cuentas: new Map(), bloqueados: [], noLlego: null }

let vivo: Vivo = NADA
let viendo: Viendo | null = null
let pedidas = 0
let puestas = 0
let otrasPedidas = 0
/** No se pregunta antes de esta hora (reloj de la página). */
let hasta = 0
let vistoLoDemas = -CADA_LO_DEMAS

const oyen = new Set<() => void>()
export function oyeElLibro(f: () => void) {
  oyen.add(f)
  return () => void oyen.delete(f)
}
export const elLibro = () => vivo
function pon(nuevo: Partial<Vivo>) {
  const mapas = (_: string, v: unknown) => (v instanceof Map ? [...v] : v)
  const quedaria = { ...vivo, ...nuevo }
  if (JSON.stringify(quedaria, mapas) === JSON.stringify(vivo, mapas)) return
  vivo = quedaria
  oyen.forEach((f) => f())
}
const contestoQueNo = (e: unknown) => e instanceof FalloMotor && ![SIN_RESPUESTA, SERVIDOR, 'NO_AUTENTICADO'].includes(e.codigo)

/** `yaMismo`: acaba de cambiar algo aquí. Nunca truena: si no llega, lo mismo les pasa a las mesas y ahí se atiende. */
export async function traerLibro({ sola = false, yaMismo = false }: Readonly<{ sola?: boolean; yaMismo?: boolean }> = {}): Promise<void> {
  if (!yaMismo && performance.now() < hasta) return
  const de = personaActual()?.id
  const turno = ++pedidas
  const demas = yaMismo || performance.now() - vistoLoDemas >= CADA_LO_DEMAS ? traerLoDemas(sola) : undefined
  try {
    const { datos } = await pedir<LibroDeReservas>('reservas-libro', {}, { sola })
    // Ya es de otra persona, se cerró la sesión, o llegó después de uno más nuevo.
    if (!de || personaActual()?.id !== de || turno < puestas) return
    puestas = turno
    hasta = datos.estado === 'apagada' && !datos.reservas.length && !viendo ? performance.now() + MAS_ESPACIADO : 0
    pon({ hoy: datos })
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    if (contestoQueNo(e)) hasta = performance.now() + MAS_ESPACIADO
  }
  await demas
}

async function traerLoDemas(sola: boolean): Promise<void> {
  if (!viendo) return
  const { dia, dias, bloqueados } = viendo
  const de = personaActual()?.id
  const turno = ++otrasPedidas
  vistoLoDemas = performance.now()
  try {
    const [cuantas, suyo, no] = await Promise.all([
      pedir<{ dias: readonly DiaDelLibro[] }>('reservas-cuenta-dias', { dias }, { sola }),
      dia === vivo.hoy?.hoy ? null : pedir<LibroDeReservas>('reservas-libro', { dia }, { sola }),
      bloqueados ? pedir<{ bloqueados: readonly TelefonoBloqueado[] }>('reservas-bloqueados', {}, { sola }) : null,
    ])
    if (!de || personaActual()?.id !== de || turno !== otrasPedidas) return
    pon({
      cuentas: new Map(cuantas.datos.dias.map((uno) => [uno.dia, uno])),
      // Sólo el que se está viendo: los de otros días que ya se vieron pueden haber cambiado.
      dias: suyo ? new Map([[dia, suyo.datos.reservas]]) : NADA.dias,
      ...(no && { bloqueados: no.datos.bloqueados }),
      noLlego: null,
    })
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    if (personaActual()?.id === de && turno === otrasPedidas) pon({ noLlego: dia })
  }
}

/** Se abrió el libro, o cambió de día. Nulo: se cerró. */
export function verDelLibro(que: Viendo | null) {
  viendo = que
  if (que) void traerLoDemas(false)
}

/** Alguien sale, o entra otra persona. */
export function olvidarLibro() {
  puestas = pedidas + 1
  otrasPedidas++
  viendo = null
  hasta = 0
  vistoLoDemas = -CADA_LO_DEMAS
  pon(NADA)
}
