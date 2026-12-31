import { cuadra, DENOMINACIONES_CENTAVOS, type BilletesDelCorte as EnPantalla } from '@morphiqpos/contracts';
import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import type { PagoValidado } from '../venta/pagos.ts';
import { loQueValen, type PiezasContadas } from './cierre.ts';

/**
 * En qué billetes y monedas entró y salió el dinero del cajón, si alguien lo anotó. Es aparte de la cuenta del corte:
 * de aquí no sale cuánto debe haber, sólo de cuáles.
 */

export interface Billetes {
  readonly entran: readonly PiezasContadas[];
  readonly salen: readonly PiezasContadas[];
}

type PagoConBilletes = Pick<PagoValidado, 'metodo'> & {
  readonly [K in 'montoCentavos' | 'propinaCentavos']: bigint;
} & { readonly recibidoCentavos: bigint | null };

/** Lo que se guarda de un pago, o nulo si no se anotó nada: se cobra igual. Lo que no suma no se guarda a medias. */
export function billetesDelPago(anotado: Billetes | null, pago: PagoConBilletes): Billetes | null {
  const billetes = sinCeros(anotado);
  if (billetes === null) return null;
  if (pago.metodo !== 'efectivo') throw noSuman('Los billetes sólo se anotan en lo que se paga en efectivo.');
  const paga = pago.montoCentavos + pago.propinaCentavos;
  const { entran, salen } = valenLosDos(billetes);
  if (!cuadra(entran - (pago.recibidoCentavos ?? paga))) throw noSuman('Los billetes anotados no suman lo que dieron.');
  if (!cuadra(entran - salen - paga)) throw noSuman('Lo que se anotó de cambio no suma el cambio.');
  return billetes;
}

/** Lo que se guarda de lo demás: el fondo, lo que entró y, en negativo, lo que salió. */
export function billetesDe(anotado: Billetes | null, centavos: bigint): Billetes | null {
  const billetes = sinCeros(anotado);
  if (billetes === null) return null;
  if (centavos === 0n) throw noSuman('Ahí no se movió efectivo: no hay billetes que anotar.');
  const { entran, salen } = valenLosDos(billetes);
  if (!cuadra(entran - salen - centavos)) throw noSuman('Los billetes anotados no suman ese dinero.');
  return billetes;
}

/** Unos por otros: entra justo lo que sale, y el cajón queda con lo mismo. */
export function billetesCambiados(anotado: Billetes): Billetes {
  const billetes = sinCeros(anotado);
  if (billetes === null) throw noSuman('Di qué billetes entran y cuáles salen.');
  const { entran, salen } = valenLosDos(billetes);
  if (entran !== salen) throw noSuman('Lo que entra y lo que sale no valen lo mismo.');
  return billetes;
}

/**
 * Lo que se da tiene que estar en el cajón: ni más de lo que debe haber, ni de una de la que no hay. Si algo quedó sin
 * anotar no se sabe de cuáles hay, y sólo se revisa el total.
 */
export function exigirQueHaya(
  salen: readonly PiezasContadas[],
  hay: Pick<BilletesDelCorte, 'piezas' | 'sinAnotar'> | null,
  esperadoCentavos: bigint,
): void {
  if (loQueValen(salen) > esperadoCentavos) throw noSuman('En la caja no hay tanto dinero para dar.');
  if (hay === null || hay.sinAnotar.length > 0) return;
  for (const { denominacionCentavos, piezas } of salen) {
    const quedan = hay.piezas.find((una) => una.denominacionCentavos === BigInt(denominacionCentavos))?.deberiaHaber ?? 0;
    if (piezas <= quedan) continue;
    throw new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, 'En la caja no hay tantos de esos para dar.', {
      denominacionCentavos: String(denominacionCentavos),
      hay: quedan,
    });
  }
}

/** Las que van en cero no se guardan; si no queda ninguna, no se anotó nada. */
function sinCeros(anotado: Billetes | null): Billetes | null {
  if (anotado === null) return null;
  const hay = (piezas: readonly PiezasContadas[]) => piezas.filter((una) => una.piezas !== 0);
  const billetes = { entran: hay(anotado.entran), salen: hay(anotado.salen) };
  return billetes.entran.length + billetes.salen.length === 0 ? null : billetes;
}

function valenLosDos({ entran, salen }: Billetes): { readonly entran: bigint; readonly salen: bigint } {
  const existe = ({ denominacionCentavos }: PiezasContadas) => DENOMINACIONES_CENTAVOS.includes(Number(denominacionCentavos));
  if (![...entran, ...salen].every(existe)) throw noSuman('Se anotó una denominación que no existe.');
  return { entran: loQueValen(entran), salen: loQueValen(salen) };
}

const noSuman = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, mensaje);

// ── En el corte ───────────────────────────────────────────────────────────────

export type ConceptoConBilletes = EnPantalla['sinAnotar'][number]['concepto'];

