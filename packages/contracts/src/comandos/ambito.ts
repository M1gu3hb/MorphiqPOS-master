/**
 * El ámbito: quién opera, en qué negocio y desde dónde.
 *
 * Lo arma el servidor al resolver la sesión y llega cerrado a cada acción. Nunca se construye desde
 * lo que manda la pantalla: si una acción pudiera recibirlo, quien llama elegiría en qué negocio
 * escribe. `definirComando` rechaza cualquier entrada que declare una de sus claves.
 */

/** Los siete puestos de `empleos.rol`. La base tiene un `check` con estos mismos. */
export const ROLES = [
  'dueno',
  'administrador',
  'gerente',
  'cajero',
  'mesero',
  'cocina',
  'almacen',
] as const;

export type Rol = (typeof ROLES)[number];

export function esRol(valor: unknown): valor is Rol {
  return typeof valor === 'string' && (ROLES as readonly string[]).includes(valor);
}

/**
 * Quién ve todas las sucursales juntas: el dueño y el administrador, que responden por el negocio
 * entero. El gerente no, a propósito: es el encargado de SU sucursal.
 */
export const ROLES_CONSOLIDADOS = ['dueno', 'administrador'] as const satisfies readonly Rol[];

export function veConsolidado(rol: Rol): boolean {
  return (ROLES_CONSOLIDADOS as readonly Rol[]).includes(rol);
}

/** Lo que una acción sabe de quien la pide. Todo sale de la sesión del servidor. */
export interface Ambito {
  readonly organizacionId: string;
  /** Nula para quien no tiene sucursal fija (un dueño desde su teléfono). */
  readonly sucursalId: string | null;
  /** El aparato. Sin aparato no se puede abrir caja. */
  readonly terminalId: string | null;
  /** Apunta a `identidades`: es lo que queda en la auditoría. */
  readonly identidadId: string;
  readonly empleoId: string;
  readonly rol: Rol;
}
