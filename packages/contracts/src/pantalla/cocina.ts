import type { ComoVaElRenglon, EstadoDelPlatillo, OpcionesElegidas } from './cuenta.ts';
import type { EtiquetaParaLlevar } from './para-llevar.ts';

/** Lo que cocina tiene en curso, y lo que acaba de salir. */

export interface PlatilloDeComanda extends Partial<ComoVaElRenglon> {
  readonly id: string;
  readonly renglonId: string | null;
  readonly nombre: string;
  readonly cantidad: number;
  readonly opciones: readonly OpcionesElegidas[];
  readonly nota: string | null;
  readonly estado: EstadoDelPlatillo;
}

export interface ComandaEnPantalla {
  readonly id: string;
  /** Con ella se mueven sus platillos. */
  readonly cuentaId: string;
  /** Nulo si no es de una mesa. */
  readonly mesa: number | null;
  /** Es para llevar: se empaca, y se sirve cuando vengan por él. */
  readonly paraLlevar: EtiquetaParaLlevar | null;
  readonly ronda: number | null;
  readonly estacion: { readonly id: string | null; readonly nombre: string; readonly color: string };
  /** Quien la atiende. */
  readonly atiende: string | null;
  /** La atiendes tú: su aviso es para ti. */
  readonly esMia: boolean;
  readonly estado: EstadoDelPlatillo;
  /** La mesa ya pagó, y esto sigue en el fuego. */
  readonly cobrada: boolean;
  /** Instantes ISO. */
  readonly entro: string;
  readonly empezo: string | null;
  readonly salio: string | null;
  readonly servida: string | null;
  readonly platillos: readonly PlatilloDeComanda[];
}

export interface CocinaEnPantalla {
  readonly comandas: readonly ComandaEnPantalla[];
}
