import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts/errores';

import { exigirMotivo } from '../motivo.ts';
import type { Cierre } from './cierre.ts';

/**
 * Reabrir un corte es corregirlo, no borrarlo. El corte original se conserva; al volver a cerrar se
 * guarda otro, que dice a cuál corrige y qué cambió.
 */

export interface CortePorReabrir {
  /** `null` si esa caja sigue abierta. */
  readonly cerradaEn: Date | null;
  /** ¿Ese cajón se volvió a abrir después? Entonces ya trabaja con el fondo que dejó este corte. */
  readonly seAbrioOtraDespues: boolean;
  readonly motivo: string;
}

/** Quién puede lo dice `permisoEnLaCaja(rol, 'reabrir')`: siempre con el PIN de la dueña. */
export function exigirQueSePuedaReabrir({ cerradaEn, seAbrioOtraDespues, motivo }: CortePorReabrir): void {
  if (cerradaEn === null) throw noSePuede('Esa caja no se ha cerrado.');
  if (seAbrioOtraDespues) {
    throw noSePuede('Ya se abrió otra caja después de ese corte: el dinero que dejó ya está en uso.');
  }
  exigirMotivo(motivo, 'Di qué se va a corregir.');
}

function noSePuede(mensaje: string): ErrorDominio {
  return new ErrorDominio(CODIGOS_ERROR.TRANSICION_INVALIDA, mensaje);
}

export interface CambioEnElCorte {
  readonly campo: keyof Cierre;
  readonly antesCentavos: bigint;
  readonly despuesCentavos: bigint;
}

/** Lo que cambió del corte original al corregido. Vacío si quedó igual. */
export function cambiosDelCorte(original: Cierre, corregido: Cierre): readonly CambioEnElCorte[] {
  const campos: readonly (keyof Cierre)[] = [
    'esperadoCentavos',
    'contadoCentavos',
    'diferenciaCentavos',
    'delEquipoCentavos',
    'fondoDeMananaCentavos',
    'retiradoCentavos',
    'faltaParaElFondoCentavos',
  ];
  return campos
    .filter((campo) => original[campo] !== corregido[campo])
    .map((campo) => ({ campo, antesCentavos: original[campo], despuesCentavos: corregido[campo] }));
}
