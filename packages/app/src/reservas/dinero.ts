import { conTransaccion, repoReservasEnLinea, repoReservasPagos, type Transaccion } from '@morphiqpos/data';
import { cuentaDe, estadoDe, lugaresQueQuedan, trasElAviso, trasMoverlo, type Queda } from '@morphiqpos/domain/reservas';

import { claseDelFallo, registrar } from '../observabilidad.ts';
import { anotar, enTransaccion } from '../publico/accion.ts';
import type { Cobrador } from '../publico/cobrador.ts';
import { leerCasa, leerOcupado, leerPlano, mesaLibre, type Casa } from './casa.ts';

/**
 * El dinero de una reserva. Se guarda qué falta mover, se suelta la transacción y hasta entonces se habla con el proveedor:
 * mientras él contesta nadie espera, y si algo se corta queda escrito qué falta. Sólo su aviso confirma una reserva.
 */

const LO_QUE_SE_ESPERA = 8_000;

interface DeQuien {
  readonly organizacionId: string;
  readonly correlationId: string;
  readonly ahora: Date;
}
type Reserva = repoReservasEnLinea.ReservaGuardada;

const rastro = (tx: Transaccion, { organizacionId, correlationId }: DeQuien, reserva: Pick<Reserva, 'id' | 'sucursalId'>, payload: Readonly<Record<string, unknown>>) =>
  anotar(tx, { negocio: { organizacionId, sucursalId: reserva.sucursalId }, correlationId }, {
    accion: 'reservas.dinero', entidad: 'reserva_en_linea', entidadId: reserva.id, payload,
  });

/** Escribe cómo quedan sus pagos. Con la reserva tomada. */
export async function ponerPagos(tx: Transaccion, organizacionId: string, quedan: readonly Queda[], ahora: Date): Promise<void> {
  for (const { id, estado } of quedan) await repoReservasPagos.ponerPago(tx, organizacionId, id, { estado, ahora });
}

/** Pagó cuando ya se le había soltado. Si su mesa sigue libre se le guarda otra vez; si no, se le regresa. */
async function recuperar(tx: Transaccion, casa: Casa, reserva: Reserva): Promise<boolean> {
  const { id: reservaId, mesaId, dia, min, hasta, personas, inicia } = reserva;
  const { ahora, ajustes, donde } = casa;
  if (reserva.estado !== 'por-pagar' || mesaId === null || inicia <= ahora) return false;
  await repoReservasEnLinea.soltarVencidas(tx, donde, dia, ahora);
  const ocupa = await leerOcupado(tx, casa, await leerPlano(tx, casa), { desde: dia, hasta: dia, menos: reservaId });
  if (lugaresQueQuedan({ ajustes, ocupa, dia, min, personas }) < personas || !(await mesaLibre(tx, casa, reserva, mesaId))) return false;
  return repoReservasEnLinea.ocuparMesa(tx, donde.organizacionId, { reservaId, mesaId, dia, min, hasta });
}

/** Un aviso se aplica una vez. Lo que ya se sabía no cambia nada, y otro monto lo ve una persona. */
async function aplicar(tx: Transaccion, quien: DeQuien, aviso: repoReservasPagos.AvisoPorAplicar): Promise<void> {
  const { organizacionId, ahora } = quien;
  const reserva = await repoReservasEnLinea.tomarReserva(tx, organizacionId, aviso.reservaId);
  const pago = reserva?.pagos.find(({ id }) => id === aviso.pagoId);
  if (reserva === null || pago === undefined) throw new Error('El pago de ese aviso no está.');
  await repoReservasEnLinea.apartarDias(tx, reserva.sucursalId, [reserva.dia]);
  if (!(await repoReservasPagos.marcarAplicado(tx, organizacionId, aviso.evento, ahora))) return;
  await repoReservasPagos.anotarSuyo(tx, organizacionId, pago.id, aviso.suyo);

  const dice = trasElAviso(pago, aviso);
  if (dice === null) return;
  const poner = (estado: typeof dice, llego?: number) =>
    repoReservasPagos.ponerPago(tx, organizacionId, pago.id, { estado, ahora, ...(llego !== undefined && { llego }) });
  const anota = (estado: typeof dice, confirma: boolean) =>
    rastro(tx, quien, reserva, { pagoId: pago.id, estado, pedido: pago.pedido, llego: aviso.centavos, confirma });
  if (dice === 'no-paso' || dice === 'raro') {
    await poner(dice, dice === 'raro' ? (aviso.que === 'pagado' ? aviso.centavos : 0) : undefined);
    return anota(dice, false);
  }

  const casa = await leerCasa(tx, { organizacionId, sucursalId: reserva.sucursalId }, ahora);
  const laEsperaba = estadoDe(reserva, ahora) === 'por-pagar' || (await recuperar(tx, casa, reserva));
  if (!laEsperaba) {
    // Ya estaba pagada, o su mesa ya es de otro: regresa este pago y nada más.
    const regresa = dice === 'guardada' ? 'suelta' : 'por-devolver';
    await poner(regresa);
    return anota(regresa, false);
  }
  await poner(dice);
  const { cubierta } = cuentaDe(reserva.pide, reserva.pagos.map((uno) => (uno.id === pago.id ? { ...uno, estado: dice } : uno)));
  if (cubierta) await repoReservasEnLinea.ponerEstadoDeReserva(tx, organizacionId, reserva.id, { estado: 'confirmada' });
  return anota(dice, cubierta);
}

const alerta = ({ organizacionId, correlationId }: DeQuien, que: string, error: unknown) =>
  registrar({ nivel: 'alerta', modulo: 'reservas', correlationId, organizacionId, mensaje: `${que}. ${claseDelFallo(error)}` });

async function mover(cobrador: Cobrador, quien: DeQuien, pago: repoReservasPagos.PorMover): Promise<void> {
  const { organizacionId, ahora } = quien;
  const { id: referencia, reservaId, estado, suyo, centavos } = pago;
  const que = estado === 'por-devolver' ? 'devolver' : 'cobrar';
  const salio = await cobrador.mueve({ que, referencia, suyo, centavos, senal: AbortSignal.timeout(LO_QUE_SE_ESPERA) });
  await enTransaccion(async (tx) => {
    const reserva = await repoReservasEnLinea.tomarReserva(tx, organizacionId, reservaId);
    const queda = trasMoverlo(estado, salio);
    if (reserva === null || !(await repoReservasPagos.ponerPago(tx, organizacionId, referencia, { ...queda, de: estado, ahora }))) return;
    await rastro(tx, quien, reserva, { pagoId: referencia, que, centavos, estado: queda.estado });
  });
}

/**
 * Aplica lo que el proveedor ya dijo y le pide lo que falta mover. Se puede llamar las veces que sea: cada aviso cuenta una
 * vez, y cada movimiento lleva su referencia. Un tropiezo no detiene a los demás ni a quien llamó: lo que faltó sigue escrito.
 */
export async function ponerAlCorriente(cobrador: Cobrador | null, quien: DeQuien): Promise<void> {
  const { organizacionId } = quien;
  for (const aviso of await conTransaccion((tx) => repoReservasPagos.avisosPorAplicar(tx, organizacionId))) {
    await enTransaccion((tx) => aplicar(tx, quien, aviso)).catch((error: unknown) => alerta(quien, 'no se aplicó un aviso de pago', error));
  }
  if (cobrador === null) return;
  for (const pago of await conTransaccion((tx) => repoReservasPagos.pagosPorMover(tx, organizacionId))) {
    await mover(cobrador, quien, pago).catch((error: unknown) => alerta(quien, 'no se movió un pago', error));
  }
}
