import type { Rol } from '../comandos/ambito.ts';

/** Lo que el motor le contesta a la pantalla al entrar y al pedir las mesas. */

/** Con esto la pantalla saluda. No lleva ids: el servidor ya sabe quién es por la sesión. */
export interface SesionEnPantalla {
  readonly nombre: string;
  readonly rol: Rol;
  readonly negocio: string;
  readonly sucursal: string | null;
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

export interface ZonaDelSalon {
  readonly id: string;
  readonly nombre: string;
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
  readonly x: number;
  readonly y: number;
  readonly estado: EstadoDeMesa;
  readonly personas: number;
  /** Instante ISO en que se ocupó. */
  readonly ocupadaDesde: string | null;
  /** Quien la atiende, si alguien la tomó. */
  readonly atiende: string | null;
  /** La mesa principal del grupo, si está unida a otra. */
  readonly unidaA: string | null;
}

export interface Salon {
  readonly zonas: readonly ZonaDelSalon[];
  readonly mesas: readonly MesaDelSalon[];
}
