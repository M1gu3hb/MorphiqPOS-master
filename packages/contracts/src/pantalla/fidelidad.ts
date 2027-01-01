/** La tarjeta de cliente frecuente. Dinero en centavos; visitas y puntos, enteros. */

import type { CaraDeTarjeta } from './publico.ts';

export type JuntaDeTarjeta = 'visitas' | 'puntos';

export interface PremioDeTarjeta {
  readonly id: string;
  readonly nombre: string;
  /** Con cuántas visitas se gana, o cuántos puntos cuesta. */
  readonly en: number;
  /** Lo que le cuesta al negocio darlo. No sale a la página del cliente. */
  readonly costo: number;
}

/** Quién puede canjear sin el PIN de gerencia, con el código del cliente enfrente. */
export const QUIEN_CANJEA = ['piso', 'caja', 'gerencia'] as const;

export interface ProgramaDeTarjeta {
  readonly encendido: boolean;
  readonly como: JuntaDeTarjeta;
  /** El último premio va en la última visita: es el que llena la tarjeta. */
  readonly visitas: {
    readonly cuantas: number;
    /** Lo menos que se consume para que cuente. */
    readonly minimo: number;
    readonly premios: readonly PremioDeTarjeta[];
  };
  readonly puntos: {
    readonly porCada: number;
    readonly da: number;
    readonly premios: readonly PremioDeTarjeta[];
  };
  /** Las partes de la carta que no cuentan, por su id. La propina nunca cuenta. */
  readonly fuera: readonly string[];
  readonly conDescuento: boolean;
  readonly paraLlevar: boolean;
  /** Meses sin venir para que se borre lo juntado. Nulo: nunca. */
  readonly caduca: 3 | 6 | 12 | 24 | null;
  readonly canjea: (typeof QUIEN_CANJEA)[number];
  /** Lo ofrece Cobrar, ya cobrado. */
  readonly enCobrar: boolean;
  /** Cuentas por tarjeta en un día. */
  readonly topes: { readonly porDia: number };
  /** Días que se guardan el nombre y el teléfono desde la última visita. */
  readonly guardaDias: 180 | 365 | 730;
}

export interface ProgramaGuardado {
  readonly programa: ProgramaDeTarjeta;
  /** Cero: nunca se ha guardado, y es el de fábrica. */
  readonly version: number;
}

/**
 * Guardar unas reglas que cambian lo que la gente ya juntó contesta que no, con esto en `datos`. Se enseña y, si la
 * dirección está de acuerdo, se vuelve a mandar con `enterado: true`.
 */
export interface CambiaLoJuntado {
  readonly porque: 'cambia-lo-juntado';
  /** Clientes que ya llevan las visitas nuevas: ganan un premio en la siguiente y empiezan otra tarjeta. */
  readonly ganan: number;
  /** Clientes que conservan lo que llevan, pero un premio les queda más lejos o se lo saltan. */
  readonly seAlejan: number;
}

/** Lo que necesita saber quien atiende. */
export type TarjetaEnServicio = Pick<ProgramaDeTarjeta, 'encendido' | 'enCobrar' | 'como' | 'canjea'> & {
  /** Las visitas que llenan una tarjeta. */
  readonly cuantas: number;
  /** Cómo se ve. Nula: la de fábrica. */
  readonly cara: CaraDeTarjeta | null;
  /** Se le puede dar al cliente el enlace de su tarjeta. */
  readonly enlaces: boolean;
};

/** Por qué no. Viaja en `datos.porque`, con lo que haga falta saber en `datos.dato`. */
export type PorqueNoSuma =
  | 'apagado' | 'sin-tarjeta' | 'sin-cuenta' | 'cuenta-usada' | 'cuenta-vieja' | 'no-cuenta' | 'no-llega' | 'tope-dia' | 'es-tuya'
  | 'sin-premio' | 'ya-canjeado' | 'no-alcanza' | 'cambio' | 'otro-precio' | 'tope-mano' | 'ya-deshecho' | 'premio-usado'
  | 'codigo' | 'codigo-viejo' | 'codigo-leido'
  /** Su ficha no tiene teléfono · es de alguien que trabaja aquí · ese premio está en una cuenta que no se ha devuelto. */
  | 'sin-telefono' | 'del-equipo' | 'en-una-cuenta';

/** Tres minutos con esa tarjeta en la mano, para quien la leyó. */
export interface TarjetaLeida {
  readonly lectura: string;
  readonly tarjeta: string;
  readonly hasta: string;
  /** El código que no cambia: dice de quién es, pero no deja canjear. */
  readonly fijo: boolean;
}

export interface TarjetaEncontrada {
  readonly id: string;
  readonly nombre: string;
  /** Los últimos cuatro de su teléfono. */
  readonly termina: string;
  readonly saldo: number;
  readonly premios: number;
  /** Está en Clientes y todavía no tiene tarjeta: `id` es el de su ficha, y con él se le hace (`hacer-tarjeta`). */
  readonly sinTarjeta?: true;
}

export type PremioALaVista = Omit<PremioDeTarjeta, 'costo'>;

