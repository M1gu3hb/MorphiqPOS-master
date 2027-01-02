import type { FotosDeLaCarta } from './carta-para-editar.ts';
import type { LogoDelNegocio } from './imagenes.ts';
import type { AjustesDeReservas } from './reservas-en-linea.ts';

/** Lo que el negocio dice de sí mismo: en sus papeles, en la página de sus clientes y al reservar. */

/** De qué ancho es el rollo, en milímetros. */
export const ANCHOS_DE_PAPEL = [58, 80] as const;
export type AnchoDePapel = (typeof ANCHOS_DE_PAPEL)[number];

/** Cuántas letras caben en cada dato. */
export const LARGOS_DEL_NEGOCIO = { nombre: 60, direccion: 90, telefono: 24, mensaje: 48 } as const;

/** Lo más que puede ser la meta del día, en centavos. */
export const META_MAXIMA = 9_999_999_900;

export interface PapelDelNegocio {
  /** Lo que dice al final del ticket. */
  readonly mensaje: string;
  readonly anchoMm: AnchoDePapel;
}

/** El único: es el mismo que usan las reservas en línea. */
export interface HorarioDelNegocio extends Pick<AjustesDeReservas, 'semana' | 'cerrados'> {
  /** Se regresa al guardarlo, para no pisar lo que otra persona cambió. Cambia también con los ajustes de las reservas. */
  readonly version: number;
}

/** La respuesta de `negocio` y de `guardar-negocio`. */
/**
 * Cómo se ve MorphiqPOS en todos los aparatos del negocio. Sólo lo que no va como de fábrica. Qué hay para escoger lo dice la pantalla
 * (site/panel/secciones): lo que un aparato no conoce, no lo toma en cuenta.
 */
export type AparienciaDelNegocio = Readonly<
  Partial<{
    tema: string;
    paleta: string;
    movimiento: string;
    /** De 0 a 1. */
    transparencia: number;
    fondoEstilo: string;
    /** De 0 a 1. */
    fondoIntensidad: number;
    cifras: string;
    colorCategoria: boolean;
  }>
>;

export interface NegocioEnPantalla {
  /** Cambia con el nombre, las señas, el papel, la apariencia, el logo y las fotos: lo que lee cualquiera del equipo. Lo demás no la mueve. */
  readonly version: string;
  readonly nombre: string;
  /** Los de esta sucursal. */
  readonly direccion: string | null;
  readonly telefono: string | null;
  readonly papel: PapelDelNegocio;
  /** Nulo: nunca lo ha puesto. Se guarda con versión 0. */
  readonly horario: HorarioDelNegocio | null;
  /** Cuánto quiere vender al día. Nulo: no la ha puesto, o quien pregunta no lleva el negocio. */
  readonly metaDiaCentavos: number | null;
  /** Si alguna vez ya se guardó «Portal QR». Nulo: quien pregunta no lleva el negocio, o su plan no lo trae. */
  readonly portalPuesto: boolean | null;
  readonly apariencia: AparienciaDelNegocio;
  /** Nulo: no lo ha subido. */
  readonly logo: LogoDelNegocio | null;
  /** Cómo se ven los platillos al tomar la orden. */
  readonly fotos: FotosDeLaCarta;
  /** Si sus imágenes se guardan en el servidor. En falso, cada una se queda en el aparato que la puso. */
  readonly imagenes?: boolean;
}

/** Lo que pide `guardar-negocio`: sólo va lo que cambió. Un texto vacío lo quita; el nombre no se puede quitar. */
export interface CambiosDelNegocio {
  readonly nombre?: string;
  readonly direccion?: string;
  readonly telefono?: string;
  readonly papel?: Partial<PapelDelNegocio>;
  /** Nula la quita. */
  readonly metaDiaCentavos?: number | null;
  /** Nulo lo quita. */
  readonly logo?: LogoDelNegocio | null;
  /** Nulo: como de fábrica. */
  readonly apariencia?: { readonly [K in keyof AparienciaDelNegocio]?: AparienciaDelNegocio[K] | null };
}
