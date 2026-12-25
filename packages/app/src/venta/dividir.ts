import { CODIGOS_ERROR, ErrorDominio, type CuentaEnPantalla } from '@morphiqpos/contracts';
import { repoCobros, repoCuentas, repoRenglones } from '@morphiqpos/data';
import { cuentaPorCobrar } from '@morphiqpos/domain/cocina';
import { centavos, repartirPorPesos } from '@morphiqpos/domain/dinero';
import { consumoPorPersona, repartirElPago, unidadesRepartibles } from '@morphiqpos/domain/venta';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id, piezasEntrada } from '../entradas.ts';
import { elNegocioNo } from '../fallos.ts';
import { apartarCuenta, type Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { anticipoDe } from './anticipo.ts';
import { exigirCuentaCobrable } from './pedir-cuenta.ts';
import { sumaDe } from './recalcular.ts';
import { cuentaEnPantalla } from './ver-cuenta.ts';

const PERSONAS_MAXIMAS = 30;

export interface Toma {
  readonly lineaId: string;
  /** Desde 1. */
  readonly persona: number;
  readonly piezas: number;
}

const noCuadra = (mensaje: string) =>
  new ErrorDominio(CODIGOS_ERROR.DIVISION_NO_CUADRA, mensaje);

/** Lo que consumió cada quien: lo que dijo que es suyo y, parejo entre todos, lo que nadie tomó. */
function pesosDe(
  renglones: readonly repoRenglones.Renglon[],
  personas: number,
  reparto: readonly Toma[],
): readonly bigint[] {
  if (reparto.some((toma) => !renglones.some((renglon) => renglon.id === toma.lineaId))) {
    throw noCuadra('Ese platillo no es de la cuenta que se divide.');
  }
  const suyo = Array.from({ length: personas }, () => 0n);
  let deTodos = 0n;
  for (const renglon of renglones) {
    const piezas = suyo.map((_, i) =>
      reparto
        .filter((toma) => toma.lineaId === renglon.id && toma.persona === i + 1)
        .reduce((suma, toma) => suma + toma.piezas, 0),
    );
    const sobran =
      unidadesRepartibles(renglon.tipoVenta, renglon.cantidad) - piezas.reduce((a, b) => a + b, 0);
    if (sobran < 0) throw noCuadra(`Se repartieron más piezas de ${renglon.nombre} de las que hay.`);
    const trozos = repartirPorPesos(centavos(renglon.totalCentavos), [...piezas, sobran]);
    for (const i of suyo.keys()) suyo[i] = (suyo[i] ?? 0n) + (trozos[i] ?? 0n);
    deTodos += trozos[personas] ?? 0n;
  }
  return consumoPorPersona(suyo, deTodos);
}

/**
 * Divide la cuenta entre personas, pareja o según lo que tomó cada quien. Con una sola persona vuelve a
 * ser entera. Si alguien ya pagó algo, se divide lo que falta, parejo.
 */
export const dividirCuenta = definirComando({
  nombre: 'cuenta.dividir',
  entidad: 'orden',
  escribe: true,
  roles: DEL_PISO,
  sucursal: { cuentaId: 'ordenes', 'reparto[].lineaId': 'orden_lineas' },
  entrada: z.object({
    cuentaId: id,
    personas: z.number().int().min(1).max(PERSONAS_MAXIMAS),
    /** Qué piezas son de quién. Lo que no se diga va parejo entre todos; vacío, todo va parejo. */
    reparto: z
      .array(
        z.strictObject({
          lineaId: id,
          persona: z.number().int().min(1).max(PERSONAS_MAXIMAS),
          piezas: piezasEntrada,
        }),
      )
      .max(500)
      .default([]),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CuentaEnPantalla> => {
    const { cuentaId, personas, reparto } = entrada;
    const { organizacionId } = ctx.ambito;
    const { cuenta, ajustes } = await apartarCuenta(ctx, cuentaId);
    if (personas > 1 && !ajustes.venta.dividir) {
      throw elNegocioNo('En este negocio las cuentas no se dividen.');
    }
    if (!cuentaPorCobrar(cuenta.estado)) {
      throw new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_EDITABLE, 'Esa cuenta ya se cobró o se canceló.');
    }
    if (reparto.some((toma) => toma.persona > personas)) {
      throw noCuadra('Hay platillos de una persona que no está en la división.');
    }
    const renglones = await repoRenglones.leerRenglones(ctx.tx, organizacionId, cuentaId);
    exigirCuentaCobrable(renglones);
    const pagos = await repoCobros.pagosVigentes(ctx.tx, organizacionId, cuentaId);
    if (pagos.length > 0 && reparto.length > 0) {
      throw noCuadra('Alguien ya pagó algo: lo que falta se divide parejo.');
    }
    const sinCobrar = cuenta.totalCentavos - sumaDe(pagos);
    const { usadoCentavos } = await anticipoDe(ctx, cuentaId, sinCobrar);
    const partes =
      personas === 1
        ? []
        : repartirElPago(
            sinCobrar - usadoCentavos,
            0n,
            pesosDe(renglones.filter((renglon) => !renglon.anulada), personas, reparto),
          ).map((parte) => parte.consumoCentavos);
    // Quien ya pagó conserva su número: las partes nuevas siguen después del suyo.
    const ultimo = Math.max(0, ...pagos.map((pago) => pago.parte ?? 0));
    await repoCuentas.guardarPartes(
      ctx.tx,
      organizacionId,
      cuentaId,
      partes.map((total, i) => ({ indice: ultimo + 1 + i, totalCentavos: total, pagadaEn: null })),
    );
    ctx.auditar({ entidadId: cuentaId, payload: { personas, partes: partes.map(String) } });
    return cuentaEnPantalla(ctx, cuentaId, ajustes);
  },
});
