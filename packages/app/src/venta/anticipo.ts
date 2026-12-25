import { repoAnticipos, repoCobros, type repoCuentas } from '@morphiqpos/data';
import { repartirAnticipo, type AnticipoRepartido } from '@morphiqpos/domain/venta';

import type { Contexto, EnServicio } from '../mesas/apartar.ts';

export interface AnticipoDeLaCuenta extends AnticipoRepartido {
  readonly puestos: readonly repoAnticipos.AnticipoGuardado[];
}

/** Lo que paga de una cuenta el anticipo de su reserva. `sinCobrarCentavos`: su total menos lo que ya se cobró. */
export async function anticipoDe(
  { tx, ambito }: EnServicio,
  cuentaId: string,
  sinCobrarCentavos: bigint,
): Promise<AnticipoDeLaCuenta> {
  const puestos = await repoAnticipos.leerAnticipos(tx, ambito.organizacionId, cuentaId);
  return { puestos, ...repartirAnticipo(puestos, sinCobrarCentavos) };
}

/** Al cerrar la cuenta: queda como un pago más, por lo que de verdad pagó, y escrito cuánto sobró. */
export async function usarAnticipo(
  { tx, ambito, ahora }: Contexto,
  { id: cuentaId }: Pick<repoCuentas.CuentaApartada, 'id'>,
  cajaId: string,
  { puestos, cada }: AnticipoDeLaCuenta,
): Promise<void> {
  const { organizacionId, empleoId } = ambito;
  await repoCobros.guardarPagos(
    tx,
    // Sin propina no es de nadie.
    { organizacionId, cuentaId, cajaId, parte: null, cobraId: empleoId, atiendeId: null, cocinaPct: 0, ahora },
    cada
      .filter(({ usadoCentavos }) => usadoCentavos > 0)
      .map(({ reservaId, usadoCentavos }) => ({
        metodo: 'anticipo',
        montoCentavos: BigInt(usadoCentavos),
        propinaCentavos: 0n,
        recibidoCentavos: null,
        cambioCentavos: 0n,
        referencia: puestos.find((uno) => uno.reservaId === reservaId)?.folio ?? null,
      })),
  );
  await repoAnticipos.usarAnticipos(tx, organizacionId, cada, ahora);
}
