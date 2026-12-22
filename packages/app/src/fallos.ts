import type { CodigoComando, ErrorComando } from '@morphiqpos/contracts';

import { fallo } from './errores.ts';
import type { EjecucionGuardada } from './repositorio.ts';

/**
 * Señales de dentro de la transacción hacia afuera. Son excepciones porque lanzar es lo que hace que
 * Postgres deshaga todo. Los campos se asignan a mano para que Node pueda correr el archivo sin compilar.
 */

export type Rastro = 'denegado' | 'conflicto' | 'error';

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

/** Esa clave ya se atendió: se contesta lo mismo que la primera vez. */
export class Reintento extends Error {
  readonly previa: EjecucionGuardada;

  constructor(previa: EjecucionGuardada) {
    super('reintento');
    this.name = 'Reintento';
    this.previa = previa;
  }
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
