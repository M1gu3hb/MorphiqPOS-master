import { repoGrupos } from '@morphiqpos/data';
import { quedaSinPrecio } from '@morphiqpos/domain/carta';
import { aDiezmilesimas, redondear } from '@morphiqpos/domain/dinero';

import type { Contexto } from '../mesas/apartar.ts';
import { cartaInvalida } from './entradas.ts';

/** Ningún platillo se puede quedar en cero por las opciones que se le elijan. */

export interface ConPrecio {
  readonly id: string;
  readonly nombre: string;
  readonly precioCentavos: bigint;
  readonly medidas: readonly { readonly precioCentavos: number }[];
  /** Por peso, el precio es del kilo o el litro, y lo menos que se vende es su mínimo en gramos o mililitros. */
  readonly peso: { readonly minimo: string } | null;
  readonly grupoIds: readonly string[];
}

/** Un kilo o un litro, en diezmilésimas de gramo o mililitro. */
const UN_KILO = 10_000_000n;

/** Lo menos que puede costar sin opciones: su medida más barata o, por peso, su mínimo. */
const loMenos = ({ precioCentavos, medidas, peso }: ConPrecio): bigint =>
  peso === null
    ? medidas.reduce((menor, { precioCentavos: suyo }) => (BigInt(suyo) < menor ? BigInt(suyo) : menor), precioCentavos)
    : redondear(precioCentavos * aDiezmilesimas(peso.minimo), UN_KILO);

/**
 * Aparta los grupos de esos platillos y devuelve los que se quedarían sin precio. Con el grupo apartado, nadie le baja
 * una opción mientras a un platillo se le baja el precio.
 */
export async function losQueQuedanSinPrecio<P extends ConPrecio>(
  { tx, ambito, ahora }: Contexto,
  platillos: readonly P[],
): Promise<readonly P[]> {
  const { organizacionId } = ambito;
  const ids = [...new Set(platillos.flatMap((uno) => uno.grupoIds))];
  if (ids.length === 0) return [];
  await repoGrupos.apartarGrupos(tx, organizacionId, ids);
  const grupos = await repoGrupos.leerGrupos(tx, organizacionId, ahora, ids);
  return platillos.filter((uno) =>
    quedaSinPrecio(
      loMenos(uno),
      grupos
        .filter((grupo) => uno.grupoIds.includes(grupo.id))
        .map(({ minimo, maximo, opciones }) => ({
          minimo,
          maximo,
          precios: opciones.map((una) => una.precioCentavos),
        })),
    ),
  );
}

export async function exigirPrecio(ctx: Contexto, platillos: readonly ConPrecio[]): Promise<void> {
  const [uno] = await losQueQuedanSinPrecio(ctx, platillos);
  if (uno) throw cartaInvalida(`Con sus opciones, ${uno.nombre} se puede quedar sin precio.`);
}
