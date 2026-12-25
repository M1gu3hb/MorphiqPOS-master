import { CODIGOS_ERROR, ErrorDominio, type InsumosUnidos, type OperacionHecha } from '@morphiqpos/contracts';
import {
  repoConteos,
  repoExistencias,
  repoInsumos,
  repoInventario,
  repoRecetas,
  type repoOperaciones,
} from '@morphiqpos/data';
import { costoTrasComprar, sumaDe, valorDe, veces } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { fronteraDelAmbito } from '../sucursal/frontera.ts';
import { anotar } from './operacion.ts';
import { DE_GERENCIA, DEL_ALMACEN } from './roles.ts';

const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);
const LOS_QUE_SE_DICEN = 3;

/** «Tacos, Sopa y 3 más». */
export function enLista(nombres: readonly string[]): string {
  const dichos = nombres.slice(0, LOS_QUE_SE_DICEN);
  const faltan = nombres.length - dichos.length;
  if (faltan > 0) return `${dichos.join(', ')} y ${String(faltan)} más`;
  return [dichos.slice(0, -1).join(', '), dichos.at(-1)].filter(Boolean).join(' y ');
}

/** Dos nombres para lo mismo: junta lo que hay, su historia y las recetas en uno. */
export const unirInsumos = definirComando({
  nombre: 'inventario.unir',
  entidad: 'insumo',
  escribe: true,
  roles: DE_GERENCIA,
  modulo: 'inventario',
  entrada: z.object({ seQueda: id, seVa: id }),
  ejecutar: async (ctx: Contexto, { seQueda, seVa }): Promise<OperacionHecha> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    if (seQueda === seVa) throw noSePuede('Es el mismo insumo.');
    await repoInsumos.apartarUniones(tx, organizacionId, 'unir');
    await repoRecetas.apartarPreparaciones(tx, organizacionId);
    const apartados = await repoInsumos.apartarInsumos(tx, organizacionId, [seQueda, seVa]);
    const [queda, va] = [seQueda, seVa].map((cual) => apartados.find((uno) => uno.id === cual));
    if (!queda?.activo || !va?.activo) throw noSePuede('Uno de los dos ya no está en el inventario.');
    if (queda.unidad !== va.unidad) {
      throw noSePuede(`${queda.nombre} y ${va.nombre} no se miden igual: no se pueden unir.`);
    }
    if (queda.llevaCuenta !== va.llevaCuenta) {
      throw noSePuede('A uno se le lleva cuenta y al otro no. Déjalos iguales y vuelve a unirlos.');
    }
    const conLosDos = await repoInsumos.loQueLleva(tx, organizacionId, [seQueda, seVa]);
    if (conLosDos.length > 0) {
      throw noSePuede(`${enLista(conLosDos)}: su receta lleva los dos. Quítale uno y vuelve a unirlos.`);
    }

    const hay = await repoInsumos.enCadaAlmacen(tx, organizacionId, [seQueda, seVa]);
    const suma = (cual: string) =>
      sumaDe(...hay.filter((uno) => uno.insumoId === cual).map((uno) => uno.cantidad));
    const costo = costoDeLosDos(queda, suma(seQueda), va, suma(seVa));
    const renglones = await repoInsumos.cambiarEnRecetas(tx, organizacionId, { de: seVa, por: seQueda });
    const hecha = await anotar(ctx, 'union', {
      detalle: { seQueda, seVa, renglones: [...renglones], antes: queda.costo, despues: costo } satisfies Union,
    });
    for (const { almacenId, cantidad } of hay.filter((uno) => uno.insumoId === seVa)) {
      const pasa = { tipo: 'ajuste', operacionId: hecha.operacionId } as const;
      await repoExistencias.moverExistencia(tx, { organizacionId, almacenId, empleadoId: empleoId, ahora }, [
        { ...pasa, insumoId: seVa, cantidad: veces(cantidad, '-1') },
        { ...pasa, insumoId: seQueda, cantidad },
      ]);
    }
    if (costo !== queda.costo) await repoInsumos.ponerCosto(tx, organizacionId, seQueda, costo);
    await repoInsumos.unirCon(tx, organizacionId, seVa, seQueda);
    ctx.auditar({ entidadId: seQueda, payload: { seVa, renglones: renglones.length } });
    return hecha;
  },
});

