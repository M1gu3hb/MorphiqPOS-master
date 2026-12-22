import { aDiezmilesimas, centavos, redondear, sumar, type Centavos } from '../dinero/index.ts';

/**
 * Lo que se canceló antes de cobrarse: de qué corte es cada cancelación y cuánto se perdió. No mueve el
 * cajón, porque nunca se cobró. Quién canceló y quién lo autorizó se guardan aparte, los dos.
 */

export interface PlatilloCancelado {
  readonly canceladoEn: Date;
  readonly canceloId: string;
  /** La caja que cobró el resto de esa cuenta. `null` si nadie la cobró. */
  readonly cajaId: string | null;
  readonly importeCentavos: bigint;
  /** Texto con cuatro decimales. */
  readonly cantidad: string;
  /** De esa cantidad, la que la cocina ya había dejado lista o ya se había servido. */
  readonly cantidadHecha: string;
}

/** Lo que valía lo que ya estaba hecho: comida que se hizo y no se cobró. Lo demás se canceló sin costo. */
export function perdidaDe(platillo: PlatilloCancelado): Centavos {
  const cantidad = aDiezmilesimas(platillo.cantidad);
  const hecha = aDiezmilesimas(platillo.cantidadHecha);
  if (cantidad <= 0n || hecha <= 0n) return centavos(0n);
  return hecha >= cantidad
    ? centavos(platillo.importeCentavos)
    : centavos(redondear(platillo.importeCentavos * hecha, cantidad));
}

export interface ResumenDeCancelaciones {
  readonly cuantas: number;
  readonly importeCentavos: Centavos;
  readonly perdidaCentavos: Centavos;
}

export function resumirCancelaciones(platillos: readonly PlatilloCancelado[]): ResumenDeCancelaciones {
  return {
    cuantas: platillos.length,
    importeCentavos: sumar(...platillos.map((p) => centavos(p.importeCentavos))),
    perdidaCentavos: sumar(...platillos.map(perdidaDe)),
  };
}

export interface CajaDelDia {
  readonly id: string;
  readonly abrioId: string;
  readonly abiertaEn: Date;
  /** `null` mientras sigue abierta. */
  readonly cerradaEn: Date | null;
}

/**
 * ¿Su corte es el cierre del día? Lo es el de la última caja: al cerrar no quedaba ninguna otra abierta.
 * Si dos cierran en el mismo instante, el de id mayor.
 */
export function cierraElDia(caja: CajaDelDia, cajas: readonly CajaDelDia[]): boolean {
  const cierre = caja.cerradaEn?.getTime();
  if (cierre === undefined) return false;
  return !cajas.some((otra) => {
    if (otra.id === caja.id || otra.abiertaEn.getTime() > cierre) return false;
    const suCierre = otra.cerradaEn?.getTime() ?? Infinity;
    return suCierre > cierre || (suCierre === cierre && otra.id > caja.id);
  });
}

/**
 * Las cancelaciones de un corte, para que ninguna salga en dos cortes del día ni se pierda:
 *  - el de UNA caja trae las de las cuentas que cobró, y las que hizo quien la abrió mientras estaba
 *    abierta si nadie cobró esa cuenta;
 *  - el del CIERRE DEL DÍA trae todas las de la sucursal desde el cierre anterior, también las que se
 *    hicieron sin ninguna caja abierta.
 *
 * `cajas` y `platillos` son los de la sucursal. Con la caja todavía abierta cuenta hasta `ahora`.
 */
export function cancelacionesDelCorte(
  caja: CajaDelDia,
  cajas: readonly CajaDelDia[],
  platillos: readonly PlatilloCancelado[],
  ahora: Date,
): readonly PlatilloCancelado[] {
  const hasta = (caja.cerradaEn ?? ahora).getTime();
  const anteriores = platillos.filter((p) => p.canceladoEn.getTime() <= hasta);
  if (cierraElDia(caja, cajas)) {
    const desde = cierreAnterior(caja, cajas);
    return anteriores.filter((p) => p.canceladoEn.getTime() > desde);
  }
  const abrio = caja.abiertaEn.getTime();
  return anteriores.filter((p) =>
    p.cajaId === null
      ? p.canceloId === caja.abrioId && p.canceladoEn.getTime() >= abrio
      : p.cajaId === caja.id,
  );
}

/** La hora del cierre del día anterior. Lo que pasó en ese instante es de aquél, no de éste. */
function cierreAnterior(caja: CajaDelDia, cajas: readonly CajaDelDia[]): number {
  const cierre = caja.cerradaEn?.getTime() ?? Infinity;
  const horas = cajas
    .filter((c) => c.id !== caja.id && cierraElDia(c, cajas))
    .map((c) => c.cerradaEn?.getTime() ?? Infinity)
    .filter((hora) => hora < cierre);
  return Math.max(-Infinity, ...horas);
}
