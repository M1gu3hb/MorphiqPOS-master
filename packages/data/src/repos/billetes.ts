import type { Transaccion } from '../cliente.ts';

/** En qué billetes y monedas se movió el dinero de una caja, si alguien lo anotó. */

interface Piezas {
  readonly denominacionCentavos: number | bigint;
  readonly piezas: number;
}

export interface BilletesAnotados {
  readonly entran: readonly Piezas[];
  readonly salen: readonly Piezas[];
}

const comoNumeros = (piezas: readonly Piezas[]) =>
  piezas.map((una) => ({ denominacionCentavos: Number(una.denominacionCentavos), piezas: una.piezas }));

/** Cómo quedan en su columna. Nulo: nadie lo anotó. */
export const enSuColumna = (billetes: BilletesAnotados | null | undefined): string | null =>
  billetes == null
    ? null
    : JSON.stringify({ entran: comoNumeros(billetes.entran), salen: comoNumeros(billetes.salen) });

/** Unos billetes que se cambiaron por otros. No es un movimiento: el cajón queda con lo mismo. */
export async function anotarCambio(
  tx: Transaccion,
  cambio: {
    readonly organizacionId: string;
    readonly cajaId: string;
    readonly billetes: BilletesAnotados;
    readonly empleadoId: string;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('cambios_de_billetes')
    .values({
      organizacion_id: cambio.organizacionId,
      sesion_caja_id: cambio.cajaId,
      billetes: enSuColumna(cambio.billetes),
      empleado_id: cambio.empleadoId,
      creado_en: cambio.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}
