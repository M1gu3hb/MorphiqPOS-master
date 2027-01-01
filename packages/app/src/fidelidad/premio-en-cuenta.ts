import { CODIGOS_ERROR, ErrorDominio, type PremioEnLaCuenta } from '@morphiqpos/contracts';
import { repoFidelidad, repoRenglones } from '@morphiqpos/data';
import { permisoParaCambiar } from '@morphiqpos/domain/cocina';
import { darCortesia, partirLineaParaAnular } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { lineaNoEncontrada } from '../orden/guardar.ts';
import { comoQuedo, recalcularCuenta } from '../venta/recalcular.ts';
import { cambioEnLaCuenta } from '../venta/ver-cuenta.ts';
import { loQueSePide, sacarPremio } from './canjear.ts';
import { tomarTarjeta } from './en-la-mano.ts';

const UNA = '1';

/**
 * Usa un premio en una cuenta por cobrar: una pieza de ese renglón queda de cortesía, y así sale en Corte y en Ventas como
 * lo que es, algo que se regaló. El permiso es el del premio, no el de la cortesía; si no es el platillo que el premio dice,
 * lo autoriza gerencia.
 *
 * Quitar esa cortesía, o cancelar el cobro de la cuenta, le regresa el premio a su tarjeta (ver `regresar-premio.ts`).
 */
export const usarPremioEnCuenta = definirComando({
  nombre: 'fidelidad.premio_en_cuenta',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes', lineaId: 'orden_lineas' },
  entrada: z.object({ cuentaId: id, lineaId: id, ...loQueSePide }),
  ejecutar: async (ctx: Contexto, { cuentaId, lineaId, tarjeta, ...pide }): Promise<PremioEnLaCuenta> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, rol } = ambito;
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    const renglones = await repoRenglones.leerRenglones(tx, organizacionId, cuentaId);
    const renglon = renglones.find((uno) => uno.id === lineaId && !uno.anulada);
    if (renglon === undefined) throw lineaNoEncontrada();
    const { enviado } = renglon;
    const esCortesia = renglon.cortesia !== null;
    // Que se pueda invitar: ya se mandó y la cuenta sigue por cobrar. Quién puede lo dice el premio.
    permisoParaCambiar(rol, 'cortesia', { estadoDeLaCuenta: cuenta.estado, enviado, esCortesia });
    if (esCortesia) throw new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, 'Ese platillo ya es cortesía: no se cobra.');

    const mano = await tomarTarjeta(ctx, tarjeta, cuenta.sucursalId);
    const { hecho, nombre, responde, suya, otroPlatillo } = await sacarPremio(ctx, mano, {
      ...pide,
      cuentaId,
      platillo: renglon.nombre,
    });
    const { anulada: gratis, restante } = partirLineaParaAnular(renglon, Number(renglon.cantidad) > 1 ? UNA : undefined);
    const renglonId =
      restante === null
        ? renglon.id
        : await repoRenglones.apartarPiezas(tx, organizacionId, renglon.id, gratis, restante, ahora);
    const cortesia = darCortesia(null, { motivo: `Premio: ${nombre}`, autorizoId: responde });
    await repoRenglones.escribirCortesia(tx, organizacionId, renglonId, cortesia, ahora);
    await repoFidelidad.usar(tx, organizacionId, renglonId, hecho.movimiento);

    const recalculada = await recalcularCuenta(ctx, cuenta, ajustes);
    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        renglonId,
        producto: renglon.nombre,
        cantidad: gratis.cantidad,
        valorCentavos: String(gratis.subtotalCentavos),
        premio: nombre,
        movimiento: hecho.movimiento,
        cuanto: hecho.cuanto,
        saldo: hecho.saldo,
        ...(suya && { enLaSuya: true }),
        ...(otroPlatillo && { otroPlatillo }),
        ...comoQuedo(recalculada),
      },
    });
    return { ...(await cambioEnLaCuenta(ctx, cuentaId, ajustes, recalculada)), renglonId, tarjeta: hecho };
  },
});
