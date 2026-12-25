import { repoExistencias, repoGastoVendido, repoInsumos, type repoCuentas, type repoRenglones } from '@morphiqpos/data';
import { gastaUno, veces } from '@morphiqpos/domain/inventario';

import type { Contexto } from '../mesas/apartar.ts';
import { leerLibro } from './libro.ts';

/**
 * Lo que se vende sale del almacén al mandarse a cocina, no al cobrarse. Si se cancela antes de que la cocina empiece, vuelve
 * justo lo que salió; ya empezado, no: se perdió.
 */

/** Lo que pide el cliente desde su celular no tiene empleado. */
interface EnServicio extends Pick<Contexto, 'tx' | 'ahora'> {
  readonly ambito: Pick<Contexto['ambito'], 'organizacionId'> & { readonly empleoId: string | null };
}
type DeLaCuenta = Pick<repoCuentas.CuentaApartada, 'id' | 'sucursalId' | 'paraLlevar'>;
type DelRenglon = Pick<repoRenglones.Renglon, 'id' | 'cantidad'>;
interface Gasto extends DelRenglon {
  readonly gasta: readonly repoGastoVendido.GastoDeInsumo[];
}

const RECETA_COMPLETA = 10_000;

/** Descuenta unos renglones que se acaban de mandar, y anota lo que gastó cada uno. */
export async function descontarLoMandado(
  ctx: EnServicio,
  cuenta: DeLaCuenta,
  renglones: readonly repoRenglones.Renglon[],
): Promise<void> {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  const productoIds = [...new Set(renglones.flatMap(({ productoId }) => productoId ?? []))];
  if (productoIds.length === 0) return;
  await repoInsumos.apartarUniones(tx, organizacionId, 'mover');
  const { libro } = await leerLibro(tx, organizacionId, cuenta.sucursalId, productoIds);
  const llevanCuenta = new Set(libro.insumos.filter((uno) => uno.existencia !== null).map((uno) => uno.id));
  const opcionesDe = (renglon: repoRenglones.Renglon) =>
    (renglon.opciones ?? []).flatMap((grupo) => grupo.opciones.map((opcion) => opcion.id));
  const { medidas, opciones } = await repoGastoVendido.loQueGastan(tx, organizacionId, {
    productoIds,
    opcionIds: renglones.flatMap(opcionesDe),
  });
  const gastos = renglones.map((renglon): Gasto => {
    const una = gastaUno(libro, renglon.productoId ?? '', {
      canal: renglon.paraLlevar || cuenta.paraLlevar ? 'llevar' : 'aqui',
      // Sin medida se pidió cuando no las tenía: es la receta completa.
      recetaPb: medidas.find(({ id }) => id === renglon.medida?.id)?.recetaPb ?? RECETA_COMPLETA,
      peso: renglon.peso?.cuanto ?? null,
      opciones: opcionesDe(renglon).flatMap((id) => opciones.get(id) ?? []),
    });
    const gasta = [...una].filter(([insumoId]) => llevanCuenta.has(insumoId));
    return {
      id: renglon.id,
      cantidad: renglon.cantidad,
      gasta: gasta.map(([insumoId, cantidad]) => ({ insumoId, cantidad })),
    };
  });
  await repoGastoVendido.anotarGasto(
    tx,
    organizacionId,
    gastos.map(({ id, gasta }) => ({ renglonId: id, gasta })),
  );
  await mover(ctx, cuenta, 'salida_venta', gastos);
}

/** Se canceló sin que la cocina lo empezara: vuelve al almacén. */
export async function regresarLoCancelado(ctx: EnServicio, cuenta: DeLaCuenta, renglon: DelRenglon): Promise<void> {
  const { organizacionId } = ctx.ambito;
  await repoInsumos.apartarUniones(ctx.tx, organizacionId, 'mover');
  const { gasta, regresado } = await repoGastoVendido.leerGasto(ctx.tx, organizacionId, renglon.id);
  if (regresado || gasta.length === 0) return;
  await mover(ctx, cuenta, 'cancelacion', [{ ...renglon, gasta }]);
  await repoGastoVendido.marcarRegresado(ctx.tx, organizacionId, renglon.id, true);
}

/** Se deshizo la cancelación: lo que había vuelto sale otra vez. */
export async function volverADescontar(ctx: EnServicio, cuenta: DeLaCuenta, renglon: DelRenglon): Promise<void> {
  const { organizacionId } = ctx.ambito;
  await repoInsumos.apartarUniones(ctx.tx, organizacionId, 'mover');
  const { gasta, regresado } = await repoGastoVendido.leerGasto(ctx.tx, organizacionId, renglon.id);
  if (!regresado) return;
  await mover(ctx, cuenta, 'salida_venta', [{ ...renglon, gasta }]);
  await repoGastoVendido.marcarRegresado(ctx.tx, organizacionId, renglon.id, false);
}

async function mover(
  { tx, ambito, ahora }: EnServicio,
  cuenta: DeLaCuenta,
  tipo: 'salida_venta' | 'cancelacion',
  gastos: readonly Gasto[],
): Promise<void> {
  const signo = tipo === 'salida_venta' ? '-' : '';
  const movimientos = gastos.flatMap(({ id, cantidad: piezas, gasta }) =>
    gasta.map(({ insumoId, cantidad }) => ({
      insumoId,
      tipo,
      cantidad: veces(cantidad, `${signo}${piezas}`),
      renglonId: id,
      referencia: { tipo: 'orden' as const, id: cuenta.id },
    })),
  );
  if (movimientos.length === 0) return;
  const { organizacionId, empleoId } = ambito;
  const almacenId = await repoExistencias.almacenDe(tx, organizacionId, cuenta.sucursalId);
  await repoExistencias.moverExistencia(tx, { organizacionId, almacenId, empleadoId: empleoId, ahora }, movimientos);
}
