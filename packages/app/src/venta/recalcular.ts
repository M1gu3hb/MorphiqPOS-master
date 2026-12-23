import { repoCuentas, repoRenglones, type Transaccion } from '@morphiqpos/data';
import { aplicarPorcentaje, centavos, porCantidad, repartirPorPesos } from '@morphiqpos/domain/dinero';
import {
  calcularTotales,
  importeACobrar,
  porQueSeQuitaElDescuento,
  repartirDescuento,
  type PorqueSeQuita,
} from '@morphiqpos/domain/venta';

import type { Ajustes } from '../ajustes.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { topeDeQuien } from './topes.ts';

/**
 * Lo que suma una cuenta, guardado en sus renglones y en ella. Se llama después de CADA cambio, con la
 * cuenta apartada: es el único lugar que escribe un total.
 */
export interface CuentaRecalculada {
  readonly totalCentavos: bigint;
  /** Por qué se quitó el descuento que traía, o nulo si sigue o no había. */
  readonly descuentoQuitado: PorqueSeQuita | null;
  /** En cuánto se quedó el de porcentaje, si este cambio hizo que el tope de quien lo puso lo recortara. */
  readonly descuentoTopadoCentavos: bigint | null;
}

type Descuento = repoCuentas.DescuentoDeCuenta;

/** `nuevo`: el descuento que se acaba de autorizar para esta cuenta, o nulo para quitar el que tenía. */
export async function recalcularCuenta(
  ctx: Contexto,
  cuenta: Pick<repoCuentas.CuentaApartada, 'id' | 'descuento' | 'iva'>,
  { impuestoSinAnotar, venta }: Ajustes,
  nuevo?: Descuento | null,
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
      ? await elQueTenia(tx, organizacionId, cuenta.descuento, base, venta)
      : { descuento: nuevo, montoCentavos: enCentavos(nuevo, base), quitado: null, recortado: false };
  const reparto = repartirDescuento(montoCentavos, importes);

  const lineas = renglones.map((r, i) => ({
    subtotalCentavos: centavos(r.subtotalCentavos),
    descuentoCentavos: r.cortesia === null ? centavos(reparto[i] ?? 0n) : centavos(r.subtotalCentavos),
    costoCentavos: porCantidad(r.costoCentavos, r.cantidad),
  }));
  const totales = calcularTotales(lineas, impuesto);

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

  // Lo que ya se había repartido entre personas no vale para otra cuenta.
  await repoCuentas.guardarPartes(tx, organizacionId, cuenta.id, []);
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
    },
    ahora,
  );
  return {
    totalCentavos: totales.totalCentavos,
    descuentoQuitado: quitado,
    descuentoTopadoCentavos: recortado ? montoCentavos : null,
  };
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

/**
 * Qué queda del descuento que ya tenía la cuenta después de un cambio. El de monto se conserva entero o se
 * quita. El de porcentaje sigue a la cuenta, pero sin pasar de lo que podía autorizar quien lo puso: para más,
 * se vuelve a pedir.
 */
async function elQueTenia(
  tx: Transaccion,
  organizacionId: string,
  descuento: repoCuentas.DescuentoPuesto | null,
  base: bigint,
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
  const tope = await topeDeQuien(tx, organizacionId, descuento.autorizaId, venta);
  if (descuento.tipo === 'monto') {
    const quitado = porQueSeQuitaElDescuento(pedido, base, [tope]);
    return quitado === null
      ? { descuento, montoCentavos: pedido, quitado, recortado: false }
      : quitarlo(quitado);
  }
  if (tope === null) return quitarlo('sin_quien_lo_respalde');
  const permitidoSobre = (suma: bigint) => {
    const enPorcentaje = aplicarPorcentaje(centavos(suma), tope.topeBp);
    const enPesos = tope.topeCentavos;
    return enPesos !== null && enPesos < enPorcentaje ? enPesos : enPorcentaje;
  };
  const permitido = permitidoSobre(base);
  if (pedido <= permitido) return { descuento, montoCentavos: pedido, quitado: null, recortado: false };
  if (permitido <= 0n) return quitarlo('ya_no_cabe_en_el_tope');
  const bajoElTope = permitidoSobre(descuento.baseCentavos) < descuento.montoCentavos;
  const recortado = bajoElTope || !estaTopado(descuento, descuento.baseCentavos, descuento.montoCentavos);
  return { descuento, montoCentavos: permitido, quitado: null, recortado };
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

function columnasDelDescuento(descuento: Descuento | null) {
  return {
    descuento_tipo: descuento?.tipo ?? null,
    descuento_valor: descuento?.valor ?? null,
    descuento_motivo: descuento?.motivo ?? null,
    descuento_pide_id: descuento?.pideId ?? null,
    descuento_autoriza_id: descuento?.autorizaId ?? null,
  };
}
