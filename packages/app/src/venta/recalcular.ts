import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import {
  repoCobros,
  repoCuentas,
  repoDescuentoQuitado,
  repoRenglones,
  type Transaccion,
} from '@morphiqpos/data';
import { aplicarPorcentaje, centavos, porCantidad, repartirPorPesos } from '@morphiqpos/domain/dinero';
import {
  calcularTotales,
  importeACobrar,
  porQueSeQuitaElDescuento,
  repartirDescuento,
  repartirLoDevuelto,
  repartirOtraVez,
  type PorqueSeQuita,
} from '@morphiqpos/domain/venta';

import type { Ajustes } from '../ajustes.ts';
import { enPesos } from '../entradas.ts';
import type { EnServicio } from '../mesas/apartar.ts';
import { anticipoDe } from './anticipo.ts';
import { topeDeQuien } from './topes.ts';

/**
 * Lo que suma una cuenta, guardado en sus renglones y en ella. Se llama después de CADA cambio, con la
 * cuenta apartada: es el único lugar que escribe un total.
 */
export interface CuentaRecalculada {
  readonly totalCentavos: bigint;
  /** Por qué se quitó el descuento que traía, o nulo si sigue o no había. */
  readonly descuentoQuitado: PorqueSeQuita | null;
  /** En cuánto se quedó, si este cambio hizo que el tope de quien lo puso lo recortara. */
  readonly descuentoTopadoCentavos: bigint | null;
}

type Descuento = repoCuentas.DescuentoDeCuenta;

/**
 * `nuevo`: el descuento que se acaba de autorizar para esta cuenta, o nulo para quitar el que tenía. `bajaron`: de los
 * renglones que acaban de seguir a la carta, cuánto bajó cada pieza.
 */
export async function recalcularCuenta(
  ctx: EnServicio,
  cuenta: Pick<repoCuentas.CuentaApartada, 'id' | 'descuento' | 'iva'>,
  { impuestoSinAnotar, venta }: Ajustes,
  nuevo?: Descuento | null,
  bajaron: ReadonlyMap<string, bigint> = new Map(),
): Promise<CuentaRecalculada> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  // Con el que se abrió. A la que no lo trae se le anota desde aquí, para que ya no brinque.
  const impuesto = cuenta.iva ?? impuestoSinAnotar;
  const renglones = (await repoRenglones.leerRenglones(tx, organizacionId, cuenta.id)).filter(
    (renglon) => !renglon.anulada,
  );

  const { importes, base } = loQueSuma(renglones);
  const { descuento, montoCentavos, quitado, recortado } =
    nuevo === undefined
      ? await elQueTenia(tx, organizacionId, cuenta.descuento, { base, antes: base + loQueBajo(renglones, bajaron) }, venta)
      : { descuento: nuevo, montoCentavos: enCentavos(nuevo, base), quitado: null, recortado: false };
  const reparto = repartirDescuento(montoCentavos, importes);

  const lineas = renglones.map((r, i) => ({
    subtotalCentavos: centavos(r.subtotalCentavos),
    descuentoCentavos: r.cortesia === null ? centavos(reparto[i] ?? 0n) : centavos(r.subtotalCentavos),
    costoCentavos: porCantidad(r.costoCentavos, r.cantidad),
  }));
  const totales = calcularTotales(lineas, impuesto);
  const pagos = await repoCobros.pagosVigentes(tx, organizacionId, cuenta.id);
  exigirQueCubraLoPagado(totales.totalCentavos, pagos);

  // La utilidad va sin IVA: ese dinero es del SAT. Si el precio ya lo trae, a cada renglón se le quita el suyo.
  const netos = lineas.map((l) => l.subtotalCentavos - l.descuentoCentavos);
  const ivaDentro = impuesto.incluidoEnPrecio ? totales.impuestosCentavos : centavos(0n);
  const ivas = repartirPorPesos(ivaDentro, netos.map(Number));
  await repoRenglones.escribirImportes(
    tx,
    organizacionId,
    renglones.map(({ id }, i) => ({
      id,
      descuentoCentavos: lineas[i]?.descuentoCentavos ?? 0n,
      totalCentavos: netos[i] ?? 0n,
      utilidadCentavos: (netos[i] ?? 0n) - (ivas[i] ?? 0n) - (lineas[i]?.costoCentavos ?? 0n),
    })),
    ahora,
  );

  const { usadoCentavos } = await anticipoDe(ctx, cuenta.id, totales.totalCentavos - sumaDe(pagos));
  await repartirDeNuevo(tx, organizacionId, cuenta.id, totales.totalCentavos - usadoCentavos, pagos);
  const sinIva = totales.totalCentavos - totales.impuestosCentavos;
  const utilidad = sinIva - totales.costoTotalCentavos;
  await repoCuentas.escribirCuenta(
    tx,
    organizacionId,
    cuenta.id,
    {
      subtotal_centavos: totales.subtotalCentavos,
      descuento_centavos: totales.descuentoCentavos,
      impuestos_centavos: totales.impuestosCentavos,
      total_centavos: totales.totalCentavos,
      costo_total_centavos: totales.costoTotalCentavos,
      utilidad_centavos: utilidad,
      margen_bp: margen(utilidad, sinIva),
      iva_bp: impuesto.tasaPuntosBase,
      iva_incluido: impuesto.incluidoEnPrecio,
      ...columnasDelDescuento(descuento),
      ...porSiSeDeshace(quitado === null ? null : cuenta.descuento, descuento ?? nuevo, ahora),
    },
    ahora,
  );
  return {
    totalCentavos: totales.totalCentavos,
    descuentoQuitado: quitado,
    descuentoTopadoCentavos: recortado ? montoCentavos : null,
  };
}

