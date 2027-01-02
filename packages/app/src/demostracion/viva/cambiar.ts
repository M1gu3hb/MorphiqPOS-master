import { createHmac } from 'node:crypto';

import { ROLES, type CambioDeDemostracion } from '@morphiqpos/contracts';
import { obtenerDb, repoDemostracion, repoIgualar, repoPareja, repoSesion } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../../definicion.ts';
import { Rechazo } from '../../fallos.ts';
import type { Ruta } from '../../http/puerta.ts';
import { COOKIE_SESION, escribirCookie, leerCookie } from '../../http/cookies.ts';
import { rutaDeComando } from '../../http/ruta.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import { politicaDeSesion } from '../../sesion/politica.ts';
import { resolverSesion } from '../../sesion/resolver.ts';
import { firmarSesion, verificarSesion, type CargaSesion } from '../../sesion/token.ts';
import { apartarLaPareja, yaVendeDeVerdad } from './candado.ts';

/**
 * Prender o apagar el modo automático: pasar de un negocio de la demostración a su pareja. Primero la pareja queda igual al que
 * se deja, sin tocar lo vendido en ninguno de los dos; luego la misma persona sigue allá, en el mismo aparato y sin su PIN.
 */

interface Paso {
  /** La sesión que se cierra y la que se abre. */
  readonly sid: string;
  readonly siguiente: string;
}

const cambiarDeNegocio = (paso: Paso | null) =>
  definirComando({
    nombre: 'demostracion.cambiar',
    entidad: 'demostracion',
    escribe: true,
    roles: ROLES,
    // Lee y compara los dos negocios completos.
    tope: { intentos: 20, ventanaSegundos: 60 },
    entrada: z.object({ a: z.enum(['viva', 'mano']) }),
    ejecutar: async (ctx: Contexto, { a: lado }): Promise<CambioDeDemostracion> => {
      const { tx, ambito, ahora } = ctx;
      const { organizacionId: de } = ambito;
      // La marcha es de los dos: ni una vuelta, ni otro cambio, ni quitar la marca se cruzan con éste.
      const { esViva, parejaId: a } = await apartarLaPareja(ctx);
      if (paso === null) throw new Rechazo('NO_AUTENTICADO', null);
      const yaEsta = esViva === (lado === 'viva');
      ctx.auditar({ entidadId: de, payload: { lado, yaEsta } });
      if (yaEsta) return { lado };
      // Igualar escribe encima de los ajustes, la carta y el equipo: ni eso ni la fecha anotada se pueden perder así.
      if (await repoDemostracion.vendeDeVerdad(tx, [de, a], true)) throw yaVendeDeVerdad();

      await repoSesion.apartarSesion(tx, paso.sid);
      await repoIgualar.igualar(tx, { de, a });
      await repoPareja.dejarUnSoloPin(tx, { de, a });
      const { terminalId } = ambito;
      const aparatoDeAlla = terminalId === null ? null : await repoPareja.llevarAparato(tx, { terminalId, de, a, ahora });
      await repoSesion.relevarSesion(tx, {
        sid: paso.sid,
        siguiente: paso.siguiente,
        organizacionId: a,
        empleoId: repoIgualar.hermanoEn(de, a)(ambito.empleoId),
        terminalId: aparatoDeAlla,
        ahora,
      });
      return { lado };
    },
  });

/** Sale de la sesión que se deja: si la respuesta se perdió en el camino, pedirlo otra vez encuentra la misma. */
const laQueSigue = (sid: string, secreto: string): string =>
  createHmac('sha256', secreto).update(`pareja:${sid}`).digest('hex').slice(0, 32);

/** La sesión nueva ya firmada, si el cambio se hizo. Dura lo que le quedaba a la otra. */
async function firmarLaSiguiente(carga: CargaSesion, secreto: string): Promise<string | null> {
  const sid = laQueSigue(carga.sid, secreto);
  const suya = await repoSesion.deQuienEs(obtenerDb(), sid);
  return suya && firmarSesion({ sid, ...suya, exp: carga.exp }, secreto);
}

export const rutaCambiarDeNegocio: Ruta = async (llamada) => {
  const { cabeceras, entorno, correlationId } = llamada;
  const { secretoSesion: secreto, cookiesSeguras: segura } = entorno;
  const token = leerCookie(cabeceras.get('cookie'), COOKIE_SESION);
  const verificada = verificarSesion(token, secreto, new Date());
  if (!verificada.ok) return rutaDeComando(cambiarDeNegocio(null))(llamada);

  const { carga } = verificada;
  const salida = await rutaDeComando(cambiarDeNegocio({ sid: carga.sid, siguiente: laQueSigue(carga.sid, secreto) }))(llamada);
  if (!salida.resultado.ok && salida.resultado.error.codigo !== 'NO_AUTENTICADO') return salida;
  const nueva = await firmarLaSiguiente(carga, secreto);
  const sesion = await resolverSesion(nueva ?? token, secreto);
  if (!sesion.ok) return salida;

  const { cookieRecordada, topeSegundos } = politicaDeSesion(sesion.ambito.rol);
  const maxEdadSegundos = cookieRecordada ? topeSegundos : null;
  return {
    resultado: { ok: true, datos: sesion.pantalla, correlationId, reintento: false },
    ...(nueva !== null && { cookies: [escribirCookie(COOKIE_SESION, nueva, { maxEdadSegundos, segura })] }),
  };
};
