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

/** Lo que hace falta para saber de qué corte es algo que pasó sin mover el cajón. */
export type LoQuePaso = Pick<PlatilloCancelado, 'canceladoEn' | 'canceloId' | 'cajaId'>;

export interface CajaDelDia {
  readonly id: string;
  readonly abrioId: string;
  readonly abiertaEn: Date;
  /** `null` mientras sigue abierta. */
  readonly cerradaEn: Date | null;
}

/**
 * Las cancelaciones de un corte. Cada una sale en UN solo corte: sumados los de la noche, dan lo que se
 * canceló. Y un corte ya cerrado no cambia, aunque esa cuenta se cobre después en otra caja.
 *
 * `cajas` son las de la sucursal.
 */
export function cancelacionesDelCorte<P extends LoQuePaso>(
  caja: Pick<CajaDelDia, 'id'>,
  cajas: readonly CajaDelDia[],
  platillos: readonly P[],
): readonly P[] {
  return platillos.filter((platillo) => cajaDeLaCancelacion(platillo, cajas)?.id === caja.id);
}

/**
 * De qué caja es una cancelación, entre las que estaban abiertas en ese momento:
 *  1. la de quien canceló. Si tiene dos, la de hoy y no la que espera su corte;
 *  2. la que cobró el resto de la cuenta;
 *  3. la última en cerrar. Mientras no se sepa cuál es, todavía no es de ninguna.
 * Sin ninguna abierta, es de la siguiente que se abra.
 *
 * El orden importa: una que no estaba abierta puede cobrar la cuenta mucho después, cuando el corte donde
 * ya salió está cerrado. Por eso cobrarla no se la lleva.
 */
export function cajaDeLaCancelacion(
  { canceladoEn, canceloId, cajaId }: LoQuePaso,
  cajas: readonly CajaDelDia[],
): CajaDelDia | null {
  const cuando = canceladoEn.getTime();
  const abiertas = cajas.filter((c) => c.abiertaEn.getTime() <= cuando && cuando <= cierreDe(c));
  if (abiertas.length === 0) {
    const siguientes = cajas.filter((c) => c.abiertaEn.getTime() > cuando);
    return ultimaPor(siguientes, (c) => -c.abiertaEn.getTime());
  }
  const suya = ultimaPor(
    abiertas.filter((c) => c.abrioId === canceloId),
    (c) => c.abiertaEn.getTime(),
  );
  const laQueCobro = abiertas.find((c) => c.id === cajaId);
  if (suya !== null || laQueCobro !== undefined) return suya ?? laQueCobro ?? null;
  const sinCerrar = abiertas.filter((c) => c.cerradaEn === null);
  return sinCerrar.length > 1 ? null : ultimaPor(abiertas, cierreDe);
}

const cierreDe = (caja: CajaDelDia): number => caja.cerradaEn?.getTime() ?? Infinity;

/** La de valor más alto. Si dos empatan, la de id mayor: siempre la misma. */
function ultimaPor(
  cajas: readonly CajaDelDia[],
  valor: (caja: CajaDelDia) => number,
): CajaDelDia | null {
  return cajas.reduce<CajaDelDia | null>((mejor, una) => {
    if (mejor === null) return una;
    const [a, b] = [valor(una), valor(mejor)];
    return a > b || (a === b && una.id > mejor.id) ? una : mejor;
  }, null);
}
