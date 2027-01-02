import type { LadoDeDemostracion, SesionEnPantalla } from '@morphiqpos/contracts'

import { relevar } from '../persona'
import { avisarALasOtras, enFila } from './acceso-servidor'
import { olvidarCajas } from './cajas-vivas'
import { olvidarCocina } from './cocina-viva'
import { no, porQueNoLlega, type Salio } from './contesta'
import { olvidarEspejo } from './espejo'
import { cobroPorSaberse, estado } from './estado'
import { olvidarFrecuentes } from './frecuentes-vivos'
import { claveNueva } from './intentos'
import { demostracion, ponerDemostracion } from './lado'
import { ponerLugar } from './lugar'
import { olvidarSalon } from './mesas-vivas'
import { FalloMotor, pedir, SERVIDOR, SIN_RESPUESTA } from './motor'
import { hayPorGuardar, olvidarOrdenes } from './ordenes-vivas'
import { personaDeSesion } from './puestos'

// PASAR AL OTRO NEGOCIO DE LA DEMOSTRACIÓN. El servidor lo deja igual al que se deja y cambia la sesión, sin volver a pedir el PIN. Aquí las
// mesas, la carta y las cuentas son otras, con otros ids: se olvida todo lo que la pestaña recordaba y la pantalla vuelve a empezar.

/** Lo de este negocio que todavía no llega al servidor: con la otra sesión ya no se podría guardar. */
function loQueFalta(): string | null {
  if (hayPorGuardar()) return 'Todavía se está guardando una orden. Inténtalo en un momento.'
  const enTerminal = Object.keys(estado.enTerminal ?? {}).some((n) => cobroPorSaberse(estado, Number(n)))
  return enTerminal ? 'Hay un cobro con tarjeta sin resolver. Di primero si pasó.' : null
}

/** La sesión ya es del otro negocio, lo haya cambiado esta pestaña u otra del mismo aparato. */
export function empezarEnElOtro(sesion: SesionEnPantalla, deNuevo: () => void = () => location.reload()) {
  const persona = personaDeSesion(sesion)
  ponerDemostracion({ cambiando: true })
  olvidarEspejo()
  olvidarOrdenes()
  olvidarSalon()
  olvidarCajas()
  olvidarCocina()
  olvidarFrecuentes()
  ponerLugar(sesion)
  if (persona) relevar(persona)
  deNuevo()
}

/** Si la respuesta se perdió, el servidor encuentra que ya se hizo y contesta lo mismo. */
async function pedirElOtro(a: LadoDeDemostracion): Promise<SesionEnPantalla> {
  const clave = claveNueva()
  const una = async () => (await pedir<SesionEnPantalla>('demostracion-cambiar', { a }, { clave })).datos
  try {
    return await una()
  } catch (e) {
    if (!(e instanceof FalloMotor) || !e.salio || ![SIN_RESPUESTA, SERVIDOR].includes(e.codigo)) throw e
    return una()
  }
}

export async function pasarAlOtro(a: LadoDeDemostracion, deNuevo?: () => void): Promise<Salio> {
  if (demostracion().cambiando) return no('Ya está cambiando.')
  const falta = loQueFalta()
  if (falta) return no(falta)
  ponerDemostracion({ cambiando: true })
  try {
    const sesion = await enFila(() => pedirElOtro(a))
    avisarALasOtras()
    empezarEnElOtro(sesion, deNuevo)
    return { ok: true }
  } catch (e) {
    ponerDemostracion({ cambiando: false })
    if (!(e instanceof FalloMotor)) throw e
    return no(porQueNoLlega(e))
  }
}