export interface LoQueSeMovio {
  readonly concepto: ConceptoConBilletes;
  /** Con signo, como entra en lo que debe haber. */
  readonly centavos: bigint;
  readonly billetes: Billetes | null;
}

export interface LoQueSeConto {
  readonly contadoCentavos: bigint;
  readonly piezas: readonly PiezasContadas[];
}

export interface BilletesDelCorte {
  readonly piezas: readonly {
    readonly denominacionCentavos: bigint;
    readonly entraron: number;
    readonly salieron: number;
    readonly deberiaHaber: number;
    readonly contadas: number | null;
  }[];
  readonly cobrosAnotados: number;
  readonly anotadoCentavos: bigint;
  readonly sinAnotar: readonly {
    readonly concepto: ConceptoConBilletes;
    readonly cuantos: number;
    readonly centavos: bigint;
  }[];
  readonly sueltosCentavos: bigint;
}

const EN_ORDEN: readonly ConceptoConBilletes[] = ['fondo', 'propina_guardada', 'cobros', 'movimientos', 'devoluciones'];
const suma = (montos: readonly bigint[]) => montos.reduce((todo, uno) => todo + uno, 0n);

/**
 * Cuántos debería haber de cada uno, y qué quedó sin anotar: juntos dan lo que debe haber. Nulo si nadie anotó nada.
 * Lo anotado vale mientras siga siendo por lo mismo: a un pago corregido ya no le quedan los billetes de antes.
 */
export function billetesDelCorte(
  movido: readonly LoQueSeMovio[],
  contado: LoQueSeConto | null,
): BilletesDelCorte | null {
  const conSuNeto = movido.map((uno) => {
    const neto = uno.billetes === null ? null : valeJunto(uno.billetes.entran) - valeJunto(uno.billetes.salen);
    return { ...uno, neto: neto !== null && cuadra(neto - uno.centavos) ? neto : null };
  });
  const anotados = conSuNeto.filter((uno) => uno.neto !== null);
  if (anotados.length === 0) return null;
  const faltan = conSuNeto.filter((uno) => uno.neto === null && uno.centavos !== 0n);
  const anotadoCentavos = suma(anotados.map((uno) => uno.neto ?? 0n));
  return {
    piezas: deCadaUna(anotados, contado),
    cobrosAnotados: anotados.filter((uno) => uno.concepto === 'cobros').length,
    anotadoCentavos,
    sinAnotar: EN_ORDEN.flatMap((concepto) => {
      const suyos = faltan.filter((uno) => uno.concepto === concepto);
      return suyos.length === 0
        ? []
        : [{ concepto, cuantos: suyos.length, centavos: suma(suyos.map((uno) => uno.centavos)) }];
    }),
    sueltosCentavos: suma(anotados.map((uno) => uno.centavos)) - anotadoCentavos,
  };
}

function deCadaUna(anotados: readonly LoQueSeMovio[], contado: LoQueSeConto | null): BilletesDelCorte['piezas'] {
  const entraron = juntas(anotados.flatMap(({ billetes }) => billetes?.entran ?? []));
  const salieron = juntas(anotados.flatMap(({ billetes }) => billetes?.salen ?? []));
  const contadas = new Map((contado?.piezas ?? []).map((una) => [BigInt(una.denominacionCentavos), una.piezas]));
  // Si lo contado por piezas es todo, la que no aparece es que no hay. Si no, estaba entre lo que se contó junto.
  const seContoTodo = contado !== null && valeJunto(contado.piezas) === contado.contadoCentavos;
  return [...new Set([...entraron.keys(), ...salieron.keys(), ...contadas.keys()])]
    .sort((a, b) => Number(b - a))
    .map((denominacionCentavos) => {
      const [entro, salio] = [entraron.get(denominacionCentavos) ?? 0, salieron.get(denominacionCentavos) ?? 0];
      return {
        denominacionCentavos,
        entraron: entro,
        salieron: salio,
        deberiaHaber: entro - salio,
        contadas: contadas.get(denominacionCentavos) ?? (seContoTodo ? 0 : null),
      };
    })
    .filter((una) => una.entraron + una.salieron > 0 || (una.contadas ?? 0) !== 0);
}

/** Cuántas son de cada una. */
function juntas(piezas: readonly PiezasContadas[]): ReadonlyMap<bigint, number> {
  const son = new Map<bigint, number>();
  for (const { denominacionCentavos, piezas: cuantas } of piezas) {
    const denominacion = BigInt(denominacionCentavos);
    son.set(denominacion, (son.get(denominacion) ?? 0) + cuantas);
  }
  return son;
}

/** Sin revisar: lo guardado ya se revisó, y ver un corte no se detiene por esto. */
const valeJunto = (piezas: readonly PiezasContadas[]) =>
  suma(piezas.map((una) => BigInt(una.denominacionCentavos) * BigInt(una.piezas)));
