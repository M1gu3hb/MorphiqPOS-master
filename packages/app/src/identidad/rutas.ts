import type { Ambito } from '@morphiqpos/contracts';
import { z } from 'zod';

import { auditar } from '../auditoria.ts';
import { fallo, validar } from '../errores.ts';
import { direccionDe, esAutomatica } from '../http/cabeceras.ts';
import {
  borrarCookie,
  COOKIE_APARATO,
  COOKIE_SESION,
  escribirCookie,
  leerCookie,
} from '../http/cookies.ts';
import type { Ruta } from '../http/puerta.ts';
import { sinSesion } from '../http/ruta.ts';
import { repositorio } from '../produccion.ts';
import { cerrarSesion, resolverSesion } from '../sesion/resolver.ts';
import { elegirSucursal } from './elegir-sucursal.ts';
import { entrarConPin } from './entrar.ts';

/** Entrar, salir y saber quién está. No son acciones del envoltorio: todavía no hay sesión que revisar. */

const ANIO_SEGUNDOS = 365 * 24 * 60 * 60;

const entradaEntrar = z.object({ pin: z.string().max(64) });
const PIN_MALO = 'Ese PIN no abre. Revísalo y prueba otra vez.';

export const rutaEntrar: Ruta = async ({ entrada, cabeceras, entorno, correlationId }) => {
  const validada = validar(entradaEntrar, entrada);
  if (!validada.ok) return { resultado: { ok: false, error: validada.error, correlationId } };

  const cookies = cabeceras.get('cookie');
  const entro = await entrarConPin(
    {
      pin: validada.datos.pin,
      aparato: leerCookie(cookies, COOKIE_APARATO),
      direccion: direccionDe(cabeceras),
      correlationId,
    },
    entorno,
  );
  if (!entro.ok) {
    const error =
      entro.motivo === 'pin'
        ? ({ codigo: 'NO_AUTENTICADO', mensaje: PIN_MALO } as const)
        : { ...fallo('DEMASIADOS_INTENTOS'), datos: { esperaSegundos: entro.esperaSegundos } };
    return { resultado: { ok: false, error, correlationId } };
  }

  // Quien estaba antes en este aparato ya no está: su sesión se cierra también en el servidor.
  await cerrarSesion(leerCookie(cookies, COOKIE_SESION), entorno.secretoSesion);

  const sesion = await resolverSesion(entro.sesion, entorno.secretoSesion);
  if (!sesion.ok) {
    return { resultado: { ok: false, error: sinSesion(sesion.motivo), correlationId } };
  }
  const segura = entorno.cookiesSeguras;
  return {
    resultado: { ok: true, datos: sesion.pantalla, correlationId, reintento: false },
    cookies: [
      escribirCookie(COOKIE_SESION, entro.sesion, {
        maxEdadSegundos: entro.recordarSegundos,
        segura,
      }),
      ...(entro.aparato === null
        ? []
        : [escribirCookie(COOKIE_APARATO, entro.aparato, { maxEdadSegundos: ANIO_SEGUNDOS, segura })]),
    ],
  };
};

/** Si no se pudo anotar, sale igual: queda en los registros del servidor. */
const anotarSalida = (ambito: Ambito, correlationId: string) =>
  auditar(repositorio, null, {
    definicion: { nombre: 'sesion.salir', entidad: 'sesion' },
    ambito,
    correlationId,
    entidadId: null,
    payload: { resultado: 'ok' },
  });

/** Siempre sale bien: quien pide salir y ya estaba fuera, está fuera. */
export const rutaSalir: Ruta = async ({ cabeceras, entorno, correlationId }) => {
  const token = leerCookie(cabeceras.get('cookie'), COOKIE_SESION);
  const sesion = await resolverSesion(token, entorno.secretoSesion, new Date(), false);
  await cerrarSesion(token, entorno.secretoSesion);
  if (sesion.ok) await anotarSalida(sesion.ambito, correlationId);
  return {
    resultado: { ok: true, datos: null, correlationId, reintento: false },
    cookies: [borrarCookie(COOKIE_SESION, entorno.cookiesSeguras)],
  };
};

export const rutaSesion: Ruta = async ({ cabeceras, entorno, correlationId }) => {
  const token = leerCookie(cabeceras.get('cookie'), COOKIE_SESION);
  const sesion = await resolverSesion(
    token,
    entorno.secretoSesion,
    new Date(),
    !esAutomatica(cabeceras),
  );
  return {
    resultado: sesion.ok
      ? { ok: true, datos: sesion.pantalla, correlationId, reintento: false }
      : { ok: false, error: sinSesion(sesion.motivo), correlationId },
  };
};

/**
 * A qué sucursal pertenece este aparato, cuando es nuevo y el negocio tiene varias. Se elige una vez: con
 * su cookie, el aparato ya se reconoce después, entre quien entre.
 */
export const rutaElegirSucursal: Ruta = async ({ entrada, cabeceras, entorno, correlationId }) => {
  const validada = validar(z.object({ sucursal: z.uuid() }), entrada);
  if (!validada.ok) return { resultado: { ok: false, error: validada.error, correlationId } };
  const token = leerCookie(cabeceras.get('cookie'), COOKIE_SESION);
  const eligio = await elegirSucursal(token, validada.datos.sucursal, correlationId, entorno);
  if (!eligio.ok) return { resultado: { ...eligio, correlationId } };
  const segura = entorno.cookiesSeguras;
  return {
    resultado: { ok: true, datos: eligio.pantalla, correlationId, reintento: false },
    cookies: [
      escribirCookie(COOKIE_SESION, eligio.sesion, { maxEdadSegundos: null, segura }),
      escribirCookie(COOKIE_APARATO, eligio.aparato, { maxEdadSegundos: ANIO_SEGUNDOS, segura }),
    ],
  };
};
