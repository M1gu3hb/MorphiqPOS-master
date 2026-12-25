import type { AcomodoDeMesa, MesaDelSalon, PisoDelSalon, Salon } from './salon.ts';

/**
 * El mapa de mesas al editarlo (P06). La pantalla manda cómo queda cada cosa que tocó, entera, y se guarda
 * todo junto o nada.
 */

/** La respuesta de `mapa`: lo mismo que `mesas`, y además los pisos y las secciones que siguen vacíos. */
export interface MapaDeMesas extends Salon {
  /** Cómo estaba el mapa. Se regresa al guardar, para no pisar lo que otra persona cambió mientras. */
  readonly version: string;
  /** El que le toca a la próxima mesa. Los números no se repiten en todo el negocio. */
  readonly siguienteNumero: number;
  /** Cuándo se marcó el mapa de siempre (ISO). Nulo: ninguno, y no hay a cuál volver. */
  readonly deSiempre?: string | null;
}

export interface ZonaPorGuardar {
  readonly id: string;
  readonly nombre: string;
  readonly orden: number;
  /** Nulo sólo si el mapa no tiene pisos. */
  readonly pisoId: string | null;
}

export interface MesaPorGuardar
  extends Pick<MesaDelSalon, 'id' | 'numero' | 'nombre' | 'zonaId' | 'capacidad' | 'forma'> {
  readonly acomodo: AcomodoDeMesa;
  /** Quién la atiende de fijo: el `id` de `equipo`. Nulo la deja sin nadie. Sin decirlo, sigue quien estaba. */
  readonly deFijoId?: string | null;
}

/**
 * Lo que pide `guardar-mapa`. Sólo va lo que cambió; lo que no va, se queda como está.
 *
 * Lo nuevo lleva un id que pone la pantalla (`crypto.randomUUID()`). Lo que se había quitado vuelve con el
 * mismo id: así se deshace.
 */
export interface CambiosDelMapa {
  /** La de `mapa`, o la que devolvió el último `guardar-mapa`. */
  readonly version: string;
  readonly pisos?: readonly PisoDelSalon[];
  readonly zonas?: readonly ZonaPorGuardar[];
  readonly mesas?: readonly MesaPorGuardar[];
  /** Por id. Una sección se quita ya sin mesas, y un piso ya sin secciones: se quitan o se pasan aquí mismo. */
  readonly quitar?: {
    readonly pisos?: readonly string[];
    readonly zonas?: readonly string[];
    readonly mesas?: readonly string[];
  };
}

/** También lo que contesta `volver-al-mapa-de-siempre`. */
export interface MapaGuardado {
  readonly version: string;
  readonly siguienteNumero: number;
}

/** Lo que contesta `cerrar-seccion`. */
export interface SeccionCerrada {
  readonly cerrada: boolean;
  /** Las mesas que siguen en uso, o que alguien espera hoy. Vacío al abrirla. */
  readonly quedan: readonly MesaQueQueda[];
}

export interface MesaQueQueda {
  readonly mesaId: string;
  readonly numero: number;
  readonly nombre: string | null;
  readonly porque: 'gente' | 'reserva';
  /** La de la reserva más próxima. */
  readonly hora: string | null;
}
