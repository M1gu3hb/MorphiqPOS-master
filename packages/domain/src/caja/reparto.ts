import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { centavos, restar, type Centavos } from '../dinero/index.ts';
import type { MetodoDePago } from '../venta/pagos.ts';

/** Propina que se le debe al equipo, ya sin lo que se entregó de ella. */
export interface PropinaQueSeDebe {
  readonly metodo: MetodoDePago;
  /** Entró en este cajón: en el turno, o antes y se quedó apartada en él. */
  readonly deEsteCajon: boolean;
  readonly centavos: bigint;
}

/**
 * Cuánta propina se aparta de un cajón al cerrarlo: la que entró en él en efectivo y todavía se debe. Que de ahí haya
 * salido la de tarjeta de alguien no le quita la suya a los demás. La de tarjeta y la de transferencia no se apartan y
 * se siguen debiendo. Éste es el único lugar que lo decide: si un día se aparta toda, se quita el filtro.
 */
export function propinaPorApartar(seDebe: readonly PropinaQueSeDebe[]): Centavos {
  return centavos(
    seDebe
      .filter(({ metodo, deEsteCajon }) => metodo === 'efectivo' && deEsteCajon)
      .reduce((suma, una) => suma + una.centavos, 0n),
  );
}

export interface LoContado {
  readonly contadoCentavos: bigint | number;
  /** La de `propinaPorApartar`. Si fuera negativa, no se aparta nada. */
  readonly propinasEnEfectivoCentavos: bigint | number;
  /** Con cuánto se quiere abrir mañana. */
  readonly fondoDeMananaCentavos: bigint | number;
}

/** Nada es negativo, y las tres primeras suman lo contado. */
export interface RepartoDeLoContado {
  readonly equipoCentavos: Centavos;
  readonly seQuedanCentavos: Centavos;
  readonly bancoCentavos: Centavos;
  readonly faltaParaElFondoCentavos: Centavos;
  /** De la propina que había que apartar, la que no alcanzó: se sigue debiendo. */
  readonly faltaAlEquipoCentavos: Centavos;
}

const menor = (uno: Centavos, otro: Centavos): Centavos => (uno < otro ? uno : otro);

/**
 * Cómo se reparte lo contado al cerrar. Primero la propina del equipo, que nunca fue del negocio; luego el fondo
 * de mañana; lo demás va al banco. Si no alcanza para el fondo, dice cuánto le falta.
 */
export function repartirLoContado({
  contadoCentavos,
  propinasEnEfectivoCentavos,
  fondoDeMananaCentavos,
}: LoContado): RepartoDeLoContado {
  const contado = sinNegativos(contadoCentavos, 'Lo contado no puede ser negativo.');
  const fondo = sinNegativos(fondoDeMananaCentavos, 'El fondo de mañana no puede ser negativo.');
  const propinas = centavos(propinasEnEfectivoCentavos);

  const porApartar = propinas < 0n ? centavos(0n) : propinas;
  const equipoCentavos = menor(porApartar, contado);
  const sinPropinas = restar(contado, equipoCentavos);
  const seQuedanCentavos = menor(fondo, sinPropinas);
  return {
    equipoCentavos,
    seQuedanCentavos,
    bancoCentavos: restar(sinPropinas, seQuedanCentavos),
    faltaParaElFondoCentavos: restar(fondo, seQuedanCentavos),
    faltaAlEquipoCentavos: restar(porApartar, equipoCentavos),
  };
}

function sinNegativos(importe: bigint | number, mensaje: string): Centavos {
  const limpio = centavos(importe);
  if (limpio < 0n) throw new ErrorDominio(CODIGOS_ERROR.IMPORTE_INVALIDO, mensaje);
  return limpio;
}
