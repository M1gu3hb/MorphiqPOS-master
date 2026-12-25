import { ErrorDominio } from '@morphiqpos/contracts';
import { conTransaccion, repoIdentidad } from '@morphiqpos/data';

import { FORMA_PIN, hashearPin, huellaDelPin } from './pin.ts';

/**
 * Le pone un PIN a una persona. No se puede repetir dentro del negocio, y quien lo asegura es la base: con
 * «mirar y luego guardar», dos encargados a la vez darían el mismo.
 */
export async function asignarPin(
  datos: { readonly organizacionId: string; readonly identidadId: string; readonly pin: string },
  pimienta: string,
  ahora: Date = new Date(),
): Promise<void> {
  const { organizacionId, identidadId, pin } = datos;
  if (!FORMA_PIN.test(pin)) {
    throw new ErrorDominio('CONFIGURACION_INVALIDA', 'El PIN lleva de cuatro a ocho cifras.');
  }
  const pinHash = await hashearPin(pin, pimienta);
  const huella = huellaDelPin(pin, organizacionId, pimienta);
  try {
    await conTransaccion((tx) =>
      repoIdentidad.guardarPin(tx, { identidadId, pinHash, huella, cifrado: null, ahora }),
    );
  } catch (error) {
    if (!repoIdentidad.esPinRepetido(error)) throw error;
    throw new ErrorDominio('PIN_REPETIDO', 'Ese PIN no se puede usar. Elige otro.');
  }
}
