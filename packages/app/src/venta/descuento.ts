import { CODIGOS_ERROR, ErrorDominio, type CambioEnLaCuenta } from '@morphiqpos/contracts';
import { repoRenglones, type repoCuentas } from '@morphiqpos/data';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { evaluarDescuento, puedeAutorizar } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import type { Ajustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { TOPE_CENTAVOS, id, motivoEntrada } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { enCentavos, loQueSuma, recalcularCuenta } from './recalcular.ts';
import { topesDelNegocio } from './topes.ts';
import { cambioEnLaCuenta } from './ver-cuenta.ts';

const CIEN_POR_CIENTO = 10_000;

/** Quién responde por un descuento y hasta cuánto puede: quien lo pide, si le alcanza, o quien pone su PIN y lo cubre. */
async function quienResponde(
  ctx: Contexto,
  { venta }: Ajustes,
  montoCentavos: bigint,
  base: bigint,
): Promise<Pick<repoCuentas.DescuentoDeCuenta, 'autorizaId' | 'tope'>> {
  const { empleoId, organizacionId, rol: elSuyo } = ctx.ambito;
  const topeDe = await topesDelNegocio(ctx.tx, organizacionId, venta);
  const { veredicto } = evaluarDescuento({
    baseCentavos: base,
    descuentoCentavos: montoCentavos,
    tope: topeDe(elSuyo),
  });
  if (veredicto === 'libre') return { autorizaId: empleoId, tope: topeDe(elSuyo) };
  const autorizaId = exigirPermiso(ctx, 'con_pin', (rol) => puedeAutorizar(montoCentavos, base, topeDe(rol)));
  return { autorizaId, tope: topeDe(ctx.autoriza?.rol ?? elSuyo) };
}

/** Pone el descuento de una cuenta, lo cambia o, con `null`, lo quita. */
export const descontar = definirComando({
  nombre: 'cuenta.descontar',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({
    cuentaId: id,
    descuento: z
      .discriminatedUnion('tipo', [
        z.strictObject({
          tipo: z.literal('porcentaje'),
          /** En puntos base: 1000 es 10 %. */
          valor: z.number().int().min(1).max(CIEN_POR_CIENTO),
          motivo: motivoEntrada,
        }),
        z.strictObject({
          tipo: z.literal('monto'),
          valor: z.number().int().min(1).max(TOPE_CENTAVOS),
          motivo: motivoEntrada,
        }),
      ])
      .nullable(),
  }),
  ejecutar: async (ctx: Contexto, { cuentaId, descuento }): Promise<CambioEnLaCuenta> => {
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    if (!cuentaPorCobrar(cuenta.estado)) {
      throw new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, 'Esa cuenta ya se cobró o se canceló.');
    }
    if (descuento !== null && !ajustes.venta.descuentosActivos) {
      throw new ErrorDominio(CODIGOS_ERROR.DESCUENTOS_APAGADOS, 'Este negocio no hace descuentos.');
    }
    const nuevo = descuento === null ? null : { ...descuento, valor: BigInt(descuento.valor) };
    const renglones = await repoRenglones.leerRenglones(ctx.tx, ctx.ambito.organizacionId, cuentaId);
    const { base } = loQueSuma(renglones.filter((renglon) => !renglon.anulada));
    const montoCentavos = enCentavos(nuevo, base);
    const recalculada = await recalcularCuenta(
      ctx,
      cuenta,
      ajustes,
      nuevo && {
        ...nuevo,
        pideId: ctx.ambito.empleoId,
        ...(await quienResponde(ctx, ajustes, montoCentavos, base)),
      },
    );
    ctx.auditar({
      entidadId: cuentaId,
      payload: {
        descuento,
        montoCentavos: String(montoCentavos),
        antes: cuenta.descuento && { tipo: cuenta.descuento.tipo, valor: String(cuenta.descuento.valor) },
        totalCentavos: String(recalculada.totalCentavos),
      },
    });
    return cambioEnLaCuenta(ctx, cuentaId, ajustes, recalculada);
  },
});
