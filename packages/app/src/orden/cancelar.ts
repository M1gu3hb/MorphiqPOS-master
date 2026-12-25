import type { CambioEnLaCuenta } from '@morphiqpos/contracts';
import { repoCocina, repoRenglones, repoSala } from '@morphiqpos/data';
import { estadoAlCancelar, permisoParaCambiar } from '@morphiqpos/domain/cocina';
import { partirLineaParaAnular } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { ponerAlDia } from '../cocina/al-dia.ts';
import { definirComando } from '../definicion.ts';
import { id, motivoEntrada, piezasEntrada } from '../entradas.ts';
import { elNegocioNo } from '../fallos.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { regresarLoCancelado } from '../inventario/vender.ts';
import { apartarCuenta, quien, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { decirQueCambio } from '../portal/avisar.ts';
import { comoQuedo, recalcularCuenta } from '../venta/recalcular.ts';
import { cambioEnLaCuenta } from '../venta/ver-cuenta.ts';
import { lineaNoEncontrada } from './guardar.ts';

/**
 * Deja de cobrar un platillo, o unas piezas de él, con su motivo. Si ya se mandó, lo autoriza gerencia.
 *
 * No lo borra: lo cancelado queda en la cuenta y, si la cocina no lo había servido, sale de su pantalla.
 */
export const cancelarRenglon = definirComando({
  nombre: 'orden.cancelar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes', lineaId: 'orden_lineas' },
  entrada: z.object({
    cuentaId: id,
    lineaId: id,
    /** Cuántas; sin decirlo, todas. */
    piezas: piezasEntrada.optional(),
    motivo: motivoEntrada,
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CambioEnLaCuenta> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { cuentaId, lineaId, motivo } = entrada;
    const { cuenta, mesas, ajustes } = await apartarCuenta(ctx, cuentaId);
    const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuentaId);
    const renglon = renglones.find((uno) => uno.id === lineaId && !uno.anulada);
    if (renglon === undefined) throw lineaNoEncontrada();
    const permiso = permisoParaCambiar(ambito.rol, 'cancelar', {
      estadoDeLaCuenta: cuenta.estado,
      enviado: renglon.enviado,
      esCortesia: renglon.cortesia !== null,
    });
    if (permiso === 'con_pin' && ajustes.reglas.cancela === 'gerencia') {
      throw elNegocioNo('Lo que ya se mandó sólo lo cancela gerencia.');
    }
    const autorizaId = exigirPermiso(ctx, permiso);

    const { anulada, restante } = partirLineaParaAnular(renglon, entrada.piezas?.toString());
    const canceladoId =
      restante === null
        ? renglon.id
        : await repoRenglones.apartarPiezas(tx, organizacionId, renglon.id, anulada, restante, ahora);
    await repoRenglones.anularRenglon(tx, organizacionId, canceladoId, { motivo, autorizaId, ahora });

    const platillos = (await repoCocina.platillosDeLaCuenta(tx, organizacionId, cuentaId)).filter(
      (platillo) => platillo.renglonId === canceladoId,
    );
    // Lo que no pasa por cocina tampoco se empezó.
    if (platillos.every(({ estado }) => estado === 'pendiente')) {
      await regresarLoCancelado(ctx, cuenta, { id: canceladoId, cantidad: anulada.cantidad });
    }
    for (const platillo of platillos) {
      const estado = estadoAlCancelar(platillo.estado, true);
      if (estado === platillo.estado) continue;
      await repoCocina.escribirPlatillos(tx, organizacionId, [platillo.id], estado, ahora);
    }
    await ponerAlDia(ctx, cuentaId, mesas);
    const recalculada = await recalcularCuenta(ctx, cuenta, ajustes);
    await decirQueCambio(ctx, cuentaId, [renglon]);
    const cancelado = {
      renglon_id: canceladoId,
      producto: renglon.nombre,
      cantidad: anulada.cantidad,
      total_centavos: String(anulada.totalCentavos),
      estaba: renglon.enviado ? renglon.estadoPreparacion : 'sin_mandar',
    };
    await repoSala.anotarMovimiento(
      tx,
      { sucursalId: cuenta.sucursalId, tipo: 'anulacion_linea', cuentaId, motivo, lineas: [cancelado] },
      quien(ctx),
    );
    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        cancelado,
        ...comoQuedo(recalculada),
      },
    });
    return { ...(await cambioEnLaCuenta(ctx, cuentaId, ajustes, recalculada)), canceladoId };
  },
});
