import type { AjustesDelPortal } from './portal.ts';

/** Cómo se ve el portal y qué se puede en él: lo elige el negocio, y es lo mismo que lee el teléfono. */

/** Lo que cabe en lo que va a la calle. */
export const TOPES_DEL_ASPECTO = { saludo: 120, portada: 500, secciones: 200 } as const;

export const DISENOS_DEL_PORTAL = ['color', 'impresa', 'grande', 'barra'] as const;
export const LETRAS_DEL_PORTAL = ['limpia', 'clasica', 'revista', 'rotulo', 'cercana'] as const;
export const FONDOS_DEL_PORTAL = ['color', 'liso', 'papel', 'noche'] as const;
export const FORMAS_DEL_PORTAL = ['redonda', 'suave', 'recta'] as const;
/** Qué se ve en la carta. Quitar algo de aquí nunca quita una función. */
export const SE_VE_EN_EL_PORTAL = [
  'precios',
  'fotos',
  'descripciones',
  'marcas',
  'masPedido',
  'quienPidio',
  'buscar',
  'calificar',
] as const;

/** `#rrggbb`. */
export type Hex = `#${string}`;
/** De dónde sale el color: cada sección trae el suyo, o todo va de uno solo. */
export type ColorDelPortal =
  | { readonly de: 'secciones' | 'negocio' }
  | { readonly de: 'suyo'; readonly hex: Hex };

/** Lo que se apartó del diseño. Lo que no se ha tocado no viaja: así, mejorar un diseño le llega a todos. */
export interface CambiosDelAspecto {
  readonly color?: ColorDelPortal;
  readonly letra?: (typeof LETRAS_DEL_PORTAL)[number];
  readonly fondo?: (typeof FONDOS_DEL_PORTAL)[number];
  readonly forma?: (typeof FORMAS_DEL_PORTAL)[number];
  readonly logo?: boolean;
  /** La dirección de una foto ya guardada, nunca la foto. Nula: sin portada. */
  readonly portada?: string | null;
  readonly saludo?: string;
  /** Los ids de las secciones, en su orden. Las que falten van al final. */
  readonly orden?: readonly string[];
  /** Las que no salen: ni se ven ni se pueden pedir. Si están todas, salen todas. */
  readonly fuera?: readonly string[];
  readonly ve?: Partial<Readonly<Record<(typeof SE_VE_EN_EL_PORTAL)[number], boolean>>>;
}

export interface AspectoDelPortal {
  readonly guardado: {
    readonly diseno: (typeof DISENOS_DEL_PORTAL)[number];
    readonly cambios: CambiosDelAspecto;
  };
  /** El color que el negocio le puso a una sección, por su id. */
  readonly colores: Readonly<Record<string, Hex>>;
}

/** `portal-del-negocio`. */
export interface PortalDelNegocio extends AspectoDelPortal {
  /** Lo que se eligió aquí. `porcentajes` es de «Ventas y cobro»; la propina además tiene que estar prendida allá. */
  readonly puede: AjustesDelPortal;
  /** Las que tienen algo a la venta, en el orden de la carta. Vacía: no se puede encender. */
  readonly secciones: readonly {
    readonly id: string;
    readonly nombre: string;
    readonly platillos: number;
  }[];
  /** Cuántos días se guardan el nombre, el comentario y las notas de cada cliente. La alergia, sólo durante su visita. */
  readonly guardaDias: number;
  readonly cambio: { readonly quien: string; readonly cuando: string } | null;
  readonly version: number;
}

export const MEDIDAS_DE_CODIGO = [4, 6, 8, 10] as const;

/** Cómo se imprimen los códigos: uno para todas las mesas. */
export interface DisenoDeCodigo {
  readonly color: Hex;
  readonly punto: 'cuadro' | 'redondo';
  readonly logo: boolean;
  readonly negocio: boolean;
  readonly escanea: boolean;
  /** En centímetros. */
  readonly mide: (typeof MEDIDAS_DE_CODIGO)[number];
}

export interface CodigoDeMesa {
  readonly mesaId: string;
  readonly numero: number;
  /** «Mesa 5», o como le digan hoy. */
  readonly nombre: string;
  /** Vacía sólo si el sistema de antes se la quitó: cambiarla le pone una. */
  readonly llave: string;
  /** Falso: lo apagaron en el sistema de antes. Cambiarlo lo enciende. */
  readonly abre: boolean;
  /** Lo último que salió de la impresora, con lo que decía ese papel. */
  readonly impreso: {
    readonly llave: string;
    readonly nombre: string;
    readonly cuando: string;
  } | null;
}

/** `codigos`: los de la sucursal de este aparato. */
export interface CodigosDeMesas {
  readonly mesas: readonly CodigoDeMesa[];
  readonly diseno: DisenoDeCodigo;
  /** Con cuál salió lo que está en las mesas. */
  readonly disenoImpreso: DisenoDeCodigo | null;
  readonly version: number;
}

/** `codigos-impresos`. Con `tanda` se deshace, si no salieron. */
export interface TandaDeCodigos {
  readonly tanda: string;
  readonly codigos: CodigosDeMesas;
}
