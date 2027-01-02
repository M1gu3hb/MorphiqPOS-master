import type { Rol } from '../comandos/ambito.ts';
import type { LadoDeDemostracion } from './demostracion.ts';
import type { LlamadaDeMesa } from './portal-en-piso.ts';
import type { TramoAbierto } from './reservas-en-linea.ts';

/** Lo que el motor le contesta a la pantalla al entrar y al pedir las mesas. */

/** Con esto la pantalla saluda. No lleva ids: el servidor ya sabe quién es por la sesión. */
export interface SesionEnPantalla {
  /** Quién es, para no confundir a dos con el mismo nombre y puesto. */
  readonly id: string;
  readonly nombre: string;
  readonly rol: Rol;
  readonly negocio: string;
  /** Nula en un aparato nuevo cuando el negocio tiene varias: la dueña elige con `elegir-sucursal`. */
  readonly sucursal: string | null;
  /** En la demostración, cuál de los dos negocios es. Nulo en todos los demás: ahí nada del modo automático existe. */
  readonly demostracion: LadoDeDemostracion | null;
}

/** La respuesta de `sucursales`: entre cuáles se puede elegir. */
export interface SucursalesEnPantalla {
  readonly sucursales: readonly { readonly id: string; readonly nombre: string }[];
}

/** Los estados de `mesas.estado`. La base tiene un `check` con estos mismos. */
export const ESTADOS_DE_MESA = [
  'libre',
  'esperando_orden',
  'pedido_enviado',
  'en_preparacion',
  'en_espera_entrega',
  'ocupada',
  'cuenta_solicitada',
  'limpieza',
  'pagada',
  'cancelada',
] as const;

export type EstadoDeMesa = (typeof ESTADOS_DE_MESA)[number];
export type FormaDeMesa = 'redonda' | 'cuadrada' | 'rectangular';
export type TamanoDeMesa = 'chica' | 'mediana' | 'grande';

/** Una pestaña del mapa: «Piso 1», «Balcón». */
export interface PisoDelSalon {
  readonly id: string;
  readonly nombre: string;
  readonly orden: number;
}

export interface ZonaDelSalon {
  readonly id: string;
  readonly nombre: string;
  readonly orden?: number;
  /** En qué piso está. Nulo si el mapa no tiene pisos. */
  readonly pisoId?: string | null;
  /** No recibe gente nueva: ni sentarla, ni reservarle, ni pasarla ahí. Lo que ya está, sigue. */
  readonly cerrada?: boolean;
}

/** Cómo se dibuja una mesa. En los puntos del plano: 100 de ancho, y una redonda de cuatro mide 11. */
export interface AcomodoDeMesa {
  /** Su centro. */
  readonly x: number;
  readonly y: number;
  /** Lo que ocupa con sus sillas, ya girada. */
  readonly ancho: number;
  readonly alto: number;
  /** En grados. */
  readonly giro: number;
  /** Cuántas sillas hay arriba, a la derecha, abajo y a la izquierda. Juntas son su `capacidad`. */
  readonly sillas: readonly [number, number, number, number];
  /** Un banco de barra. */
  readonly banco: boolean;
}

export interface MesaDelSalon {
  readonly id: string;
  readonly numero: number;
  readonly nombre: string | null;
  /** Nula si la mesa no tiene zona. */
  readonly zonaId: string | null;
  readonly capacidad: number;
  readonly forma: FormaDeMesa;
  readonly tamano: TamanoDeMesa;
  /** La esquina de arriba a la izquierda, en los puntos del motor viejo. Con `acomodo` no hacen falta. */
  readonly x: number;
  readonly y: number;
  /** Nulo si no se ha acomodado en el mapa nuevo, o si después la movió el motor viejo. */
  readonly acomodo?: AcomodoDeMesa | null;
  readonly estado: EstadoDeMesa;
  readonly personas: number;
  /** Instante ISO en que se ocupó. */
  readonly ocupadaDesde: string | null;
  /** Quien la atiende, si alguien la tomó. */
  readonly atiende: string | null;
  /** Quien la atiende de fijo. Si la abre la caja o la gerencia, queda a su nombre. */
  readonly deFijo?: { readonly id: string; readonly nombre: string } | null;
  /** La mesa principal del grupo, si está unida a otra. */
  readonly unidaA: string | null;
  /** Con ella se pide todo lo de la cuenta. En un grupo sólo la tiene la principal. */
  readonly cuentaId: string | null;
  /** Lo que lleva la cuenta, en centavos. */
  readonly consumoCentavos: number;
  /** Ya se le llevó la cuenta: falta cobrarla. */
  readonly cuentaEnMesa: boolean;
  /** Quien la apartó para hoy. */
  readonly reserva: ReservaEnPantalla | null;
  /**
   * Quienes la reservaron en línea para hoy y todavía no se sientan, por hora. A diferencia de `reserva`, puede haber varias,
   * y sólo estorban a su hora: para sentar a otros que la alcancen hay que decir `aunqueReservada`.
   */
  readonly enLinea?: readonly ReservaEnLineaDeMesa[];
  /** Por qué está fuera de servicio, si lo está. */
  readonly fuera: string | null;
  /** Pidieron o llaman desde sus teléfonos. Nula, o sin decir, si no hay nada que atender. */
  readonly llamada?: LlamadaDeMesa | null;
}

/** Sin confirmar, la mesa ya se le guarda, y todavía falta contestarle o que pague. */
export interface ReservaEnLineaDeMesa extends ReservaEnPantalla {
  readonly confirmada: boolean;
}

export interface ReservaEnPantalla {
  readonly id: string;
  /** «HH:MM», hora del negocio. */
  readonly hora: string;
  readonly nombre: string;
  readonly personas: number;
}

export interface Salon {
  /** En su orden, también los que todavía no tienen mesas. Vacío: el mapa es uno solo. */
  readonly pisos?: readonly PisoDelSalon[];
  readonly zonas: readonly ZonaDelSalon[];
  readonly mesas: readonly MesaDelSalon[];
  /**
   * A qué horas abre hoy, en minutos: las 00:30 de esta noche son 1470. Vacío: hoy no abre. Nulo: el negocio no ha puesto su
   * horario, y entonces no limita nada.
   */
  readonly abre?: readonly TramoAbierto[] | null;
}
