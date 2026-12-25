/** Los aparatos de una sucursal: cuál es cada uno, quién lo trae y qué tiene conectado (P13). */

export const TIPOS_DE_APARATO = ['telefono', 'tableta', 'terminal', 'computadora'] as const;
export type TipoDeAparato = (typeof TIPOS_DE_APARATO)[number];

/** Por dónde va una prueba, en orden: la app contesta, el aparato la encuentra, ella acepta y sale el papel o se abre el cajón. */
export const PASOS_DE_PRUEBA = ['app', 'encuentra', 'acepta', 'sale'] as const;
export type PasoDePrueba = (typeof PASOS_DE_PRUEBA)[number];

export const LO_QUE_SE_PRUEBA = ['impresora', 'cajon'] as const;
export type LoQueSePrueba = (typeof LO_QUE_SE_PRUEBA)[number];

export const CONEXIONES_DE_IMPRESORA = ['red', 'usb', 'bluetooth', 'driver'] as const;

/** Lo que tiene conectado, contado por el propio aparato. */
export interface Conectado {
  readonly impresora: {
    readonly nombre: string;
    readonly anchoMm: 58 | 80;
    readonly por: (typeof CONEXIONES_DE_IMPRESORA)[number];
  } | null;
  /** Se abre por la impresora: sin ella no hay. */
  readonly cajon: boolean;
  /** Lo último que se probó, y en qué paso se quedó. */
  readonly prueba: {
    readonly que: LoQueSePrueba;
    readonly cuando: string;
    readonly paso: PasoDePrueba;
    readonly bien: boolean;
  } | null;
}

export interface AparatoDelNegocio {
  readonly id: string;
  readonly nombre: string;
  /** Nulos los tres hasta que él mismo lo cuente con `cuento-lo-mio`. */
  readonly tipo: TipoDeAparato | null;
  readonly sistema: string | null;
  readonly conectado: Conectado | null;
  readonly esEste: boolean;
  /** Con quién está abierto. Nulo: en la pantalla de entrada. */
  readonly persona: { readonly id: string; readonly nombre: string } | null;
  /** Se anota una vez por minuto: hace menos de dos es que está en vivo. */
  readonly visto: string;
  /** La que tiene abierta o, si no, la que le toca. */
  readonly caja: { readonly lugar: number | null; readonly nombre: string; readonly abierta: boolean } | null;
  /** Lo que guardó sin red y todavía no manda. */
  readonly sinMandar: number;
  /** La prueba que se le pidió y no ha contestado. `caduco`: ya no la va a hacer. */
  readonly pruebaPedida: { readonly que: LoQueSePrueba; readonly cuando: string; readonly caduco: boolean } | null;
  readonly version: number;
}

/** La respuesta de `aparatos`: éste primero, luego los que están abiertos, luego por la última vez que se vieron. */
export interface AparatosDelNegocio {
  readonly aparatos: readonly AparatoDelNegocio[];
  /** Las cajas de la sucursal, y el nombre del aparato al que le toca cada una. */
  readonly cajas: readonly { readonly lugar: number; readonly nombre: string; readonly deCual: string | null }[];
}

/** Lo que un aparato sabe de sí mismo en el servidor. La respuesta de `mi-aparato` y de `cuento-lo-mio`. */
export interface MiAparato {
  readonly nombre: string;
  /** Lo que le pidieron probar hace menos de veinte segundos. */
  readonly prueba: { readonly que: LoQueSePrueba; readonly cuando: string } | null;
}
