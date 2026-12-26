import { CODIGOS_ERROR, ErrorDominio, type BilletesDelCorte } from '@morphiqpos/contracts';
import { type repoCobros, repoCajas, repoEfectivo } from '@morphiqpos/data';
import { billetesDe, billetesDelCorte, type Billetes } from '@morphiqpos/domain/caja';

import type { Ajustes } from '../ajustes.ts';
import { aNumero } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { MAL_ESCRITOS } from './entradas.ts';

/**
 * Lo que se va a anotar. Con el ajuste apagado, nada: ni se revisa ni se guarda, aunque lo mande un aparato que no se
 * ha enterado, y venga como venga. Así nunca detiene un cobro.
 */
export function siSeAnota<T>({ venta }: Ajustes, anotado: T | null | undefined): T | null {
  if (!venta.anotarBilletes) return null;
  if (anotado === MAL_ESCRITOS) {
    throw new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, 'Los billetes anotados vienen mal escritos.');
  }
  return anotado ?? null;
}

const DE_BILLETES: readonly string[] = ['billetes', 'piezas'];

/** Para el rastro: con el ajuste apagado, lo que se pidió va sin los billetes. */
export const sinLoQueNoSeAnota = ({ venta }: Ajustes, entrada: object): { readonly entrada?: unknown } =>
  venta.anotarBilletes
    ? {}
    : { entrada: JSON.parse(JSON.stringify(entrada, (cual, valor: unknown) => (DE_BILLETES.includes(cual) ? undefined : valor))) };

/** Con cuáles se regresa lo que esos pagos trajeron en efectivo: lo demás no sale del cajón. */
export const alRegresar = (
  ajustes: Ajustes,
  anotado: Billetes | null | undefined,
  pagos: readonly Pick<repoCobros.PagoCobrado, 'metodo' | 'montoCentavos' | 'propinaCentavos'>[],
): Billetes | null =>
  billetesDe(
    siSeAnota(ajustes, anotado),
    pagos.reduce((sale, uno) => (uno.metodo === 'efectivo' ? sale - uno.montoCentavos - uno.propinaCentavos : sale), 0n),
  );

/** Cuántos debería haber de cada uno contra los que se contaron. No cambia lo que debe haber. */
export async function billetesDeLaCaja({ tx, ambito }: Contexto, { id, cierre }: repoCajas.CajaGuardada) {
  const { organizacionId } = ambito;
  const movido = await repoEfectivo.efectivoDe(tx, organizacionId, id);
  const contado = cierre && {
    contadoCentavos: cierre.contadoCentavos,
    piezas: await repoCajas.leerPiezas(tx, organizacionId, id),
  };
  return billetesDelCorte(movido, contado);
}

export async function billetesEnPantalla(ctx: Contexto, caja: repoCajas.CajaGuardada): Promise<BilletesDelCorte | null> {
  const suyos = await billetesDeLaCaja(ctx, caja);
  return (
    suyos && {
      piezas: suyos.piezas.map((una) => ({ ...una, denominacionCentavos: aNumero(una.denominacionCentavos) })),
      cobrosAnotados: suyos.cobrosAnotados,
      anotadoCentavos: aNumero(suyos.anotadoCentavos),
      sinAnotar: suyos.sinAnotar.map((uno) => ({ ...uno, centavos: aNumero(uno.centavos) })),
      sueltosCentavos: aNumero(suyos.sueltosCentavos),
    }
  );
}
