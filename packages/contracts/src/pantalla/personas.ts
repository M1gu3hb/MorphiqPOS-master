import type { Rol } from '../comandos/ambito.ts';

/** Quién trabaja aquí, en qué puesto y con qué entra (P10). Un PIN nunca viene en la lista. */

export interface PersonaDelEquipo {
  /** Su empleo. */
  readonly id: string;
  readonly nombre: string;
  readonly puesto: Rol;
  readonly conPin: boolean;
  /** Cuándo entró por última vez. Nulo: todavía no entra. */
  readonly ultima: string | null;
  /** Es quien está mirando. */
  readonly esYo: boolean;
  /** Quien mira puede cambiarle algo. A sí mismo, sólo el nombre y el PIN. */
  readonly seCambia: boolean;
}

/** La respuesta de `personas`. */
export interface PersonasDelNegocio {
  readonly personas: readonly PersonaDelEquipo[];
  /** Dadas de baja. Su historia se queda, y pueden volver. */
  readonly yaNoEstan: readonly Pick<PersonaDelEquipo, 'id' | 'nombre' | 'puesto' | 'seCambia'>[];
  /** Qué puestos da quien mira. */
  readonly doy: readonly Rol[];
  /** El de quien puede cambiar, si el servidor tiene con qué guardarlos. */
  readonly veoPin: boolean;
  /** El último cambio, si es de quien mira y todavía se deshace: se manda a `deshacer-persona`. */
  readonly seDeshace: string | null;
}

/** Lo que contesta dar un PIN. Nulo: ya se había dado con ese mismo intento y no se vuelve a enseñar; hay que ponerle otro. */
export interface PinDado {
  readonly id: string;
  readonly pin: string | null;
}
