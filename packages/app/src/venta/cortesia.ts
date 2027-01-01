import type { CambioEnLaCuenta } from '@morphiqpos/contracts';
import { repoRenglones } from '@morphiqpos/data';
import { permisoParaCambiar } from '@morphiqpos/domain/cocina';
import { darCortesia } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id, motivoEntrada } from '../entradas.ts';
import { regresarElDelRenglon } from '../fidelidad/regresar-premio.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { lineaNoEncontrada } from '../orden/guardar.ts';
import { comoQuedo, recalcularCuenta } from './recalcular.ts';
import { cambioEnLaCuenta } from './ver-cuenta.ts';

/** Regala un renglón ya mandado, con su motivo; o, con `null`, deja de regalarlo. */
export const ponerCortesia = definirComando({
  nombre: 'cuenta.cortesia',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes', lineaId: 'orden_lineas' },
  entrada: z.object({
    cuentaId: id,
    lineaId: id,
    cortesia: z.strictObject({ motivo: motivoEntrada }).nullable(),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CambioEnLaCuenta> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, rol } = ambito;
    const { cuentaId, lineaId } = entrada;
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuentaId);
    const renglon = renglones.find((uno) => uno.id === lineaId && !uno.anulada);
    if (renglon === undefined) throw lineaNoEncontrada();
    const autorizoId = exigirPermiso(
      ctx,
      permisoParaCambiar(rol, entrada.cortesia === null ? 'quitar_cortesia' : 'cortesia', {
        estadoDeLaCuenta: cuenta.estado,
        enviado: renglon.enviado,
        esCortesia: renglon.cortesia !== null,
      }),
    );
    const cortesia =
      entrada.cortesia === null
        ? null
        : darCortesia(renglon.cortesia, { motivo: entrada.cortesia.motivo, autorizoId });
    // Un segundo toque deja la primera, con su hora.
    if (cortesia !== renglon.cortesia) {
      await repoRenglones.escribirCortesia(tx, organizacionId, lineaId, cortesia, ahora);
    }
    // Si era un premio de su tarjeta, no lo usó.
    const premioRegresado = cortesia === null ? await regresarElDelRenglon(ctx, lineaId, ajustes.hoy) : null;
    const recalculada = await recalcularCuenta(ctx, cuenta, ajustes);
    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        renglonId: lineaId,
        producto: renglon.nombre,
        cantidad: renglon.cantidad,
        valorCentavos: String(renglon.subtotalCentavos),
        cortesia: cortesia && { motivo: cortesia.motivo },
        ...(premioRegresado !== null && { premioRegresado }),
        ...comoQuedo(recalculada),
      },
    });
    return cambioEnLaCuenta(ctx, cuentaId, ajustes, recalculada);
  },
});