/** El promedio de lo que hay de los dos. Si de uno no se sabe, el del otro. */
function costoDeLosDos(
  queda: repoInsumos.InsumoApartado,
  hayDeEste: string,
  va: repoInsumos.InsumoApartado,
  hayDelOtro: string,
): number | null {
  if (queda.costo === null || va.costo === null) return queda.costo ?? va.costo;
  if (Number(hayDelOtro) <= 0) return queda.costo;
  const vale = valorDe(va.costo, hayDelOtro) ?? 0n;
  return costoTrasComprar({ existencia: hayDeEste, costo: queda.costo }, hayDelOtro, vale);
}

const union = z.object({
  seQueda: id,
  seVa: id,
  renglones: z.array(id),
  antes: z.number().int().nullable(),
  despues: z.number().int().nullable(),
});
type Union = z.infer<typeof union>;

/** Deshace la unión: el que se fue vuelve con sus recetas. Su existencia ya la regresó quien llama. */
export async function separar(
  { tx, ambito }: Contexto,
  { detalle, hechaEn }: repoOperaciones.Operacion,
): Promise<void> {
  const { organizacionId } = ambito;
  const { seQueda, seVa, renglones, antes, despues } = union.parse(detalle);
  const apartados = await repoInsumos.apartarInsumos(tx, organizacionId, [seQueda, seVa]);
  const seLlama = (cual: string) => apartados.find((uno) => uno.id === cual)?.nombre ?? 'Ese insumo';
  const sucursalId = sucursalDe(ambito);
  const seConto = await repoConteos.dondeSeContoDesde(tx, organizacionId, seQueda, hechaEn, sucursalId);
  if (seConto !== undefined) {
    // Lo contado era de los dos: separarlos le dejaría a uno todo y al otro lo suyo otra vez.
    const juntos = `${seLlama(seQueda)} ya se contó junto con ${seLlama(seVa)}`;
    throw noSePuede(
      seConto.id === sucursalId
        ? `${juntos}. Deshaz primero ese conteo.`
        : `${juntos} en ${seConto.nombre}. Deshaz primero ese conteo desde esa sucursal.`,
    );
  }
  await repoInsumos.unirCon(tx, organizacionId, seVa, null);
  await repoInsumos.cambiarEnRecetas(tx, organizacionId, { de: seQueda, por: seVa, renglones });
  // Si una compra lo cambió después, se queda el de la compra.
  if (antes !== despues && apartados.find((uno) => uno.id === seQueda)?.costo === despues) {
    await repoInsumos.ponerCosto(tx, organizacionId, seQueda, antes);
  }
}

/**
 * Lo que sigue unido, con el id que se deshace para separarlo y los conteos que habría que deshacer antes. El insumo es
 * de todo el negocio, así que lo de otra sucursal también estorba: a quien no ve todo el negocio sólo se le dice en
 * cuál está y cuándo fue.
 */
export const verUnidos = definirComando({
  nombre: 'inventario.unidos',
  entidad: 'insumo',
  escribe: false,
  roles: DEL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: Contexto): Promise<InsumosUnidos> => {
    const frontera = fronteraDelAmbito(ambito, false);
    const seVe = (hecho: { readonly sucursal: { readonly id: string } }) =>
      frontera === null || hecho.sucursal.id === frontera.sucursalId;
    const uniones = await repoInventario.losUnidos(tx, ambito.organizacionId);
    return {
      uniones: uniones.map((una) => ({
        ...una,
        ...(!seVe(una) && { operacionId: null, quien: null }),
        cuando: una.cuando.toISOString(),
        conteos: una.conteos.map((uno) => ({
          ...uno,
          ...(!seVe(uno) && { operacionId: null, quien: null, conto: null }),
          cuando: new Date(uno.cuando).toISOString(),
        })),
      })),
    };
  },
});
