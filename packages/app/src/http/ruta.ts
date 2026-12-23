import type { ErrorComando } from '@morphiqpos/contracts';
import type { Transaccion } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import type { Autoriza, DefinicionComando } from '../definicion.ts';
import { Rechazo } from '../fallos.ts';
import { quienAutoriza, separarElPin } from '../identidad/gerencia.ts';
import { comando } from '../produccion.ts';
import { resolverSesion, type MotivoSinSesion } from '../sesion/resolver.ts';
import { direccionDe, esAutomatica } from './cabeceras.ts';
import { COOKIE_SESION, leerCookie } from './cookies.ts';
import type { Ruta } from './puerta.ts';

const SIN_SESION: Readonly<Record<MotivoSinSesion, string>> = {
  ausente: 'Entra con tu PIN para continuar.',
  invalida: 'Tu sesión no sirve. Vuelve a entrar.',
  expirada: 'La sesión terminó. Vuelve a entrar.',
  revocada: 'Tu acceso cambió. Vuelve a entrar; si no puedes, pide ayuda a un encargado.',
};

/** Siempre 401: con cualquiera de los motivos, lo que toca es volver al PIN. */
export function sinSesion(motivo: MotivoSinSesion): ErrorComando {
  return { codigo: 'NO_AUTENTICADO', mensaje: SIN_SESION[motivo] };
}

/**
 * Convierte una acción en una ruta: la sesión sale de la cookie y la clave de no repetir, de su cabecera.
 *
 * El PIN de gerencia se comprueba antes y fuera de la acción, y sólo si el puesto puede pedirla: quien no
 * puede no la usa para probar PIN.
 */
export function rutaDeComando<E extends ZodType, S>(
  definicion: DefinicionComando<Transaccion, E, S>,
): Ruta {
  return async ({ entrada, cabeceras, entorno, correlationId }) => {
    const token = leerCookie(cabeceras.get('cookie'), COOKIE_SESION);
    const sesion = await resolverSesion(
      token,
      entorno.secretoSesion,
      new Date(),
      !esAutomatica(cabeceras),
    );
    if (!sesion.ok) {
      return { resultado: { ok: false, error: sinSesion(sesion.motivo), correlationId } };
    }
    const { ambito } = sesion;
    const clave = cabeceras.get('idempotency-key');
    const correr = async (datos: unknown, autoriza: Autoriza | null) => ({
      resultado: await comando(definicion, {
        entrada: datos,
        ambito,
        autoriza,
        correlationId,
        ...(clave === null ? {} : { idempotencyKey: clave }),
      }),
    });
    if (definicion.pideGerencia !== true || !definicion.roles.includes(ambito.rol)) {
      return correr(entrada, null);
    }
    try {
      const separada = separarElPin(entrada);
      const autoriza =
        separada.pin === null
          ? null
          : await quienAutoriza(
              separada.pin,
              { ambito, direccion: direccionDe(cabeceras), correlationId },
              entorno.pimienta,
            );
      return await correr(separada.entrada, autoriza);
    } catch (error) {
      if (!(error instanceof Rechazo)) throw error;
      return { resultado: { ok: false, error: error.error, correlationId } };
    }
  };
}
