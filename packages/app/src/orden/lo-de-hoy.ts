import { CODIGOS_ERROR, ErrorDominio, type OpcionesElegidas } from '@morphiqpos/contracts';
import { repoCarta, type repoCuentas, type repoRenglones } from '@morphiqpos/data';

import type { EnServicio } from '../mesas/apartar.ts';
import { leerCostos } from '../recetas/lo-que-cuesta.ts';
import { cotizar, type QuePide } from './cotizar.ts';
import type { LoQueVale } from './lo-pactado.ts';

type DeLaCuenta = Pick<repoCuentas.CuentaApartada, 'sucursalId' | 'paraLlevar'>;
export type Pide = QuePide & { readonly paraLlevar: boolean };

/** Los platillos que se piden, con lo que vale y lo que cuesta cada uno. */
export async function leerDeLaCarta(ctx: EnServicio, cuenta: DeLaCuenta, ids: readonly string[]) {
  const { tx, ambito, ahora } = ctx;
  const pedidos = [...new Set(ids.filter((uno) => uno !== ''))];
  const donde = cuenta.paraLlevar ? 'llevar' : 'orden';
  const platillos = await repoCarta.leerPlatillos(tx, ambito.organizacionId, pedidos, ahora, donde);
  const cuesta = await leerCostos(ctx, cuenta.sucursalId, pedidos);
  return (productoId: string) => {
    const deLaCarta = platillos.find((uno) => uno.id === productoId);
    if (deLaCarta === undefined) {
      throw new ErrorDominio(
        CODIGOS_ERROR.PRODUCTO_NO_ENCONTRADO,
        'Ese platillo ya no está en la carta.',
      );
    }
    const vale = (pide: Pide): LoQueVale => {
      const { lleva, ...cotizado } = cotizar(deLaCarta, pide);
      const llevar = pide.paraLlevar || cuenta.paraLlevar;
      return { ...cotizado, costoCentavos: cuesta(deLaCarta, { ...lleva, llevar }) };
    };
    return { deLaCarta, vale };
  };
}

/** Lo que lleva un renglón, para volver a cotizarlo. */
export const comoSePidio = (renglon: repoRenglones.Renglon): Pide => ({
  cantidad: Number(renglon.cantidad),
  opciones: idsDe(renglon.opciones ?? []),
  medidaId: renglon.medida?.id ?? null,
  peso: renglon.peso?.cuanto ?? null,
  paraLlevar: renglon.paraLlevar,
});

const idsDe = (elegidas: readonly OpcionesElegidas[]) =>
  elegidas.flatMap((grupo) => grupo.opciones.map((opcion) => opcion.id));

/**
 * Cuánto cuestan hoy unos renglones tal como se pidieron, por su id: su medida o su peso, y sus opciones. No escribe
 * nada. El que la carta ya no sabe cotizar (se quitó el platillo, su medida o una opción, o le pusieron medidas) no viene:
 * vale lo que valía.
 */
export async function loQueCuestanHoy(
  ctx: EnServicio,
  cuenta: DeLaCuenta,
  renglones: readonly repoRenglones.Renglon[],
): Promise<ReadonlyMap<string, LoQueVale>> {
  const platillo = await leerDeLaCarta(ctx, cuenta, renglones.map(({ productoId }) => productoId ?? ''));
  return new Map(
    renglones.flatMap((renglon) => {
      try {
        const { deLaCarta, vale } = platillo(renglon.productoId ?? '');
        // Se pidió antes de que tuviera medidas: no es ninguna de ellas.
        if (renglon.medida === null && deLaCarta.medidas.length > 0) return [];
        return [[renglon.id, vale(comoSePidio(renglon))] as const];
      } catch (error) {
        if (error instanceof ErrorDominio) return [];
        throw error;
      }
    }),
  );
}
