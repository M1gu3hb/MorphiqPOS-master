/** Lo que pasó en el día, quién lo hizo y a qué hora (P16). */

/** De qué se trata. Son las siete que se filtran. */
export const FAMILIAS_DE_HECHO = [
  'venta',
  'cancelacion',
  'caja',
  'propina',
  /** También lo del inventario: lo que entró, se contó o se tiró. */
  'compra',
  'persona',
  'ajuste',
] as const;
export type FamiliaDeHecho = (typeof FAMILIAS_DE_HECHO)[number];

export const TIPOS_DE_HILO = ['cuenta', 'caja', 'compra', 'producto', 'persona', 'aparato'] as const;
export type TipoDeHilo = (typeof TIPOS_DE_HILO)[number];

/** De qué cosa es un hecho. Los que comparten uno se leen juntos: la mesa 7 desde que se abrió hasta que se cobró. */
export interface HiloDeHecho {
  readonly tipo: TipoDeHilo;
  readonly id: string;
  /** «Mesa 7», «Caja 1», «Compra de Aurora». */
  readonly nombre: string;
}

export interface PersonaDelHecho {
  /** Su empleo. */
  readonly id: string;
  readonly nombre: string;
}

export interface HechoDelDia {
  readonly id: string;
  readonly cuando: string;
  /** Cuándo llegó, si se anotó sin red y llegó después. */
  readonly llego: string | null;
  readonly familia: FamiliaDeHecho;
  /** Qué fue exactamente: `cobro`, `platillo_cancelado`, `retiro`… La pantalla le pone su dibujo. */
  readonly que: string;
  /** Lo que se lee después del nombre: «cobró la mesa 7 en efectivo». Si nadie lo hizo, es la frase entera. */
  readonly dice: string;
  /** Lo que completa la frase: «MP-1042 · $30.00 de propina». */
  readonly detalle: string | null;
  /** Lo que se dijo al hacerlo. */
  readonly motivo: string | null;
  readonly quien: PersonaDelHecho | null;
  readonly autorizo: PersonaDelHecho | null;
  readonly aparato: string | null;
  /** Lo que entró, o en negativo lo que salió. Nulo si no movió dinero. */
  readonly centavos: number | null;
  /** El primero es el principal. */
  readonly hilos: readonly HiloDeHecho[];
  /** El hecho que lo deshizo, o el que éste deshace. Nulo si no está entre los que se están viendo. */
  readonly deshechoPor: string | null;
  readonly deshaceA: string | null;
  /** Por qué vale la pena verlo. Es una regla fija, no una calificación de nadie. */
  readonly ojo: string | null;
}

/** La respuesta de `registros`. */
export interface RegistrosEnPantalla {
  /** Nulo si se está leyendo un hilo, que puede ser de varios días. */
  readonly dia: string | null;
  /** `caja`: sólo lo de su caja de hoy. */
  readonly alcance: 'todo' | 'caja';
  /** Lo más nuevo primero, de 60 en 60. */
  readonly hechos: readonly HechoDelDia[];
  readonly siguiente: string | null;
  /** Los cuartos de hora en que pasó algo, con lo que se está filtrando menos `familias`. */
  readonly porCuarto: readonly {
    readonly desde: string;
    readonly cuantos: Readonly<Partial<Record<FamiliaDeHecho, number>>>;
    readonly ojo: number;
  }[];
  readonly cuantos: Readonly<Record<FamiliaDeHecho, number>>;
  /** Quiénes hicieron algo, el que más hizo primero. */
  readonly personas: readonly (PersonaDelHecho & { readonly cuantos: number })[];
  /** Los días más cercanos que tienen algo, hasta dos meses para cada lado. */
  readonly anterior: string | null;
  readonly posterior: string | null;
  readonly huella: string;
}

export interface RegistrosIgual {
  readonly igual: true;
}

/** La respuesta de `exportar-registros`: un día completo, y cuál sigue. La pantalla los junta en su hoja. */
export interface RegistrosParaExportar {
  readonly dia: string;
  /** Lo más viejo primero. */
  readonly hechos: readonly HechoDelDia[];
  readonly sigue: string | null;
}

/** Lo que un aparato imprime, para saber si salió. */
export const PAPELES_QUE_IMPRIME = ['cuenta', 'ticket', 'comanda', 'corte', 'otro'] as const;
export type PapelQueImprime = (typeof PAPELES_QUE_IMPRIME)[number];
