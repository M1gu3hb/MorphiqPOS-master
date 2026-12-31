import { rutaActual } from '../router'
import { traerCodigos } from './codigos-del-motor'
import { FalloMotor, SIN_RESPUESTA } from './motor'
import { cartaAlDia } from './ordenes-vivas'
import { faltaElPuesto, traerPuesto } from './puesto-del-motor'
import { faltanLasReservas, traerReservas } from './reservas-del-motor'

// «PORTAL QR», «CÓDIGOS» Y «RESERVAS EN LÍNEA» CON EL MOTOR: se piden al abrirlos y de vez en cuando mientras se ven. Casi nunca cambian.

/** Cada cuánto, mientras se ven (ms). */
const CADA = 15_000
let hace = -CADA
const SUYAS: readonly string[] = ['portal-qr', 'codigos', 'reservas-en-linea']
export const tocaElPortal = (ruta: string) => (SUYAS.includes(ruta) && performance.now() - hace >= CADA) || faltaElPuesto() || faltanLasReservas()

/** Si no llegan, se sigue viendo lo de antes y se vuelven a pedir; si contestó que no, la pantalla dice por qué. */
export async function traerElPortal(ruta: string, sola: boolean): Promise<void> {
  const antes = hace
  hace = performance.now()
  try {
    // La muestra del teléfono enseña la carta de verdad.
    if (ruta === 'portal-qr') await cartaAlDia(sola)
    await traerPuesto(sola)
    if (ruta === 'codigos') await traerCodigos(sola)
    if (ruta === 'reservas-en-linea' || faltanLasReservas()) await traerReservas(sola)
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    if (e.codigo === SIN_RESPUESTA) hace = antes
  }
}

/** Al abrir la pantalla. */
export function alVerElPortal() {
  if (typeof __MOTOR__ !== 'undefined' && __MOTOR__) void traerElPortal(rutaActual(), false).catch(() => undefined)
}
