import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { repartirPorPesos, type Centavos } from '../dinero/index.ts';

/**
 * A quién le toca la propina. Dos repartos distintos con la misma exigencia: lo repartido suma
 * exactamente lo que había.
 */

/** Un tramo de atención: quién tuvo la cuenta y de cuánto a cuánto subió mientras la tuvo. */
export interface TramoDeAtencion {
  readonly empleadoId: string;
  readonly consumoInicioCentavos: bigint;
  /** Nulo mientras sigue abierto: se cierra con el consumo final de la cuenta. */
  readonly consumoFinCentavos: bigint | null;
}

export interface ParteDeTramo {
  readonly empleadoId: string;
  readonly propinaCentavos: bigint;
}

/**
 * La propina de una cuenta que cambió de mesero, según lo que vendió cada quien.
 *
 * Por venta y no por minutos: quien recibe una mesa que ya sólo toma café no se queda con la propina
 * de quien la atendió. Si nadie vendió nada, partes iguales. El peso de cada quien son sus centavos
 * exactos, sin redondear antes de repartir. Un tramo por renglón: quien tuvo la cuenta dos veces
 * sale dos veces.
 */
export function repartirPropinaPorTramos(
  propinaCentavos: bigint,
  tramos: readonly TramoDeAtencion[],
  consumoFinalCentavos: bigint,
): readonly ParteDeTramo[] {
  const vendido = tramos.map((t) => {
    const subio = (t.consumoFinCentavos ?? consumoFinalCentavos) - t.consumoInicioCentavos;
    // Baja cuando se cancela algo: no vendió nada, pero tampoco debe.
    return subio > 0n ? Number(subio) : 0;
  });
  const pesos = vendido.some((v) => v > 0) ? vendido : tramos.map(() => 1);
  const trozos = repartirPorPesos(propinaCentavos as Centavos, pesos);
  return tramos.map((t, i) => ({ empleadoId: t.empleadoId, propinaCentavos: trozos[i] ?? 0n }));
}

/** Quien entra al reparto del turno, con los puntos de su puesto. */
export interface BeneficiarioDePool {
  readonly empleadoId: string;
  readonly puesto: string;
  /** En centésimas, enteros: 1.5 puntos son 150. */
  readonly puntosCentesimas: number;
}

export interface ParteDelPool extends BeneficiarioDePool {
  readonly montoCentavos: bigint;
}

/**
 * Las propinas juntas del turno, por puntos. Los puntos son del puesto, no de la persona.
 *
 * Se reparte el total de una vez, no cuenta por cuenta: así suma lo que dice la liquidación. Los
 * centavos sueltos siguen siempre el mismo orden (más puntos y luego el id), venga como venga la
 * lista: dos noches iguales se reparten igual, en cualquier aparato.
 */
export function repartirPoolPorPuntos(
  totalCentavos: bigint,
  beneficiarios: readonly BeneficiarioDePool[],
): readonly ParteDelPool[] {
  if (beneficiarios.length === 0) {
    throw new ErrorDominio(
      CODIGOS_ERROR.LIQUIDACION_INVALIDA,
      'Para repartir las propinas hace falta al menos una persona.',
    );
  }
  if (beneficiarios.reduce((suma, b) => suma + b.puntosCentesimas, 0) <= 0) {
    throw new ErrorDominio(
      CODIGOS_ERROR.LIQUIDACION_INVALIDA,
      'Nadie tiene puntos: las propinas se quedarían sin repartir.',
    );
  }

  const orden = [...beneficiarios].sort(
    (a, b) =>
      b.puntosCentesimas - a.puntosCentesimas ||
      (a.empleadoId < b.empleadoId ? -1 : a.empleadoId > b.empleadoId ? 1 : 0),
  );
  const trozos = repartirPorPesos(
    totalCentavos as Centavos,
    orden.map((b) => b.puntosCentesimas),
  );
  return orden.map(({ empleadoId, puesto, puntosCentesimas }, i) => ({
    empleadoId,
    puesto,
    puntosCentesimas,
    montoCentavos: trozos[i] ?? 0n,
  }));
}
