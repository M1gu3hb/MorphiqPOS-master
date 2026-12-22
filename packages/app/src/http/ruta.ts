import type { ErrorComando } from '@morphiqpos/contracts';
import type { Transaccion } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import type { DefinicionComando } from '../definicion.ts';
import { comando } from '../produccion.ts';
import { resolverSesion, type MotivoSinSesion } from '../sesion/resolver.ts';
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

/** Convierte una acción en una ruta: la sesión sale de la cookie y la clave de no repetir, de su cabecera. */
export function rutaDeComando<E extends ZodType, S>(
  definicion: DefinicionComando<Transaccion, E, S>,
): Ruta {
  return async ({ entrada, cabeceras, entorno, correlationId }) => {
    const token = leerCookie(cabeceras.get('cookie'), COOKIE_SESION);
    const sesion = await resolverSesion(token, entorno.secretoSesion);
    if (!sesion.ok) {
      return { resultado: { ok: false, error: sinSesion(sesion.motivo), correlationId } };
    }
    const clave = cabeceras.get('idempotency-key');
    return {
      resultado: await comando(definicion, {
        entrada,
        ambito: sesion.ambito,
        correlationId,
        ...(clave === null ? {} : { idempotencyKey: clave }),
      }),
    };
  };
}
