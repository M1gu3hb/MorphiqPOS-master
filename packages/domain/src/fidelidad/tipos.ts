import type { JuntaDeTarjeta, PremioDeTarjeta, ProgramaDeTarjeta } from '@morphiqpos/contracts';

/** La tarjeta de cliente frecuente, por dentro. Dinero en centavos; visitas y puntos, enteros. */

export type Junta = JuntaDeTarjeta;
export type Premio = PremioDeTarjeta;
export interface Programa extends ProgramaDeTarjeta {
  /** Cuándo cambió la caducidad (ms): a nadie se le vence antes de 30 días de eso. */
  readonly caducaDesde: number | null;
  /** Cuándo se bajaron los días que se guardan los datos (ms): nadie se olvida antes de 30 días de eso. */
  readonly guardaDesde: number | null;
}

/** Una cuenta pagada, como está hoy. */
export interface CuentaPagada {
  /** Sin propina, ya con sus descuentos y sin lo devuelto. */
  readonly consumo: number;
  readonly rebaja: number;
  readonly llevar: boolean;
  /** Cuánto fue de cada parte de la carta, antes de la rebaja. */
  readonly por: Readonly<Record<string, number>>;
}

/**
 * `visita` y `puntos` van con una cuenta; `mano`, con un motivo; `gana` un premio; `llena` la tarjeta y empieza otra;
 * `canje`; `regresa` por una cuenta cancelada o devuelta, y `parte` si sólo se devolvió algo (o se deshizo eso);
 * `deshace`, alguien se equivocó; `caduca`.
 */
export type Que =
  | 'visita' | 'puntos' | 'mano' | 'gana' | 'llena' | 'canje' | 'regresa' | 'deshace' | 'caduca' | 'parte';
export type Regla =
  | { readonly minimo: number }
  | { readonly porCada: number; readonly da: number };

export interface Movimiento {
  readonly id: string;
  readonly cuando: number;
  /** El día de trabajo, `AAAA-MM-DD`. */
  readonly dia: string;
  readonly que: Que;
  /** Si juntaba visitas o puntos: no se mezclan. */
  readonly de: Junta;
  /** Lo que mueve el saldo, con su signo. */
  readonly cuanto: number;
  /** Los que salieron juntos llevan el del primero. */
  readonly grupo: string;
  /** El que corrige o canjea. */
  readonly sobre: string | null;
  readonly cuentaId: string | null;
  /** De esa cuenta, lo que contó. */
  readonly consumo: number | null;
  /** De esa cuenta, todo lo que tenía cobrado al sumarla, cuente o no. Nulo en las de antes de guardarlo. */
  readonly cobrado: number | null;
  readonly regla: Regla | null;
  readonly premio: Premio | null;
}

/** Lo que se va a escribir. El id, quién y cuándo los pone quien guarda. */
export type PorEscribir = Pick<Movimiento, 'que' | 'de' | 'cuanto'> &
  Partial<Pick<Movimiento, 'sobre' | 'cuentaId' | 'consumo' | 'cobrado' | 'regla' | 'premio'>>;