/**
 * Lo que ya se había repartido entre personas no vale para otra cuenta: se suelta. Sólo si alguien ya pagó y los
 * demás iban parejo, lo que queda se vuelve a repartir entre ellos.
 */
async function repartirDeNuevo(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  totalCentavos: bigint,
  pagos: readonly repoCobros.PagoCobrado[],
): Promise<void> {
  const partes =
    pagos.length === 0 ? [] : await repoCuentas.leerPartes(tx, organizacionId, cuentaId);
  await repartirEntreLosQueFaltan(
    tx,
    organizacionId,
    { cuentaId, totalCentavos, partes, pagos },
    repartirOtraVez,
  );
}

/** Se devolvió un pago: lo que falta es más, y se reparte entre las partes que no han pagado. El total va sin su anticipo. */
export async function repartirTrasDevolver(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  totalCentavos: bigint,
  pagos: readonly repoCobros.PagoCobrado[],
): Promise<void> {
  const partes = await repoCuentas.leerPartes(tx, organizacionId, cuentaId);
  if (partes.length === 0) return;
  await repartirEntreLosQueFaltan(
    tx,
    organizacionId,
    { cuentaId, totalCentavos, partes, pagos },
    repartirLoDevuelto,
  );
}

/** Deja a cada parte sin pagar con lo que le toca. Si `como` no puede, la cuenta queda sin dividir. */
async function repartirEntreLosQueFaltan(
  tx: Transaccion,
  organizacionId: string,
  { cuentaId, totalCentavos, partes, pagos }: {
    readonly cuentaId: string;
    readonly totalCentavos: bigint;
    readonly partes: readonly repoCuentas.ParteDeCuenta[];
    readonly pagos: readonly repoCobros.PagoCobrado[];
  },
  como: typeof repartirOtraVez,
): Promise<void> {
  const quedan = partes
    .filter((parte) => parte.pagadaEn === null)
    .map((parte) => ({
      ...parte,
      pagadoCentavos: sumaDe(pagos.filter((pago) => pago.parte === parte.indice)),
    }));
  // Entre los que quedan pagan todo, menos lo que ya pagaron los demás.
  const deLosQueQuedan = quedan.reduce((suma, parte) => suma + parte.pagadoCentavos, 0n);
  const lesToca = totalCentavos - (sumaDe(pagos) - deLosQueQuedan);
  const nuevos = como(quedan, lesToca);
  const total = (indice: number) => nuevos?.[quedan.findIndex((parte) => parte.indice === indice)];
  await repoCuentas.guardarPartes(
    tx,
    organizacionId,
    cuentaId,
    nuevos === null
      ? []
      : partes.map((parte) => ({ ...parte, totalCentavos: total(parte.indice) ?? parte.totalCentavos })),
  );
}

