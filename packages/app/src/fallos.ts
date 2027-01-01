import type { CodigoComando, ErrorComando } from '@morphiqpos/contracts';

import { fallo } from './errores.ts';
import type { EjecucionGuardada } from './repositorio.ts';

/**
 * Señales de dentro de la transacción hacia afuera. Son excepciones porque lanzar es lo que hace que
 * Postgres deshaga todo. Los campos se asignan a mano para que Node pueda correr el archivo sin compilar.
 */

export type Rastro = 'denegado' | 'conflicto' | 'error' | 'rechazado';

/** La acción no se hace. `rastro` nulo: no se anota. */
export class Rechazo extends Error {
  readonly error: ErrorComando;
  readonly rastro: Rastro | null;

  constructor(codigo: CodigoComando, rastro: Rastro | null, error: ErrorComando = fallo(codigo)) {
    super(codigo);
    this.name = 'Rechazo';
    this.error = error;
    this.rastro = rastro;
  }
}

/**
 * La acción no se hace, por eso mismo que dice `por`, y ya deshecho todo corre `despues`: lo único que queda de ella. Para
 * contar un intento, que dentro de la transacción se desharía con lo demás.
 */
export class RechazoQueCuenta extends Error {
  readonly por: unknown;
  readonly despues: () => Promise<void>;

  constructor(por: unknown, despues: () => Promise<void>) {
    super('rechazo que cuenta');
    this.name = 'RechazoQueCuenta';
    this.por = por;
    this.despues = despues;
  }
}

/** No es que le falte un permiso: así lo decidió el negocio. El mensaje lo dice. */
export const elNegocioNo = (mensaje: string) =>
  new Rechazo('SIN_PERMISO', 'denegado', { codigo: 'SIN_PERMISO', mensaje });

/** Esa clave ya se atendió: se contesta lo mismo que la primera vez. */
export class Reintento extends Error {
  readonly previa: EjecucionGuardada;

  constructor(previa: EjecucionGuardada) {
    super('reintento');
    this.name = 'Reintento';
    this.previa = previa;
  }
}

/**
 * Otro aparato cambió algo entre que se vio y se apartó: el envoltorio lo vuelve a intentar. El mensaje es
 * para la persona, por si nunca se pudo.
 */
export class Cruce extends Error {
  readonly code = '40001';
}

export class SinRastro extends Error {
  constructor(nombre: string) {
    super(`La acción «${nombre}» escribe y no llamó a ctx.auditar().`);
    this.name = 'SinRastro';
  }
}

export class PasoInexistente extends Error {
  constructor(paso: string) {
    super(`Se pidió interrumpir el paso «${paso}» y la acción no lo tiene.`);
    this.name = 'PasoInexistente';
  }
}
