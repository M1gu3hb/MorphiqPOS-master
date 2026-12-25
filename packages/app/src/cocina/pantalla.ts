import { createHash } from 'node:crypto';

import type { CocinaIgual, CocinaPorEstacion } from '@morphiqpos/contracts';
import { repoCocinaEnPantalla, repoEstaciones, type Transaccion } from '@morphiqpos/data';
import { notaConAlergia } from '@morphiqpos/domain/portal';

import { leerAjustes } from '../ajustes.ts';

/** Lo que enseña una pantalla de cocina, sea de alguien que entró con su PIN o el teléfono de una estación. */

const MINUTO_MS = 60_000;
/** Lo servido se sigue viendo un rato: por si hay que regresarlo. */
const SE_QUEDA_MS = 15 * MINUTO_MS;
/** Lo cancelado espera a que alguien lo vea. Pasado esto, ya nadie lo está preparando. */
const CANCELADO_MS = 120 * MINUTO_MS;
/** De cuántas veces se saca lo que suele tardar un platillo. */
const ULTIMAS = 30;

export type LoDeCocina = Pick<CocinaPorEstacion, 'estaciones' | 'minutos' | 'porEstacion' | 'comandas'>;

export interface QuienMira {
  readonly tx: Transaccion;
  readonly ahora: Date;
  readonly organizacionId: string;
  readonly sucursalId: string;
  /** Nulo: un teléfono, que no es de nadie. */
  readonly empleadoId: string | null;
}

export async function leerPantalla(quien: QuienMira, estacionId: string | null): Promise<LoDeCocina> {
  const { tx, ahora, organizacionId, sucursalId } = quien;
  const { zona, minutosDeCocina: minutos, cocinaPorEstacion: porEstacion } = await leerAjustes(tx, organizacionId, ahora);
  const comandas = await repoCocinaEnPantalla.leerCocina(tx, {
    organizacionId,
    sucursalId,
    empleadoId: quien.empleadoId,
    estacionId,
    servidoDesde: new Date(ahora.getTime() - SE_QUEDA_MS),
    canceladoDesde: new Date(ahora.getTime() - CANCELADO_MS),
    zona,
  });
  const productos = comandas.flatMap((una) => una.platillos.flatMap(({ productoId }) => productoId ?? []));
  const tardan = await repoCocinaEnPantalla.loQueTardan(tx, organizacionId, [...new Set(productos)], ULTIMAS);
  return {
    estaciones: await repoEstaciones.leerEstacionesVivas(tx, organizacionId, sucursalId),
    minutos,
    porEstacion,
    comandas: comandas.map(({ platillos, ...comanda }) => ({
      ...comanda,
      platillos: platillos.map(({ productoId, ...platillo }) => ({
        ...platillo,
        // La alergia va en su propio lugar, arriba: que no salga dos veces.
        nota: notaConAlergia(platillo.nota, null, platillo.alergia),
        tardaMinutos: tardan.get(productoId ?? '') ?? null,
      })),
    })),
  };
}

/** Lo de la pantalla, o que sigue igual que cuando se vio esa huella. */
export function siCambio<T extends LoDeCocina>(
  leida: T,
  vista: string | undefined,
  hora: Date,
): (T & Pick<CocinaPorEstacion, 'ahora' | 'huella'>) | CocinaIgual {
  const ahora = hora.toISOString();
  const huella = createHash('sha256').update(JSON.stringify(leida)).digest('hex');
  return huella === vista ? { igual: true, ahora } : { ...leida, ahora, huella };
}
