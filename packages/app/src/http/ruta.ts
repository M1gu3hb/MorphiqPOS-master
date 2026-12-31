import { createHmac } from 'node:crypto';

import type { ErrorComando } from '@morphiqpos/contracts';
import { repoLimite, type Transaccion } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import type { Autoriza, DefinicionComando } from '../definicion.ts';
import { fallo } from '../errores.ts';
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
    if (definicion.tope !== undefined) {
      const { nombre, tope } = definicion;
      const de = `tope:${ambito.organizacionId}:${ambito.empleoId}:${nombre}`;
      const clave = createHmac('sha256', entorno.pimienta).update(de).digest('hex');
      const rebasado = await repoLimite.contarIntento([{ ...tope, clave }]);
      if (rebasado !== null) {
        const datos = { esperaSegundos: rebasado.esperaSegundos };
        return { resultado: { ok: false, error: { ...fallo('DEMASIADOS_INTENTOS'), datos }, correlationId } };
      }
    }
    const clave = cabeceras.get('idempotency-key');
    const correr = async (datos: unknown, autoriza: Autoriza | null) => ({
      resultado: await comando(definicion, {
        entrada: datos,
        ambito,
        autoriza,
        correlationId,
        pimienta: entorno.pimienta,
        ...(clave === null ? {} : { idempotencyKey: clave }),
      }),
    });
    if (definicion.pideGerencia === undefined || !definicion.roles.includes(ambito.rol)) {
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
              definicion.pideGerencia === 'el_suyo',
            );
      return await correr(separada.entrada, autoriza);
    } catch (error) {
      if (!(error instanceof Rechazo)) throw error;
      return { resultado: { ok: false, error: error.error, correlationId } };
    }
  };
}
