import type { CambioEnLaCuenta, CuentaEnPantalla } from '@morphiqpos/contracts';
import { repoCuentaEnPantalla } from '@morphiqpos/data';
import { centavos } from '@morphiqpos/domain/dinero';
import { folioVisible, type ReglaImpuesto } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { cuentaNoEncontrada, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { ivaDentroDe } from './iva.ts';
import { estaTopado, type CuentaRecalculada } from './recalcular.ts';

/** El descuento con el que se ve la cuenta, y si su tope lo tiene recortado. */
function descuentoEnPantalla({
  descuento,
  renglones,
}: repoCuentaEnPantalla.CuentaLeida): CuentaEnPantalla['descuento'] {
  if (descuento === null) return null;
  const base = renglones
    .filter((renglon) => renglon.cancelado === null && renglon.cortesia === null)
    .reduce((suma, { valorCentavos }) => suma + BigInt(valorCentavos), 0n);
  const { tipo, valor, montoCentavos } = descuento;
  return {
    ...descuento,
    topado: estaTopado({ tipo, valor: BigInt(valor) }, base, BigInt(montoCentavos)),
  };
}

/**
 * El IVA de la cuenta. La que no lo trae usa el que suponía el motor viejo, si con él sale lo que se le cobró; si
 * el negocio ya cambió, se dice sólo lo que se sabe por sus importes.
 */
function ivaDe(
  { iva, impuestosCentavos, ...cuenta }: repoCuentaEnPantalla.CuentaLeida,
  impuesto: ReglaImpuesto,
): CuentaEnPantalla['iva'] {
  if (iva !== null) return iva;
  const total = centavos(BigInt(cuenta.totalCentavos));
  const suma = cuenta.subtotalCentavos - cuenta.cortesiasCentavos - (cuenta.descuento?.montoCentavos ?? 0);
  const incluido = cuenta.totalCentavos === suma;
  const esElDeHoy =
    impuestosCentavos === aNumero(ivaDentroDe(total, impuesto.tasaPuntosBase)) &&
    (impuestosCentavos === 0 || incluido === impuesto.incluidoEnPrecio);
  return esElDeHoy
    ? { puntosBase: impuesto.tasaPuntosBase, incluido: impuesto.incluidoEnPrecio }
    : { puntosBase: null, incluido };
}

export async function cuentaEnPantalla(
  { tx, ambito }: Contexto,
  cuentaId: string,
  { impuestoSinAnotar, prefijo, zona }: Ajustes,
): Promise<CuentaEnPantalla> {
  const leida = await repoCuentaEnPantalla.leerCuenta(tx, ambito.organizacionId, cuentaId, zona);
  if (leida === null) throw cuentaNoEncontrada();
  const { serie, folio, ...cuenta } = leida;
  const iva = ivaDe(leida, impuestoSinAnotar);
  return {
    ...cuenta,
    iva,
    descuento: descuentoEnPantalla(leida),
    impuestoIncluido: iva.incluido,
    folio: folioVisible(serie, folio, prefijo),
  };
}

/** La respuesta de un cambio: la cuenta como quedó y qué le pasó a su descuento. */
export async function cambioEnLaCuenta(
  ctx: Contexto,
  cuentaId: string,
  ajustes: Ajustes,
  { descuentoQuitado, descuentoTopadoCentavos }: Omit<CuentaRecalculada, 'totalCentavos'>,
): Promise<CambioEnLaCuenta> {
  return {
    cuenta: await cuentaEnPantalla(ctx, cuentaId, ajustes),
    descuentoQuitado,
    descuentoTopadoCentavos: descuentoTopadoCentavos === null ? null : aNumero(descuentoTopadoCentavos),
  };
}

export const verCuenta = definirComando({
  nombre: 'cuenta.ver',
  entidad: 'orden',
  escribe: false,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes' },
  entrada: z.object({ cuentaId: id }),
  ejecutar: async (ctx: Contexto, { cuentaId }) =>
    cuentaEnPantalla(
      ctx,
      cuentaId,
      await leerAjustes(ctx.tx, ctx.ambito.organizacionId, ctx.ahora),
    ),
});
