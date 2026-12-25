import type { AjustesDeReservas } from './reservas-en-linea.ts';

/** Lo que el negocio dice de sí mismo: en sus papeles, en la página de sus clientes y al reservar. */

/** De qué ancho es el rollo, en milímetros. */
export const ANCHOS_DE_PAPEL = [58, 80] as const;
export type AnchoDePapel = (typeof ANCHOS_DE_PAPEL)[number];

/** Cuántas letras caben en cada dato. */
export const LARGOS_DEL_NEGOCIO = { nombre: 60, direccion: 90, telefono: 24, mensaje: 48 } as const;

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
export interface NegocioEnPantalla {
  readonly nombre: string;
  /** Los de esta sucursal. */
  readonly direccion: string | null;
  readonly telefono: string | null;
  readonly papel: PapelDelNegocio;
  /** Nulo: nunca lo ha puesto. Se guarda con versión 0. */
  readonly horario: HorarioDelNegocio | null;
}

/** Lo que pide `guardar-negocio`: sólo va lo que cambió. Un texto vacío lo quita; el nombre no se puede quitar. */
export interface CambiosDelNegocio {
  readonly nombre?: string;
  readonly direccion?: string;
  readonly telefono?: string;
  readonly papel?: Partial<PapelDelNegocio>;
}
