import { conTransaccion, repoReservasEnLinea, repoReservasPagos } from '@morphiqpos/data';
import { cuentaDe } from '@morphiqpos/domain/reservas';
import { z } from 'zod';

import { claseDelFallo, registrar } from '../observabilidad.ts';
import { definirPublica, enTransaccion, Negado, respetar, type ContextoPublico } from '../publico/accion.ts';
import type { Cobrador, CobroPorAbrir } from '../publico/cobrador.ts';
import { ponerAlCorriente } from './dinero.ts';
import { abrir, comoMia, exigirCasa, llaveEntrada } from './mia.ts';

/**
 * Abre la página del proveedor para dejar el anticipo. El monto lo pone el servidor, y regresar de esa página no confirma
 * nada: sólo el aviso del proveedor.
 */

const LO_QUE_SE_ESPERA = 8_000;
/** Cada vez que se pide se le habla al proveedor. */
const POR_RESERVA = { intentos: 20, ventanaSegundos: 3_600 };

type SinSenal = Omit<CobroPorAbrir, 'senal'>;
interface PorAbrir {
  readonly cobro: SinSenal;
  /** Los que ya no: se cierran con el proveedor antes de abrir éste. */
  readonly otros: readonly repoReservasPagos.PagoGuardado[];
}

/** Escribe el cobro que se va a abrir, o toma el que ya estaba abierto. Todavía no habla con el proveedor. */
const preparar = (ctx: ContextoPublico, llave: string, pedidoCon: 'tarjeta' | 'transferencia'): Promise<PorAbrir> =>
  enTransaccion(async (tx) => {
    const { negocio, ahora, origen, enlace } = ctx;
    const { organizacionId } = negocio;
    const casa = await exigirCasa(tx, ctx, true);
    const reserva = await abrir(tx, ctx, llave, repoReservasEnLinea.tomarReserva);
    const { pide, pagos, vence, folio } = reserva;
    if (!comoMia(ctx, casa, reserva).puede.pagar || pide.cobro === 'nada' || vence === null) throw new Negado('ya-no-se-puede');
    const con = pide.cobro === 'garantia' ? 'tarjeta' : pedidoCon;
    const centavos = pide.total - cuentaDe(pide, pagos).neto;
    const ya = pagos.find((uno) => uno.estado === 'abierto' && uno.con === con);
    // También los que ya se habían cerrado aquí: si el proveedor no contestó entonces, se le vuelve a pedir.
    const otros = pagos.filter((uno) => uno !== ya && (uno.estado === 'abierto' || uno.estado === 'cerrado'));
    for (const { id } of otros) await repoReservasPagos.ponerPago(tx, organizacionId, id, { estado: 'cerrado', ahora });
    const referencia = ya?.id ?? (await repoReservasPagos.abrirPago(tx, organizacionId, { reservaId: reserva.id, tipo: pide.cobro, con, centavos, ahora }));
    const cobro: SinSenal = { referencia, centavos: ya?.pedido ?? centavos, con, tipo: pide.cobro, concepto: `${negocio.nombre} · reserva ${folio}`, regresaA: `${origen}/r/${enlace}`, vence };
    return { cobro, otros };
  });

/** Sólo por https y sólo a su casa. */
function exigirSuPagina({ dominio }: Cobrador, url: string): string {
  const { protocol, hostname } = new URL(url);
  if (protocol === 'https:' && (hostname === dominio || hostname.endsWith(`.${dominio}`))) return url;
  throw new Error('El proveedor contestó una dirección que no es suya.');
}

async function abrirConEl(cobrador: Cobrador, { cobro, otros }: PorAbrir): Promise<{ readonly url: string; readonly suyo: string }> {
  for (const { id: referencia, suyo } of otros) await cobrador.cierra({ referencia, suyo, senal: AbortSignal.timeout(LO_QUE_SE_ESPERA) });
  const { url, suyo } = await cobrador.abre({ ...cobro, senal: AbortSignal.timeout(LO_QUE_SE_ESPERA) });
  return { url: exigirSuPagina(cobrador, url), suyo };
}

export const pagar = definirPublica({
  nombre: 'rl-pagar',
  entrada: z.object({ llave: llaveEntrada, con: z.enum(['tarjeta', 'transferencia']) }),
  ejecutar: async (ctx, { llave, con }): Promise<{ datos: { url: string } }> => {
    const { proveedores, negocio, correlationId, ahora } = ctx;
    const { organizacionId } = negocio;
    const { cobrar } = proveedores;
    if (cobrar === null) throw new Negado('ya-no-se-puede');
    const { id } = await conTransaccion((tx) => abrir(tx, ctx, llave));
    await respetar(ctx, [{ de: `pagar:${id}`, ...POR_RESERVA }]);
    const porAbrir = await preparar(ctx, llave, con);
    try {
      const { url, suyo } = await abrirConEl(cobrar, porAbrir);
      await enTransaccion((tx) => repoReservasPagos.anotarSuyo(tx, organizacionId, porAbrir.cobro.referencia, suyo));
      // Su aviso pudo llegar antes que su respuesta.
      await ponerAlCorriente(cobrar, { organizacionId, correlationId, ahora });
      return { datos: { url } };
    } catch (error) {
      registrar({ nivel: 'alerta', modulo: 'reservas', correlationId, organizacionId, mensaje: `no se abrió un cobro. ${claseDelFallo(error)}` });
      throw new Negado('pago');
    }
  },
});
