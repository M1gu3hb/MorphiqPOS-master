import type { MesaDelComensal, NoDelPortal, SiCambio } from '@morphiqpos/contracts';
import { obtenerDb, repoIdentidad, repoLimite } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import { esCruce, SE_CRUZO } from '../cruces.ts';
import { ErrorDeEntorno, type Entorno } from '../entorno.ts';
import { fallo } from '../errores.ts';
import { direccionDe, redDe } from '../http/cabeceras.ts';
import type { Llamada, Ruta, Salida } from '../http/puerta.ts';
import { verCarta } from './carta.ts';
import { correr, type Telefono } from './correr.ts';
import { codigoEntrada, consultaEntrada, gestoEntrada } from './entrada.ts';
import { hacerGesto } from './gestos.ts';
import { topesDeLosGestos, topesDeSentarse } from './limites.ts';
import { cookieDelLugar, huellaDelTelefono } from './llave.ts';
import { sinLugar, verMesa } from './mesa.ts';
import { sentarse } from './sentarse.ts';

/**
 * Las cuatro cosas que se pueden pedir sin PIN. Aquí no hay sesión: el negocio sale de la configuración del servidor, la mesa
 * del código impreso y la persona de la cookie de su lugar. Lo demás que mande el teléfono no se lee.
 */

async function elNegocio({ organizacion }: Entorno): Promise<string> {
  const organizacionId = await repoIdentidad.negocioPorSlug(obtenerDb(), organizacion);
  if (organizacionId === null) {
    throw new ErrorDeEntorno('ORGANIZACION no es un restaurante activo de esta base.');
  }
  return organizacionId;
}

const bien = (datos: unknown, correlationId: string, cookies: readonly string[] = []): Salida => ({
  resultado: { ok: true, datos, correlationId, reintento: false },
  cookies,
});

/** Lo que mandó, si está bien escrito. */
function leer<T>(esquema: ZodType<T>, entrada: unknown): T | null {
  const leido = esquema.safeParse(entrada);
  return leido.success ? leido.data : null;
}

/** Cuenta el intento. Si se pasó, contesta cuánto esperar. */
async function siSePasa(
  topes: readonly repoLimite.Tope[],
  correlationId: string,
): Promise<Salida | null> {
  const rebasado = await repoLimite.contarIntento(topes);
  if (rebasado === null) return null;
  const { esperaSegundos } = rebasado;
  const error = { ...fallo('DEMASIADOS_INTENTOS'), datos: { esperaSegundos } };
  return { resultado: { ok: false, error, correlationId } };
}

/** Si tres veces se cruzó con otro, no se hizo nada: que lo vuelva a mandar con la misma clave. */
async function siSeCruza(correlationId: string, hacer: () => Promise<Salida>): Promise<Salida> {
  try {
    return await hacer();
  } catch (error) {
    if (!esCruce(error)) throw error;
    const cruce = { codigo: 'CONFLICTO_ESTADO', mensaje: SE_CRUZO } as const;
    return { resultado: { ok: false, error: cruce, correlationId } };
  }
}

const soloSiCambio = <T extends { readonly version: number }>(
  datos: T,
  tiene: number | undefined,
): SiCambio<T> => (datos.version === tiene ? { igual: true } : datos);

type ConLugar = Telefono & { readonly huella: string };

const conLugar = (telefono: Telefono): telefono is ConLugar => telefono.huella !== null;

async function elTelefono({ cabeceras, entorno, correlationId }: Llamada): Promise<Telefono> {
  return {
    organizacionId: await elNegocio(entorno),
    huella: huellaDelTelefono(cabeceras),
    correlationId,
    ahora: new Date(),
  };
}

export const rutaSentarse: Ruta = async (llamada) => {
  const { entrada, cabeceras, entorno, correlationId } = llamada;
  const codigo = leer(codigoEntrada, entrada)?.llave ?? '';
  const telefono = await elTelefono(llamada);
  const donde = { organizacionId: telefono.organizacionId, red: redDe(direccionDe(cabeceras)) };
  const topes = topesDeSentarse(donde, codigo, entorno.pimienta);
  const seFrena = await siSePasa(topes, correlationId);
  if (seFrena !== null) return seFrena;
  return siSeCruza(correlationId, async () => {
    const { llave, no, mesa } = await sentarse(telefono, codigo);
    const cookies = llave === null ? [] : [cookieDelLugar(llave, entorno.cookiesSeguras)];
    return bien({ no, mesa }, correlationId, cookies);
  });
};

const noEsta = (no: NoDelPortal | null, mesa: MesaDelComensal) => ({ no, mesa });

export const rutaMesaDelComensal: Ruta = async (llamada) => {
  const { entrada, correlationId } = llamada;
  const telefono = await elTelefono(llamada);
  // Sin un lugar no hay nada que buscar, y no se dice nada de ninguna mesa.
  const mesa = conLugar(telefono)
    ? await correr(telefono, (ctx) => verMesa(ctx, telefono.huella))
    : sinLugar('cerrada');
  return bien(soloSiCambio(mesa, leer(consultaEntrada, entrada)?.version), correlationId);
};

export const rutaCartaDelComensal: Ruta = async (llamada) => {
  const { entrada, correlationId } = llamada;
  const telefono = await elTelefono(llamada);
  const carta = conLugar(telefono) ? await verCarta(telefono) : null;
  if (carta === null) {
    const error = { codigo: 'NO_ENCONTRADO', mensaje: 'Lee otra vez el código de tu mesa.' } as const;
    return { resultado: { ok: false, error, correlationId } };
  }
  return bien(soloSiCambio(carta, leer(consultaEntrada, entrada)?.version), correlationId);
};

export const rutaGestoDelComensal: Ruta = async (llamada) => {
  const { entrada, cabeceras, entorno, correlationId } = llamada;
  const telefono = await elTelefono(llamada);
  if (!conLugar(telefono)) return bien(noEsta(null, sinLugar('cerrada')), correlationId);
  const donde = { organizacionId: telefono.organizacionId, red: redDe(direccionDe(cabeceras)) };
  const topes = topesDeLosGestos(donde, telefono.huella, entorno.pimienta);
  const seFrena = await siSePasa(topes, correlationId);
  if (seFrena !== null) return seFrena;
  return siSeCruza(correlationId, async () => {
    const gesto = leer(gestoEntrada, entrada);
    if (gesto === null) {
      const mesa = await correr(telefono, (ctx) => verMesa(ctx, telefono.huella));
      return bien(noEsta('datos', mesa), correlationId);
    }
    return bien(await hacerGesto(telefono, gesto), correlationId);
  });
};
