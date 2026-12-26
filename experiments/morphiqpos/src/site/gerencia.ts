import { pedirAutorizacion } from '~/ui/autorizar'

import { MOTOR } from './datos/encendido'
import { conPin, esDeGesto, NoSePudo } from './datos/gesto'
import { personaActual } from './persona'

// CON EL MOTOR, quién puede hacer algo lo decide el servidor: el PIN de gerencia viaja con lo que se pide, y contesta si
// vale. La pantalla saca la hoja a quien sabe que lo va a necesitar, y también si creyó que no hacía falta y el servidor dice que sí.

/** `de`: quién lo autoriza, si no es gerencia (reabrir un corte y las reglas del dinero son de la administración). */
type Asunto = Omit<Parameters<typeof pedirAutorizacion>[0], 'intenta' | 'siempre'>

/**
 * Hace `hacer` (una acción de site/sesion.ts), con el PIN de gerencia si hace falta. `false`: se cerró la hoja sin hacerlo.
 * `libre`: a su puesto no se le pide. Si no se pudo, lanza lo mismo que la acción. Si al contestar ya está otra persona, también
 * `false`: lo hecho queda hecho, pero ni el aviso ni su «Deshacer» son de ella.
 */
export async function conGerencia(asunto: Asunto, libre: boolean, hacer: () => unknown): Promise<boolean> {
  const de = personaActual()?.id
  const siguesTu = () => personaActual()?.id === de
  if (libre) {
    try {
      await hacer()
      return siguesTu()
    } catch (e) {
      if (esDeGesto(e) && !siguesTu()) return false
      if (!(e instanceof NoSePudo && e.regla === 'PIN_DE_GERENCIA_REQUERIDO')) throw e
    }
  }
  const firma = await pedirAutorizacion({
    ...asunto,
    siempre: true,
    intenta: async (pin) => {
      try {
        await conPin(pin, hacer)
        return { ok: true, autorizo: 'Gerencia' }
      } catch (e) {
        // Se queda escrito en la hoja. Otro intento es el mismo gesto: si aquél sí había pasado, no se hace otra vez.
        if (esDeGesto(e)) return { ok: false, porque: e.detalle }
        throw e
      }
    },
  })
  return firma !== null && siguesTu()
}

/**
 * Lo que baja una cuenta (cancelar, regalar, descontar), igual con el motor que sin él. Devuelve quién lo autorizó, o `null` si se cerró
 * la hoja. `libre`: a su puesto no se le pide el PIN.
 */
export async function siAutoriza(asunto: Asunto, hacer: (autorizo: string) => unknown, libre = personaActual()?.rol === 'duena'): Promise<string | null> {
  if (MOTOR) return (await conGerencia(asunto, libre, () => hacer(''))) ? (libre ? (personaActual()?.corto ?? '') : 'gerencia') : null
  const g = await pedirAutorizacion(asunto)
  if (g) hacer(g.corto)
  return g?.corto ?? null
}
