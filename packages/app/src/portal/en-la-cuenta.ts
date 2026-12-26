import type { OpcionesElegidas } from '@morphiqpos/contracts';
import { repoRenglones, type repoCuentas, type repoPortal, type repoPortalCarta } from '@morphiqpos/data';
import { notaConAlergia } from '@morphiqpos/domain/portal';

import type { Ajustes } from '../ajustes.ts';
import type { EnServicio } from '../mesas/apartar.ts';
import { leerCostos, RECETA_COMPLETA } from '../recetas/lo-que-cuesta.ts';
import { recalcularCuenta, type CuentaRecalculada } from '../venta/recalcular.ts';
import { apartarMedida } from './medida.ts';

/** Un renglón de un teléfono, listo para entrar a la comanda. */
export interface PorEntrar {
  readonly renglon: Pick<repoPortal.RenglonDelPortal, 'id' | 'lugarId' | 'cantidad' | 'nota' | 'precioCentavos'>;
  readonly platillo: Pick<repoPortalCarta.PlatilloDelMenu, 'id' | 'nombre' | 'costoCentavos' | 'medidas' | 'area'>;
  readonly elegidas: readonly OpcionesElegidas[];
  readonly precioCentavos: bigint;
}

/**
 * Pone en la cuenta lo que pidieron los teléfonos, cada renglón con de quién es y con la alergia de esa persona por
 * delante. No junta los iguales: la cuenta se divide con esto. Entra sin mandarse.
 */
export async function ponerEnLaCuenta(
  ctx: EnServicio,
  cuenta: repoCuentas.CuentaApartada,
  ajustes: Ajustes,
  lugares: readonly repoPortal.Lugar[],
  pedido: readonly PorEntrar[],
): Promise<CuentaRecalculada> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const alergias = new Map(lugares.map(({ id, alergia }) => [id, alergia]));
  const antes = await repoRenglones.leerRenglones(tx, organizacionId, cuenta.id);
  const ultimo = Math.max(0, ...antes.map(({ orden }) => orden));
  const cuesta = await leerCostos(ctx, cuenta.sucursalId, pedido.map(({ platillo }) => platillo.id));
  for (const [i, { renglon, platillo, precioCentavos, ...eligio }] of pedido.entries()) {
    const { medida, elegidas, recetaPb } = apartarMedida(platillo.medidas, eligio.elegidas);
    const lleva = { recetaPb: recetaPb ?? RECETA_COMPLETA, peso: null, llevar: false };
    await repoRenglones.agregarRenglon(
      tx,
      organizacionId,
      cuenta.id,
      ultimo + 1 + i,
      {
        productoId: platillo.id,
        nombre: platillo.nombre,
        cantidad: renglon.cantidad,
        precioCentavos,
        costoCentavos: cuesta(platillo, lleva),
        subtotalCentavos: precioCentavos * BigInt(renglon.cantidad),
        area: platillo.area,
        nota: notaConAlergia(renglon.nota, alergias.get(renglon.lugarId) ?? null),
        vaDespues: false,
        elegidas,
        medida,
        peso: null,
        paraLlevar: false,
      },
      ahora,
      renglon.id,
    );
  }
  return recalcularCuenta(ctx, cuenta, ajustes);
}
