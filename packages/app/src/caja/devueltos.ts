import type { CuentaCobrada, TicketDevuelto, TurnoDeCaja } from '@morphiqpos/contracts';
import { repoCajas, repoDevoluciones } from '@morphiqpos/data';
import { folioVisible } from '@morphiqpos/domain/venta';

import { aNumero } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';

/**
 * Los tickets que se devolvieron, vistos desde un corte: los que salieron de esta caja, y qué pasó después
 * con los que se cobraron en ella. Es sólo para leerse: los totales salen de `calcularCorte`.
 */
export async function leerDevueltos(
  { tx, ambito }: Contexto,
  caja: Pick<repoCajas.CajaGuardada, 'id'>,
  prefijo: string | null,
): Promise<{
  readonly devueltos: readonly TicketDevuelto[];
  readonly deLoCobrado: (cuentaId: string) => CuentaCobrada['devoluciones'];
}> {
  const { organizacionId } = ambito;
  const tickets = await repoDevoluciones.ticketsDevueltos(
    tx,
    organizacionId,
    caja.id,
    repoCajas.FORMAS,
  );
  const turnos = new Map<string, TurnoDeCaja>();
  for (const id of new Set(tickets.flatMap((t) => [t.cobradoEnId, t.devueltoEnId]))) {
    const turno = id === null ? null : await repoCajas.leerCaja(tx, organizacionId, id);
    if (turno === null) continue;
    turnos.set(turno.id, {
      cajaId: turno.id,
      nombre: turno.nombre,
      folio: turno.folio === null ? null : folioVisible(turno.serie, turno.folio, prefijo),
      esEste: turno.id === caja.id,
    });
  }
  const turnoDe = (id: string | null) => turnos.get(id ?? '') ?? null;
  const importes = (ticket: repoDevoluciones.TicketDevuelto) => ({
    hora: ticket.hora.toISOString(),
    montoCentavos: aNumero(ticket.montoCentavos),
    propinaCentavos: aNumero(ticket.propinaCentavos),
  });
  return {
    devueltos: tickets
      .filter((ticket) => ticket.devueltoEnId === caja.id)
      .map((ticket) => ({
        cuentaId: ticket.cuentaId,
        folio: folioVisible(ticket.serie, ticket.folio, prefijo),
        mesa: ticket.mesa,
        ...importes(ticket),
        propinaYaEntregadaCentavos: aNumero(ticket.propinaYaEntregadaCentavos),
        metodos: ticket.metodos,
        cobradoEn: turnoDe(ticket.cobradoEnId),
        sinCaja: ticket.sinCaja,
      })),
    deLoCobrado: (cuentaId) =>
      tickets
        .filter((ticket) => ticket.cuentaId === cuentaId && ticket.cobradoEnId === caja.id)
        .map((ticket) => ({ ...importes(ticket), en: turnoDe(ticket.devueltoEnId) })),
  };
}
