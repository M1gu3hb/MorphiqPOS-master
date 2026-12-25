import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoPlatillos, type repoRenglones } from '@morphiqpos/data';

import type { EnServicio } from '../mesas/apartar.ts';

const elegidasDe = ({ opciones }: repoRenglones.Renglon) => (opciones ?? []).flatMap((grupo) => grupo.opciones);

/**
 * Lo que va a salir, que haya: si algo se acabó, se dice todo lo que falta y no se manda nada. Quien lo agota en este mismo
 * instante va antes o va después, pero nunca a la mitad.
 */
export async function exigirQueHaya(
  { tx, ambito, ahora }: EnServicio,
  salen: readonly repoRenglones.Renglon[],
): Promise<void> {
  const cuales = {
    platillos: salen.flatMap(({ productoId }) => productoId ?? []),
    opciones: salen.flatMap((renglon) => elegidasDe(renglon).map(({ id }) => id)),
  };
  const agotados = await repoPlatillos.losAgotados(tx, ambito.organizacionId, cuales, ahora);
  if (agotados.size === 0) return;
  const faltan = salen.flatMap((renglon) => {
    const { id, nombre, productoId } = renglon;
    if (agotados.has(productoId ?? '')) return [{ id, que: nombre }];
    const opciones = elegidasDe(renglon).filter((una) => agotados.has(una.id));
    return opciones.map((una) => ({ id, que: `${una.nombre} (${nombre})` }));
  });
  throw new ErrorDominio(
    CODIGOS_ERROR.PRODUCTO_AGOTADO,
    `Se agotó: ${unaVez(faltan.map(({ que }) => que)).join(', ')}. Quítalo o cámbialo antes de mandar.`,
    { renglones: unaVez(faltan.map(({ id }) => id)).join(',') },
  );
}

const unaVez = (textos: readonly string[]): readonly string[] => [...new Set(textos)];
