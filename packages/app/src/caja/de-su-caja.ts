import { CODIGOS_ERROR, ErrorDominio, type PorDevolverEnOtraCaja } from '@morphiqpos/contracts';
import { repoCajas, type repoCobros } from '@morphiqpos/data';

import type { Ajustes } from '../ajustes.ts';
import { aNumero, enPesos } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { esperaSuCorte } from './elegir.ts';

export interface PagosPorCaja<P> {
  /** Los que salen de estas cajas: los suyos, y los de una que ya hizo su corte. */
  readonly aqui: readonly P[];
  readonly enOtrasCajas: readonly PorDevolverEnOtraCaja[];
}

/**
 * Cada pago se devuelve desde la caja donde entró: ahí está su dinero. Los de otra que sigue abierta no se tocan
 * y se dice cuánto es y dónde. Si aquélla ya hizo su corte, no cambia: sale de ésta. `deEstas`: de cuáles se saca; vacío
 * si no hay ninguna abierta.
 */
export async function separarPorCaja<P extends repoCobros.PagoCobrado>(
  { tx, ambito, ahora }: Contexto,
  ajustes: Ajustes,
  deEstas: readonly string[],
  pagos: readonly P[],
): Promise<PagosPorCaja<P>> {
  const otras = new Map<string, repoCajas.CajaGuardada>();
  for (const id of new Set(pagos.map((pago) => pago.cajaId))) {
    const caja =
      id === null || deEstas.includes(id)
        ? null
        : await repoCajas.leerCaja(tx, ambito.organizacionId, id);
    if (caja?.cierre === null) otras.set(caja.id, caja);
  }
  return {
    aqui: pagos.filter((pago) => !otras.has(pago.cajaId ?? '')),
    enOtrasCajas: [...otras.values()].map((caja) => {
      const suyos = pagos.filter((pago) => pago.cajaId === caja.id);
      return {
        cajaId: caja.id,
        caja: caja.nombre,
        montoCentavos: aNumero(suyos.reduce((suma, pago) => suma + pago.montoCentavos, 0n)),
        propinaCentavos: aNumero(suyos.reduce((suma, pago) => suma + pago.propinaCentavos, 0n)),
        sePuedeUsar: !esperaSuCorte(caja, ahora, ajustes),
      };
    }),
  };
}

/** Si de esta caja no hay nada que devolver, dice en cuál está y cuánto: se vuelve a pedir con su `cajaId`. */
export function exigirQueSeaDeAqui({ aqui, enOtrasCajas }: PagosPorCaja<unknown>): void {
  const [primera] = enOtrasCajas;
  if (aqui.length > 0 || primera === undefined) return;
  const cuanto = (una: PorDevolverEnOtraCaja) => una.montoCentavos + una.propinaCentavos;
  const donde = enOtrasCajas.map((una) => `${enPesos(BigInt(cuanto(una)))} en ${una.caja}`);
  throw new ErrorDominio(
    CODIGOS_ERROR.CAJA_SIN_ELEGIR,
    `Se devuelve desde donde entró: ${donde.join(' y ')}.`,
    {
      cajaId: primera.cajaId,
      caja: primera.caja,
      porDevolverCentavos: cuanto(primera),
      sePuedeUsar: primera.sePuedeUsar,
    },
  );
}