/** Lo que suman unos pagos, sin su propina. */
export const sumaDe = (pagos: readonly repoCobros.PagoCobrado[]): bigint =>
  pagos.reduce((suma, pago) => suma + pago.montoCentavos, 0n);

/** Lo pagado no se mueve: la cuenta puede quedar justo en eso, pero no en menos. */
function exigirQueCubraLoPagado(totalCentavos: bigint, pagos: readonly repoCobros.PagoCobrado[]): void {
  const pagado = sumaDe(pagos);
  if (totalCentavos >= pagado) return;
  throw new ErrorDominio(
    CODIGOS_ERROR.ORDEN_NO_EDITABLE,
    `De esta cuenta ya se pagaron ${enPesos(pagado)}: no puede quedar en menos. Primero devuelve un pago.`,
    { pagadoCentavos: String(pagado), totalCentavos: String(totalCentavos) },
  );
}

/** Cómo quedó la cuenta, para la auditoría de lo que la cambió. */
export function comoQuedo({
  totalCentavos,
  descuentoQuitado,
  descuentoTopadoCentavos: topado,
}: CuentaRecalculada) {
  return {
    totalCentavos: String(totalCentavos),
    descuentoQuitado,
    descuentoTopadoCentavos: topado === null ? null : String(topado),
  };
}

interface DescuentoVigente {
  readonly descuento: Descuento | null;
  readonly montoCentavos: bigint;
  readonly quitado: PorqueSeQuita | null;
  /** El tope lo acaba de recortar. Si ya venía recortado, no se vuelve a decir. */
  readonly recortado: boolean;
}

/** Lo que la carta le bajó a lo que sigue en la cuenta. Una cortesía suma cero: no cuenta. */
const loQueBajo = (renglones: readonly repoRenglones.Renglon[], bajaron: ReadonlyMap<string, bigint>): bigint =>
  renglones.reduce((suma, { id, cantidad, cortesia }) => {
    const porPieza = cortesia === null ? bajaron.get(id) : undefined;
    return porPieza === undefined ? suma : suma + porPieza * BigInt(Number(cantidad));
  }, 0n);

/**
 * Qué queda del descuento que ya tenía la cuenta después de un cambio. El de monto se conserva entero o se quita; sólo
 * si dejó de caber porque la carta bajó (`antes`: lo que sumaría con los precios de antes), se topa. El de porcentaje
 * sigue a la cuenta, pero sin pasar de lo que podía autorizar quien lo puso, el día que lo puso: para más, se vuelve a
 * pedir.
 */
async function elQueTenia(
  tx: Transaccion,
  organizacionId: string,
  descuento: repoCuentas.DescuentoPuesto | null,
  { base, antes }: { readonly base: bigint; readonly antes: bigint },
  venta: Ajustes['venta'],
): Promise<DescuentoVigente> {
  if (descuento === null) return { descuento, montoCentavos: 0n, quitado: null, recortado: false };
  const quitarlo = (quitado: PorqueSeQuita): DescuentoVigente => ({
    descuento: null,
    montoCentavos: 0n,
    quitado,
    recortado: false,
  });
  const pedido = enCentavos(descuento, base);
  const tope = await topeDeQuien(tx, organizacionId, descuento, venta);
  const conSuTope = { ...descuento, tope };
  if (descuento.tipo === 'monto') {
    const quitado = porQueSeQuitaElDescuento(pedido, base, [tope]);
    if (quitado === null) return { descuento: conSuTope, montoCentavos: pedido, quitado, recortado: false };
    // Lo que ya se daba, que puede venir topado, ¿cabía con los precios de antes?
    const cabia = porQueSeQuitaElDescuento(descuento.montoCentavos, antes, [tope]) === null;
    if (!cabia || (tope !== null && loMasQuePuede(tope, base) >= base)) return quitarlo(quitado);
  }
  if (tope === null) return quitarlo('sin_quien_lo_respalde');
  const permitido = loMasQuePuede(tope, base);
  if (pedido <= permitido) {
    return { descuento: conSuTope, montoCentavos: pedido, quitado: null, recortado: false };
  }
  if (permitido <= 0n) return quitarlo('ya_no_cabe_en_el_tope');
  const recortado = !estaTopado(descuento, descuento.baseCentavos, descuento.montoCentavos);
  return { descuento: conSuTope, montoCentavos: permitido, quitado: null, recortado };
}