export interface AvanceDeTarjeta {
  readonly como: JuntaDeTarjeta;
  /** Puede quedar debiendo: canjeó y luego se canceló la cuenta. */
  readonly saldo: number;
  readonly cuantas: number;
  readonly premios: readonly PremioALaVista[];
  /** Ya ganados y sin canjear. Se canjean con este `id`. */
  readonly ganados: readonly { readonly id: string; readonly premio: PremioALaVista }[];
  /** Los de esta vuelta que ya se le dieron, por su id. */
  readonly entregados: readonly string[];
  readonly sigue: { readonly premio: PremioALaVista; readonly falta: number } | null;
}

export interface RenglonDeTarjeta {
  readonly id: string;
  readonly cuando: string;
  readonly que: 'sumo' | 'gano' | 'canjeo' | 'regreso' | 'caduco';
  readonly cuanto: number;
  readonly de: JuntaDeTarjeta;
  readonly premio: string | null;
}

export interface TarjetaALaVista {
  readonly id: string;
  readonly nombre: string;
  readonly alta: string;
  /** Es de alguien que trabaja aquí: sumarle y canjearle lo autoriza gerencia. */
  readonly delEquipo: boolean;
  readonly avance: AvanceDeTarjeta;
  /** Cuándo se borra lo juntado si no vuelve. */
  readonly vence: string | null;
  readonly historia: readonly RenglonDeTarjeta[];
  /** Premios que usó en una cuenta que después se devolvió completa: gerencia puede regresárselos (`deshacer-de-tarjeta`). */
  readonly porRegresar?: readonly { readonly movimiento: string; readonly nombre: string }[];
}

/** Una cuenta pagada hace poco y sin tarjeta. */
export interface CuentaPorSumar {
  readonly cuentaId: string;
  readonly folio: string | null;
  /** Nulo: fue para llevar. */
  readonly mesa: number | null;
  readonly cuando: string;
  readonly consumoCentavos: number;
  /** Lo que sumaría hoy. */
  readonly suma: number;
}

export interface MovimientoDeTarjeta {
  readonly movimiento: string;
  readonly cuanto: number;
  readonly saldo: number;
  readonly gano: readonly PremioALaVista[];
}

/** Lo que pasó con la tarjeta del cliente de una cuenta al terminar de cobrarla. */
export type TarjetaAlCobrar =
  | (MovimientoDeTarjeta & { readonly tarjeta: string; readonly avance: AvanceDeTarjeta })
  /** No sumó, y por qué. El cobro quedó hecho de todos modos. `no-se-pudo`: hay que sumarla después, a mano. */
  | { readonly tarjeta: string | null; readonly no: PorqueNoSuma | 'no-se-pudo'; readonly dato?: number | string };

/** Se le hizo la tarjeta a un cliente, o ya la tenía. */
export interface TarjetaHecha {
  readonly tarjeta: string;
}

/** Lo que se le da al cliente para que vea su tarjeta. Va después de `#`: así no llega a ningún registro. */
export interface EnlaceDeTarjeta {
  readonly enlace: string;
}

/** Lo que pasó, para gerencia: con quién lo hizo y con el permiso de quién. */
export interface RenglonDelRegistro {
  readonly id: string;
  readonly cuando: string;
  readonly que: 'visita' | 'puntos' | 'mano' | 'gana' | 'canje' | 'regresa' | 'deshace' | 'caduca';
  readonly de: JuntaDeTarjeta;
  readonly cuanto: number;
  readonly tarjeta: string;
  /** Vacío: la borraron. */
  readonly nombre: string;
  readonly cuentaId: string | null;
  /** El que ganó, el que usó o, si `que` es `regresa` o `deshace`, el que volvió a su tarjeta. */
  readonly premio: string | null;
  readonly motivo: string | null;
  readonly como: 'codigo' | 'fijo' | 'telefono' | 'ticket' | null;
  readonly quien: string | null;
  readonly autorizo: string | null;
}

export interface RegistroDeTarjetas {
  readonly renglones: readonly RenglonDelRegistro[];
  /** Lo que se manda para ver los de antes. Nulo: ya no hay. */
  readonly sigue: string | null;
}

export interface ComoVaLaTarjeta {
  readonly tarjetas: number;
  /** Han venido dos veces o más. */
  readonly volvieron: number;
  readonly nuevas: number;
  /** Las visitas de cada una de las últimas ocho semanas; la de hoy, al final. */
  readonly semanas: readonly number[];
  readonly canjes: number;
  /** Lo que costaron los premios. */
  readonly regaladoCentavos: number;
  readonly consumidoCentavos: number;
  readonly porVencer: number;
  /** Los códigos que se han mandado a teléfonos en un día: cada uno es un mensaje que se paga. */
  readonly codigos: { readonly hoy: number; readonly alcanza: number; readonly sonMuchos: boolean };
  /**
   * `misma-tarjeta`: alguien le suma seguido a la misma, sin código · `con-ticket`: la misma se llena con tickets que
   * sacó la misma persona · `a-mano`: suma mucho sin cuenta · `con-pin`: muchos canjes con permiso.
   */
  readonly revisar: readonly {
    readonly que: 'misma-tarjeta' | 'con-ticket' | 'a-mano' | 'con-pin';
    readonly quien: string;
    readonly tarjeta: string | null;
    readonly veces: number;
  }[];
}
