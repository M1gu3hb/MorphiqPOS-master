import type { MiReserva } from '@morphiqpos/contracts';
import { conTransaccion, repoReservasEnLinea, type Transaccion } from '@morphiqpos/data';
import { cancelaGratisHasta, cuentaHoy, estadoDe, quePuede, TOPES_RESERVA } from '@morphiqpos/domain/reservas';
import { z } from 'zod';

import { definirPublica, Negado, type ContextoPublico } from '../publico/accion.ts';
import { exigirTelefono } from '../publico/telefono.ts';
import { leerCasa, type Casa } from './casa.ts';
import { llaveDe, reservaDeLaLlave } from './llave.ts';
import { personaDe, seComprueba } from './quien.ts';

/** La reserva vista por quien la hizo: sin su teléfono y sin nada de cómo trabaja el restaurante. */

export type Guardada = repoReservasEnLinea.ReservaGuardada;
export const llaveEntrada = z.string().min(1).max(120);
const LO_QUE_ABRE = TOPES_RESERVA.llaveDias * 86_400_000;

/** Nunca publicada contesta igual que una que no existe. En pausa no se aparta nada, pero lo ya apartado se puede ver y cancelar. */
export async function exigirCasa(tx: Transaccion, { negocio, ahora }: ContextoPublico, enPausa = false): Promise<Casa> {
  const casa = await leerCasa(tx, negocio, ahora);
  if (casa.estado === 'publicada' || (enPausa && casa.estado === 'pausada')) return casa;
  throw new Negado('cerrada');
}

/** Por qué se le pide algo. Que ese teléfono ya faltó sólo se le dice a quien comprobó que es suyo. */
const loQueSeLePide = ({ proveedores }: ContextoPublico, { pide }: Guardada): MiReserva['pide'] =>
  pide.porque === 'falto' && !seComprueba(proveedores) ? { ...pide, porque: 'siempre' } : pide;

export function comoMia(ctx: ContextoPublico, casa: Casa, reserva: Guardada): MiReserva {
  const { secreto, negocio, ahora } = ctx;
  const { zona } = casa.negocio;
  const cuenta = cuentaHoy(reserva, ahora);
  const espera = ['por-pagar', 'por-contestar'].includes(estadoDe(reserva, ahora));
  const { mesa, dondeId: mesaId } = reserva;
  const puede = quePuede(reserva, cuenta, { zona, ahora, bloqueado: reserva.bloqueada, siempreSeRevisa: casa.ajustes.siempre.revisa });
  return {
    llave: llaveDe(secreto, negocio.organizacionId, reserva),
    folio: reserva.folio,
    estado: estadoDe(reserva, ahora),
    personas: reserva.personas,
    dia: reserva.dia,
    min: reserva.min,
    dura: reserva.hasta - reserva.min,
    lugar: { zona: reserva.zona ?? '', ...(reserva.laEligio && mesa !== null && mesaId !== null && { mesa, mesaId }) },
    nombre: reserva.nombre ?? '',
    pide: loQueSeLePide(ctx, reserva),
    pagado: cuenta.pagado,
    garantizada: cuenta.garantizada,
    hasta: espera ? (reserva.vence?.getTime() ?? null) : null,
    cancelaHasta: cancelaGratisHasta(reserva, zona)?.getTime() ?? null,
    // En pausa se cancela, pero no se cambia.
    puede: { ...puede, cambiar: puede.cambiar && casa.estado === 'publicada' },
    devuelto: cuenta.devuelto,
    dinero: cuenta.dinero,
  };
}

/** La de esa llave. La que ya se borró, la que pasó hace mucho, la de otra sucursal y la inventada contestan lo mismo. `leer`: o tomarla, para cambiarla. */
export async function abrir(
  tx: Transaccion,
  ctx: ContextoPublico,
  llave: string,
  leer: typeof repoReservasEnLinea.leerReserva = repoReservasEnLinea.leerReserva,
): Promise<Guardada> {
  const { organizacionId, sucursalId } = ctx.negocio;
  const cual = reservaDeLaLlave(ctx.secreto, organizacionId, llave);
  const reserva = cual === null ? null : await leer(tx, organizacionId, cual.id);
  const abre =
    reserva !== null && reserva.vuelta === cual?.vuelta && reserva.sucursalId === sucursalId && reserva.nombre !== null &&
    ctx.ahora.getTime() <= reserva.inicia.getTime() + LO_QUE_ABRE;
  if (!abre) throw new Negado('no-encontrada');
  return reserva;
}

export const mia = definirPublica({
  nombre: 'rl-mia',
  entrada: z.object({ llave: llaveEntrada }),
  ejecutar: async (ctx, { llave }): Promise<{ datos: { mia: MiReserva } }> =>
    conTransaccion(async (tx) => {
      const casa = await exigirCasa(tx, ctx, true);
      return { datos: { mia: comoMia(ctx, casa, await abrir(tx, ctx, llave)) } };
    }),
});

/** Las que tiene por delante el teléfono que comprobó ese aparato. */
export const mias = definirPublica({
  nombre: 'rl-mias',
  entrada: z.object({}),
  ejecutar: async (ctx): Promise<{ datos: { mias: readonly MiReserva[] } }> =>
    conTransaccion(async (tx) => {
      const casa = await exigirCasa(tx, ctx, true);
      const { telefono } = await exigirTelefono(tx, ctx);
      const { organizacionId, sucursalId } = ctx.negocio;
      const suyas = await repoReservasEnLinea.porVenirDe(tx, organizacionId, personaDe(ctx, telefono), ctx.ahora);
      const deAqui = suyas.filter((una) => una.sucursalId === sucursalId && una.nombre !== null);
      return { datos: { mias: deAqui.map((una) => comoMia(ctx, casa, una)) } };
    }),
});
