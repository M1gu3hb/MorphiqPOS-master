import type { MesaDelComensal, NoDelPortal, SiCambio } from '@morphiqpos/contracts';
import { conTransaccion, obtenerDb, repoIdentidad, repoLimite, repoPortal } from '@morphiqpos/data';
import type { ZodType } from 'zod';

import { esCruce, SE_CRUZO } from '../cruces.ts';
import { ErrorDeEntorno, type Entorno } from '../entorno.ts';
import { fallo } from '../errores.ts';
import { direccionDe, redDe } from '../http/cabeceras.ts';
import type { Llamada, Ruta, Salida } from '../http/puerta.ts';
import { verCarta } from './carta.ts';
import { correr, type Telefono } from './correr.ts';
import { codigoEntrada, consultaEntrada, FORMA_DEL_CODIGO, gestoEntrada } from './entrada.ts';
import { hacerGesto } from './gestos.ts';
import {
  topesDeCodigosQueNoSon,
  topesDeConsultar,
  topesDeLosGestos,
  topesDeSentarse,
  topesSinLugar,
  type DeDonde,
} from './limites.ts';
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

const deDonde = ({ cabeceras, entorno }: Llamada, { organizacionId }: Telefono): DeDonde => ({
  organizacionId,
  red: redDe(direccionDe(cabeceras)),
  pimienta: entorno.pimienta,
});

type ConLugar = Telefono & { readonly huella: string };

/** El teléfono, si su cookie es de un lugar, y en qué visita está. La cookie sola no dice nada: hay que buscarla. */
async function conLugar(
  telefono: Telefono,
): Promise<{ readonly telefono: ConLugar; readonly visitaId: string } | null> {
  const { huella, organizacionId } = telefono;
  if (huella === null) return null;
  const visitaId = await repoPortal.visitaDelTelefono(obtenerDb(), organizacionId, huella);
  return visitaId === null ? null : { telefono: { ...telefono, huella }, visitaId };
}

async function elTelefono({ cabeceras, entorno, correlationId }: Llamada): Promise<Telefono> {
  return {
    organizacionId: await elNegocio(entorno),
    huella: huellaDelTelefono(cabeceras),
    correlationId,
    ahora: new Date(),
  };
}

export const rutaSentarse: Ruta = async (llamada) => {
  const { entrada, entorno, correlationId } = llamada;
  const codigo = leer(codigoEntrada, entrada)?.llave ?? '';
  const telefono = await elTelefono(llamada);
  const donde = deDonde(llamada, telefono);
  const deUnaMesa =
    FORMA_DEL_CODIGO.test(codigo) &&
    (await repoPortal.esDeUnaMesa(obtenerDb(), telefono.organizacionId, codigo));
  const { lecturas, sentados } = deUnaMesa
    ? topesDeSentarse(donde, codigo)
    : { lecturas: topesDeCodigosQueNoSon(donde), sentados: [] };
  const seFrena =
    (await siSePasa(lecturas, correlationId)) ?? (await siSePasa(sentados, correlationId));
  if (seFrena !== null) return seFrena;
  return siSeCruza(correlationId, async () => {
    let llave: string | null = null;
    try {
      const sentado = await sentarse(telefono, codigo);
      ({ llave } = sentado);
      const cookies = llave === null ? [] : [cookieDelLugar(llave, entorno.cookiesSeguras)];
      return bien(noEsta(sentado.no, sentado.mesa), correlationId, cookies);
    } finally {
      if (llave === null) await devolver(sentados);
    }
  });
};

const devolver = (topes: readonly repoLimite.Tope[]) =>
  conTransaccion((tx) => repoLimite.devolverIntento(tx, topes.map(({ clave }) => clave)));

const noEsta = (no: NoDelPortal | null, mesa: MesaDelComensal) => ({ no, mesa });

/** De quién es la consulta, ya contada. */
async function quienConsulta(
  llamada: Llamada,
): Promise<{ readonly seFrena: Salida } | { readonly suyo: Awaited<ReturnType<typeof conLugar>> }> {
  const telefono = await elTelefono(llamada);
  const donde = deDonde(llamada, telefono);
  const suyo = await conLugar(telefono);
  const topes = suyo === null ? topesSinLugar(donde) : topesDeConsultar(donde, suyo.telefono.huella);
  const seFrena = await siSePasa(topes, llamada.correlationId);
  return seFrena === null ? { suyo } : { seFrena };
}

export const rutaMesaDelComensal: Ruta = async (llamada) => {
  const { entrada, correlationId } = llamada;
  const consulta = await quienConsulta(llamada);
  if ('seFrena' in consulta) return consulta.seFrena;
  const { suyo } = consulta;
  // Sin un lugar no hay nada que buscar, y no se dice nada de ninguna mesa.
  const mesa =
    suyo === null
      ? sinLugar('cerrada')
      : await correr(suyo.telefono, (ctx) => verMesa(ctx, suyo.telefono.huella));
  return bien(soloSiCambio(mesa, leer(consultaEntrada, entrada)?.version), correlationId);
};

export const rutaCartaDelComensal: Ruta = async (llamada) => {
  const { entrada, correlationId } = llamada;
  const consulta = await quienConsulta(llamada);
  if ('seFrena' in consulta) return consulta.seFrena;
  const carta = consulta.suyo === null ? null : await verCarta(consulta.suyo.telefono);
  if (carta === null) {
    const error = { codigo: 'NO_ENCONTRADO', mensaje: 'Lee otra vez el código de tu mesa.' } as const;
    return { resultado: { ok: false, error, correlationId } };
  }
  return bien(soloSiCambio(carta, leer(consultaEntrada, entrada)?.version), correlationId);
};

export const rutaGestoDelComensal: Ruta = async (llamada) => {
  const { entrada, correlationId } = llamada;
  const llega = await elTelefono(llamada);
  const donde = deDonde(llamada, llega);
  const suyo = await conLugar(llega);
  const topes =
    suyo === null
      ? topesSinLugar(donde)
      : topesDeLosGestos(donde, suyo.telefono.huella, suyo.visitaId);
  const seFrena = await siSePasa(topes, correlationId);
  if (seFrena !== null) return seFrena;
  if (suyo === null) return bien(noEsta(null, sinLugar('cerrada')), correlationId);
  const { telefono } = suyo;
  return siSeCruza(correlationId, async () => {
    const gesto = leer(gestoEntrada, entrada);
    if (gesto === null) {
      const mesa = await correr(telefono, (ctx) => verMesa(ctx, telefono.huella));
      return bien(noEsta('datos', mesa), correlationId);
    }
    return bien(await hacerGesto(telefono, gesto), correlationId);
  });
};
