import type { CambioDePrecio } from '@morphiqpos/contracts';
import { repoRecetas } from '@morphiqpos/data';
import {
  costoDe,
  margenPb,
  precioParaMargen,
  valorDe,
  type CostoExacto,
  type Libro,
} from '@morphiqpos/domain/inventario';

import { aNumero } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { quienesLoUsan } from '../inventario/libro.ts';
import { SIN_PRESENTACION } from '../inventario/ver.ts';

/** Menos que esto es redondeo de la nota, no un cambio de precio. En centésimas de punto. */
const SE_NOTA_DESDE_PB = 200n;

export interface Precio {
  readonly insumoId: string;
  readonly antes: CostoExacto;
  readonly ahora: CostoExacto;
}

const cambio = ({ antes, ahora }: Precio): boolean => {
  const diferencia = BigInt(Math.abs(ahora - antes));
  return diferencia * 10_000n >= BigInt(antes) * SE_NOTA_DESDE_PB && diferencia > 0n;
};

const conCosto = (libro: Libro, insumoId: string, costo: CostoExacto): Libro => ({
  ...libro,
  insumos: libro.insumos.map((uno) => (uno.id === insumoId ? { ...uno, costo } : uno)),
});

/**
 * Lo que subió o bajó contra la última vez, y a qué platillos les pega. El margen se saca con el precio de antes
 * y con el de ahora, no con el promedio del almacén: es lo que va a dejar cuando se acabe lo que ya había.
 */
export async function cambiosDePrecio(
  { tx, ambito }: Contexto,
  libro: Libro,
  precios: readonly Precio[],
): Promise<readonly CambioDePrecio[]> {
  const cambiaron = precios.filter(cambio);
  if (cambiaron.length === 0) return [];
  const platillos = new Map((await repoRecetas.platillosDe(tx, ambito.organizacionId)).map((uno) => [uno.id, uno]));
  const usan = quienesLoUsan(libro);
  return cambiaron.flatMap(({ insumoId, antes, ahora }) => {
    const insumo = libro.insumos.find((uno) => uno.id === insumoId);
    if (insumo === undefined) return [];
    const por = SIN_PRESENTACION[insumo.unidad] ?? '1';
    const [conAntes, conAhora] = [conCosto(libro, insumoId, antes), conCosto(libro, insumoId, ahora)];
    const lesPega = (usan.get(insumoId) ?? []).flatMap((platilloId) => {
      const platillo = platillos.get(platilloId);
      if (platillo === undefined) return [];
      const costoAhora = costoDe(conAhora, platilloId);
      const margenAntesPb = margenPb(platillo.precioCentavos, costoDe(conAntes, platilloId));
      const margenAhoraPb = margenPb(platillo.precioCentavos, costoAhora);
      if (costoAhora === null || margenAntesPb === null || margenAhoraPb === null) return [];
      if (margenAntesPb === margenAhoraPb) return [];
      const precio = aNumero(precioParaMargen(costoAhora, margenAntesPb));
      return [
        {
          id: platilloId,
          nombre: platillo.nombre,
          margenAntesPb,
          margenAhoraPb,
          precioParaQuedarIgualCentavos: precio,
        },
      ];
    });
    return [
      {
        insumoId,
        nombre: insumo.nombre,
        antesCentavos: aNumero(valorDe(antes, por) ?? 0n),
        ahoraCentavos: aNumero(valorDe(ahora, por) ?? 0n),
        por,
        platillos: lesPega.toSorted(
          (a, b) => b.margenAntesPb - b.margenAhoraPb - (a.margenAntesPb - a.margenAhoraPb),
        ),
      },
    ];
  });
}