/** Lo más que autoriza ese tope para una cuenta que suma eso. */
function loMasQuePuede({ topeBp, topeCentavos }: NonNullable<Descuento['tope']>, base: bigint): bigint {
  const enPorcentaje = aplicarPorcentaje(centavos(base), topeBp);
  return topeCentavos !== null && topeCentavos < enPorcentaje ? topeCentavos : enPorcentaje;
}

/** ¿Se está dando menos de lo que dice? Sólo pasa si el tope de quien lo puso lo recortó. */
export function estaTopado(
  descuento: Pick<Descuento, 'tipo' | 'valor'>,
  base: bigint,
  montoCentavos: bigint,
): boolean {
  return montoCentavos < enCentavos(descuento, base);
}

/** Lo que suma cada renglón antes del descuento, y todos. Lo cancelado no llega aquí. */
export function loQueSuma(renglones: readonly repoRenglones.Renglon[]) {
  // Una cortesía vale lo suyo y suma cero: tampoco carga con el descuento de los demás.
  const importes = renglones.map((r) =>
    importeACobrar({ valorCentavos: centavos(r.subtotalCentavos), cortesia: r.cortesia }),
  );
  return { importes, base: importes.reduce((suma, importe) => suma + importe, 0n) };
}

/** De cuánto es un descuento sobre lo que suma la cuenta. */
export function enCentavos(descuento: Pick<Descuento, 'tipo' | 'valor'> | null, base: bigint): bigint {
  if (descuento === null) return 0n;
  if (descuento.tipo === 'monto') return descuento.valor;
  return aplicarPorcentaje(centavos(base), Number(descuento.valor));
}

const CIEN = 10_000n;
/** Una cuenta casi regalada pierde cientos de veces lo que vale, y ese número no cabe en la columna. */
const PEOR_MARGEN = -1_000_000;

function margen(utilidad: bigint, venta: bigint): number {
  return venta === 0n ? 0 : Math.max(PEOR_MARGEN, Number((utilidad * CIEN) / venta));
}

/**
 * El que se quita solo se guarda, por si se deshace lo que bajó la cuenta. En cuanto alguien pone otro, o quita el que
 * había, ya no hay a cuál volver. Si no pasó nada de eso, se queda como estaba.
 */
function porSiSeDeshace(quitado: Descuento | null, puesto: Descuento | null | undefined, ahora: Date) {
  if (quitado !== null) return { descuento_quitado: repoDescuentoQuitado.porGuardar(quitado, ahora) };
  return puesto === undefined ? {} : { descuento_quitado: null };
}

function columnasDelDescuento(descuento: Descuento | null) {
  return {
    descuento_tipo: descuento?.tipo ?? null,
    descuento_valor: descuento?.valor ?? null,
    descuento_motivo: descuento?.motivo ?? null,
    descuento_pide_id: descuento?.pideId ?? null,
    descuento_autoriza_id: descuento?.autorizaId ?? null,
    descuento_tope_bp: descuento?.tope?.topeBp ?? null,
    descuento_tope_centavos: descuento?.tope?.topeCentavos ?? null,
  };
}
