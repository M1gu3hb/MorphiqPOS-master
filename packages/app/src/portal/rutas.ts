import type { MesaDelComensal, NoDelPortal, RespuestaDeLaMesa, SiCambio } from '@morphiqpos/contracts';
import { conTransaccion, obtenerDb, repoLimite, repoPortal } from '@morphiqpos/data';

import { direccionDe, redDe } from '../http/cabeceras.ts';
import type { Llamada, Ruta, Salida } from '../http/puerta.ts';
import { bien, elNegocio, leer, siSeCruza, siSePasa } from '../http/sin-sesion.ts';
import { verCarta, vistaDe } from './carta.ts';
import { ajustesDelPortal, correr, type Telefono } from './correr.ts';
import { codigoEntrada, consultaDeMesaEntrada, consultaEntrada, FORMA_DEL_CODIGO, gestoEntrada } from './entrada.ts';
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
  const ahora = new Date().toISOString();
  const consulta = await quienConsulta(llamada);
  if ('seFrena' in consulta) return consulta.seFrena;
  const { suyo } = consulta;
  const tiene = leer(consultaDeMesaEntrada, entrada);
  // Sin un lugar no hay nada que buscar, y no se dice nada de ninguna mesa.
  const leida =
    suyo === null
      ? null
      : await correr(suyo.telefono, async (ctx) => {
          const ajustes = await ajustesDelPortal(ctx);
          const mesa = await verMesa(ctx, suyo.telefono.huella, ajustes);
          return { mesa, vista: tiene?.vista === undefined ? null : await vistaDe(ctx, ajustes) };
        });
  const mesa = leida?.mesa ?? sinLugar('cerrada');
  // Cambió cómo se ve o lo que lleva: la carta va de una vez, sin que tenga que volver a preguntar.
  const vista = leida?.vista ?? null;
  const conCarta = suyo !== null && (tiene?.carta !== undefined || (vista !== null && vista !== tiene?.vista));
  const carta = conCarta ? await verCarta(suyo.telefono, vista) : null;
  const contesta: RespuestaDeLaMesa = {
    ...soloSiCambio(mesa, tiene?.version),
    ahora,
    ...(carta !== null && { carta: soloSiCambio(carta, tiene?.carta ?? undefined) }),
  };
  return bien(contesta, correlationId);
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
