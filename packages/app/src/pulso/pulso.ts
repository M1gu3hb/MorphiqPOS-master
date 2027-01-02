import { createHash } from 'node:crypto';

import type { Ambito, LecturaDelPulso, PreguntaDelPulso, PulsoEnPantalla } from '@morphiqpos/contracts';
import { z } from 'zod';

import { fallo, validar } from '../errores.ts';
import { esAutomatica } from '../http/cabeceras.ts';
import { COOKIE_SESION, leerCookie } from '../http/cookies.ts';
import type { Ruta } from '../http/puerta.ts';
import { sinSesion } from '../http/ruta.ts';
import { bien } from '../http/sin-sesion.ts';
import { versionDelNegocio } from '../negocio/datos.ts';
import { conImagenes } from '../negocio/rutas.ts';
import { claseDelFallo, registrar } from '../observabilidad.ts';
import { resolverSesion } from '../sesion/resolver.ts';
import { LECTURAS, type Lectura } from './lecturas.ts';

/**
 * EL PULSO: todo lo que una pantalla abierta pregunta sola en una vuelta, en una llamada. Cada llamada enciende la función un
 * rato, conteste lo que conteste; cuatro en fila la tienen encendida más que una.
 *
 * No hay permisos nuevos: la sesión se resuelve una vez y cada lectura pasa por el mismo envoltorio que pedida sola. La versión
 * sale de lo que esa persona puede leer, después de revisar que puede. Aparte va la versión de lo que el negocio dice de sí
 * mismo, que leen todos: así cada aparato lo pide en cuanto cambia, y no cada rato.
 *
 * Sólo «sigue igual» puede salir sin pasar por el envoltorio, en la lectura que lleva marca: es para quien por su puesto la puede ver, no
 * lleva ningún dato, y cuando mucho al minuto se vuelve a pasar por él.
 */

/** Lo que cabe en una vuelta: la pantalla que más pide lleva ocho. */
export const LAS_MAS = 16;
/** Cuántas lecturas van a la vez: cada una necesita su conexión, y abrirlas también tarda. */
export const A_LA_VEZ = 2;

export const pulsoEntrada = z.strictObject({
  pide: z
    .array(
      z.strictObject({
        accion: z.string().max(60),
        cuerpo: z.record(z.string(), z.unknown()),
        version: z.string().max(60).optional(),
      }),
    )
    .max(LAS_MAS),
});

/** Cambia si cambia algo de lo que se contesta, menos la hora. */
function versionDe(datos: unknown): string {
  const sinLaHora = JSON.stringify(datos, function (this: unknown, clave: string, valor: unknown) {
    return this === datos && clave === 'ahora' ? undefined : valor;
  });
  return createHash('sha256').update(sinLaHora ?? '').digest('base64url').slice(0, 22);
}

interface DeQuien {
  readonly ambito: Ambito;
  readonly correlationId: string;
  readonly pimienta: string;
}

/** Entre la marca y la versión, en lo que guarda la pantalla. Ninguna de las dos lo lleva. */
const PUNTO = '.';

/** Si no se pudo leer va nula, y se pregunta la versión como siempre. */
async function laMarca({ marca }: Lectura, cuerpo: PreguntaDelPulso['cuerpo'], { ambito, correlationId }: DeQuien): Promise<string | null> {
  try {
    return (await marca?.(ambito, cuerpo)) ?? null;
  } catch (error) {
    const { organizacionId } = ambito;
    registrar({ nivel: 'alerta', modulo: 'pulso', correlationId, organizacionId, mensaje: `Una marca no se pudo leer. ${claseDelFallo(error)}` });
    return null;
  }
}

async function leerUna(
  { accion, cuerpo, version }: PreguntaDelPulso,
  quien: DeQuien,
  lecturas: Readonly<Record<string, Lectura>>,
): Promise<LecturaDelPulso> {
  const lectura = Object.hasOwn(lecturas, accion) ? lecturas[accion] : undefined;
  if (lectura === undefined) return { error: fallo('NO_ENCONTRADO') };
  // Primero la marca y luego la versión: si algo cambia entre una y otra, en la vuelta que sigue va otra vez.
  const marca = await laMarca(lectura, cuerpo, quien);
  if (marca !== null && version?.startsWith(marca + PUNTO)) return { igual: true };
  const conMarca = (cual: string) => (marca === null ? cual : marca + PUNTO + cual);
  const tenia = marca === null ? version : version?.slice(version.indexOf(PUNTO) + 1);
  const seguir = (): LecturaDelPulso => (marca === null ? { igual: true } : { igual: true, version: conMarca(tenia ?? '') });

  const sola = await lectura.version?.({ ...quien, entrada: cuerpo });
  if (sola?.ok === false) return { error: sola.error };
  if (sola !== undefined && sola.datos === tenia) return seguir();
  const resultado = await lectura.corre({ ...quien, entrada: cuerpo });
  if (!resultado.ok) return { error: resultado.error };
  const { datos } = resultado;
  const nueva = sola?.datos ?? versionDe(datos);
  return nueva === tenia ? seguir() : { version: conMarca(nueva), datos };
}

/** Contesta en el orden en que se pidió. */
export async function contestar(
  pide: readonly PreguntaDelPulso[],
  quien: DeQuien,
  lecturas: Readonly<Record<string, Lectura>> = LECTURAS,
): Promise<readonly LecturaDelPulso[]> {
  const van = new Array<LecturaDelPulso>(pide.length);
  const faltan = pide.entries();
  const lleva = async () => {
    for (const [lugar, pregunta] of faltan) van[lugar] = await leerUna(pregunta, quien, lecturas);
  };
  await Promise.all(Array.from({ length: A_LA_VEZ }, lleva));
  return van;
}

/** Si no se pudo saber va nula: lo demás contesta como siempre, y en la vuelta que sigue se vuelve a ver. */
async function laDelNegocio(ambito: Ambito, correlationId: string): Promise<string | null> {
  try {
    return await versionDelNegocio(ambito);
  } catch (error) {
    const { organizacionId } = ambito;
    registrar({ nivel: 'alerta', modulo: 'pulso', correlationId, organizacionId, mensaje: `La versión del negocio no se pudo leer. ${claseDelFallo(error)}` });
    return null;
  }
}

export const rutaPulso: Ruta = async ({ entrada, cabeceras, entorno, correlationId }) => {
  const token = leerCookie(cabeceras.get('cookie'), COOKIE_SESION);
  const ahora = new Date();
  const sesion = await resolverSesion(token, entorno.secretoSesion, ahora, !esAutomatica(cabeceras));
  if (!sesion.ok) return { resultado: { ok: false, error: sinSesion(sesion.motivo), correlationId } };
  const leida = validar(pulsoEntrada, entrada);
  if (!leida.ok) return { resultado: { ok: false, error: leida.error, correlationId } };
  const pide = leida.datos.pide.map(({ version, ...una }) => ({ ...una, ...(version !== undefined && { version }) }));
  const negocio = await laDelNegocio(sesion.ambito, correlationId);
  const lecturas = { ...LECTURAS, negocio: { corre: async (peticion) => conImagenes(await LECTURAS.negocio.corre(peticion), entorno) } satisfies Lectura };
  const van = await contestar(pide, { ambito: sesion.ambito, correlationId, pimienta: entorno.pimienta }, lecturas);
  return bien({ ahora: ahora.toISOString(), de: sesion.pantalla.id, negocio, van } satisfies PulsoEnPantalla, correlationId);
};
