import { CODIGOS_ERROR, ErrorDominio, type CambioEnLaCuenta } from '@morphiqpos/contracts';
import { repoCocina, repoRenglones } from '@morphiqpos/data';
import { permisoParaCambiar, seAlcanzaADeshacer } from '@morphiqpos/domain/cocina';
import { z } from 'zod';

import { ponerAlDia } from '../cocina/al-dia.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { decirQueCambio } from '../portal/avisar.ts';
import { comoQuedo, recalcularCuenta } from '../venta/recalcular.ts';
import { conElQueSeQuito } from '../venta/regresar-descuento.ts';
import { cambioEnLaCuenta } from '../venta/ver-cuenta.ts';
import { lineaNoEncontrada } from './guardar.ts';

/**
 * «Deshacer» de cancelar: el platillo se vuelve a cobrar, regresa a la cocina donde iba, y con él el descuento que su
 * cancelación le quitó a la cuenta. No pide PIN: la cuenta sube, y el descuento es el mismo que ya se había autorizado.
 */
export const regresarRenglon = definirComando({
  nombre: 'orden.regresar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes', lineaId: 'orden_lineas' },
  entrada: z.object({ cuentaId: id, lineaId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId, lineaId }): Promise<CambioEnLaCuenta> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { cuenta, mesas, ajustes } = await apartarCuenta(ctx, cuentaId);
    const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuentaId);
    const renglon = renglones.find((uno) => uno.id === lineaId);
    if (renglon === undefined) throw lineaNoEncontrada();
    exigirPermiso(
      ctx,
      permisoParaCambiar(ambito.rol, 'agregar', {
        estadoDeLaCuenta: cuenta.estado,
        enviado: renglon.enviado,
        esCortesia: false,
      }),
    );
    const { anuladaEn } = renglon;
    // Otro toque ya lo regresó.
    if (anuladaEn === null) {
      ctx.auditar({ entidadId: cuentaId, payload: { regresado: null } });
      return cambioEnLaCuenta(ctx, cuentaId, ajustes, { descuentoQuitado: null, descuentoTopadoCentavos: null });
    }
    if (!seAlcanzaADeshacer(anuladaEn, ahora)) {
      throw new ErrorDominio(
        CODIGOS_ERROR.ORDEN_NO_EDITABLE,
        'Ya pasó un rato desde que se canceló: pídelo otra vez.',
      );
    }

    await repoRenglones.regresarRenglon(tx, organizacionId, lineaId, ahora);
    await repoCocina.regresarCancelados(tx, organizacionId, lineaId, ahora);
    await ponerAlDia(ctx, cuentaId, mesas);
    const seFueConEl = cuenta.descuentoQuitado?.en.getTime() === anuladaEn.getTime();
    const recalculada = await recalcularCuenta(
      ctx,
      seFueConEl ? conElQueSeQuito(cuenta, ajustes, ahora) : cuenta,
      ajustes,
    );
    await decirQueCambio(ctx, cuentaId, [renglon]);
    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        regresado: { renglon_id: lineaId, producto: renglon.nombre, cantidad: renglon.cantidad },
        ...comoQuedo(recalculada),
      },
    });
    return cambioEnLaCuenta(ctx, cuentaId, ajustes, recalculada);
  },
});
