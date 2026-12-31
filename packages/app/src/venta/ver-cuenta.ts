import type { CambioEnLaCuenta, CuentaEnPantalla, PagoEnPantalla } from '@morphiqpos/contracts';
import { repoCuentaEnPantalla } from '@morphiqpos/data';
import { seDevuelveDeUnToque } from '@morphiqpos/domain/caja';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { centavos } from '@morphiqpos/domain/dinero';
import { cajaPendienteDeCorte } from '@morphiqpos/domain/tiempo';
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

/** Cómo se quita cada pago desde este aparato, mientras la cuenta se sigue cobrando. */
function comoSeQuita(
  { ambito, ahora }: Contexto,
  ajustes: Ajustes,
  { cajaAbierta, propinaEntregada, devuelto, metodo }: repoCuentaEnPantalla.PagoLeido,
): PagoEnPantalla['sePuedeQuitar'] {
  if (devuelto) return 'no';
  const enSuCaja =
    cajaAbierta?.terminalId === ambito.terminalId &&
    !cajaPendienteDeCorte(new Date(cajaAbierta.abiertaEn), ahora, ajustes);
  const propinaEntregadaCentavos = propinaEntregada ? 1n : 0n;
  return seDevuelveDeUnToque({ metodo, enSuCaja, propinaEntregadaCentavos }) ? 'toque' : 'permiso';
}

/** Mientras sigue abierta, hasta donde alcanza; ya cerrada, lo que de verdad pagó. */
function anticipoEnPantalla(
  anticipos: repoCuentaEnPantalla.CuentaLeida['anticipos'],
  sinCobrar: number,
): CuentaEnPantalla['anticipo'] {
  if (anticipos.length === 0) return null;
  const centavosDe = (cual: 'centavos' | 'usadoCentavos') => anticipos.reduce((suma, uno) => suma + (uno[cual] ?? 0), 0);
  const centavos = centavosDe('centavos');
  const usadoCentavos = anticipos.some((uno) => uno.usadoCentavos === null)
    ? Math.min(centavos, sinCobrar)
    : centavosDe('usadoCentavos');
  return { centavos, usadoCentavos, sobraCentavos: centavos - usadoCentavos, folios: anticipos.map(({ folio }) => folio) };
}

/** Lo que ya se pagó y lo que falta. De una cobrada o cancelada no falta nada, y sus pagos no se quitan. */
function loPagado(
  ctx: Contexto,
  ajustes: Ajustes,
  { estado, totalCentavos, partes, pagos, anticipos }: repoCuentaEnPantalla.CuentaLeida,
): Pick<CuentaEnPantalla, 'partes' | 'pagos' | 'faltaCentavos' | 'anticipo'> {
  const porCobrar = cuentaPorCobrar(estado);
  const vigentes = pagos.filter((pago) => !pago.devuelto);
  const falta = (total: number, suyos: typeof vigentes) =>
    porCobrar ? total - suyos.reduce((suma, pago) => suma + pago.montoCentavos, 0) : 0;
  const anticipo = anticipoEnPantalla(anticipos, falta(totalCentavos, vigentes));
  return {
    anticipo,
    faltaCentavos: falta(totalCentavos, vigentes) - (porCobrar ? (anticipo?.usadoCentavos ?? 0) : 0),
    partes: partes.map((parte) => ({
      ...parte,
      faltaCentavos: parte.pagada
        ? 0
        : falta(parte.totalCentavos, vigentes.filter((pago) => pago.parte === parte.indice)),
    })),
    pagos: pagos.map((pago) => {
      const { cajaAbierta, propinaEntregada: _propina, ...visto } = pago;
      const sePuedeQuitar = porCobrar ? comoSeQuita(ctx, ajustes, pago) : 'no';
      return {
        ...visto,
        caja: cajaAbierta && { id: cajaAbierta.id, nombre: cajaAbierta.nombre },
        sePuedeQuitar,
      };
    }),
  };
}

export async function cuentaEnPantalla(
  ctx: Contexto,
  cuentaId: string,
  ajustes: Ajustes,
): Promise<CuentaEnPantalla> {
  const { tx, ambito, ahora } = ctx;
  const { impuestoSinAnotar, prefijo, zona } = ajustes;
  const leida = await repoCuentaEnPantalla.leerCuenta(tx, ambito.organizacionId, cuentaId, zona, ahora);
  if (leida === null) throw cuentaNoEncontrada();
  const { serie, folio, anticipos: _anticipos, ...cuenta } = leida;
  const iva = ivaDe(leida, impuestoSinAnotar);
  return {
    ...cuenta,
    ...loPagado(ctx, ajustes, leida),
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
