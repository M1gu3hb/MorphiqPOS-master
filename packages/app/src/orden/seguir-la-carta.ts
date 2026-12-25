import { isDeepStrictEqual } from 'node:util';

import { repoRenglones, type repoCuentas } from '@morphiqpos/data';

import type { EnServicio } from '../mesas/apartar.ts';
import { loQueCuestanHoy } from './lo-de-hoy.ts';
import type { LoQueVale } from './lo-pactado.ts';

type DeLaCuenta = Pick<repoCuentas.CuentaApartada, 'id' | 'estado' | 'sucursalId' | 'paraLlevar'>;

/** Lo que vale un renglón tal como está guardado. */
export const comoEstaba = (renglon: repoRenglones.Renglon): LoQueVale => ({
  medida: renglon.medida,
  peso: renglon.peso && { ...renglon.peso, precioCentavos: renglon.precioPorUnidadCentavos ?? 0n },
  elegidas: renglon.opciones ?? [],
  precioCentavos: renglon.precioCentavos,
  costoCentavos: renglon.costoCentavos,
});

/** Los que siguen a la carta. El motor viejo podía dejar medias piezas: ésas se quedan como estaban. */
const sigue = ({ anulada, enviado, portalId, esPremio, cantidad }: repoRenglones.Renglon) =>
  !anulada && !enviado && portalId === null && !esPremio && Number.isInteger(Number(cantidad));

/**
 * Lo pedido vale lo que diga hoy la carta hasta que se manda a cocina o se cobra algo: ahí se queda. Se llama con la
 * cuenta apartada, y si algo `cambio` hay que recalcularla con lo que `bajaron`, por pieza. Lo que la carta ya no sabe cotizar vale lo que valía; lo que la
 * mesa pidió desde su teléfono, lo que vio al pedirlo.
 */
export async function seguirLaCarta(
  ctx: EnServicio,
  cuenta: DeLaCuenta,
): Promise<{
  readonly renglones: readonly repoRenglones.Renglon[];
  readonly cambio: boolean;
  readonly bajaron: ReadonlyMap<string, bigint>;
}> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuenta.id);
  const siguen = cuenta.estado === 'parcialmente_pagada' ? [] : renglones.filter(sigue);
  if (siguen.length === 0) return { renglones, cambio: false, bajaron: new Map() };

  const hoy = await loQueCuestanHoy(ctx, cuenta, siguen);
  const cambian = siguen.flatMap((renglon) => {
    const vale = hoy.get(renglon.id);
    return vale === undefined || isDeepStrictEqual(vale, comoEstaba(renglon)) ? [] : [{ renglon, vale }];
  });
  if (cambian.length === 0) return { renglones, cambio: false, bajaron: new Map() };
  for (const { renglon, vale } of cambian) {
    const cantidad = Number(renglon.cantidad);
    await repoRenglones.cambiarRenglon(
      tx,
      organizacionId,
      renglon.id,
      {
        productoId: renglon.productoId,
        nombre: renglon.nombre,
        area: renglon.area ?? 'ninguno',
        ...vale,
        paraLlevar: renglon.paraLlevar,
        cantidad,
        subtotalCentavos: vale.precioCentavos * BigInt(cantidad),
        nota: renglon.nota,
        vaDespues: renglon.marcha === 'retenida',
      },
      ahora,
    );
  }
  return {
    renglones: await repoRenglones.leerRenglones(tx, organizacionId, cuenta.id),
    cambio: true,
    bajaron: new Map(cambian.map(({ renglon, vale }) => [renglon.id, renglon.precioCentavos - vale.precioCentavos])),
  };
}
