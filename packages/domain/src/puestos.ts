import type { Rol } from '@morphiqpos/contracts';

import { esDeGerencia } from './permiso.ts';

/**
 * Quién da qué puesto. Almacén no se da hasta que tenga su pantalla; quien ya lo tiene lo conserva.
 *
 * Nadie da uno igual o más alto que el suyo, salvo la dueña o el dueño: si no, alguien de administración se haría un
 * dueño, entraría con él y ya no habría nadie arriba.
 */
const HASTA_GERENTE: readonly Rol[] = ['gerente', 'cajero', 'mesero', 'cocina'];

export function puestosQueDa(rol: Rol): readonly Rol[] {
  if (rol === 'dueno') return ['dueno', 'administrador', ...HASTA_GERENTE];
  return rol === 'administrador' ? HASTA_GERENTE : [];
}

/** Si puede tocar a alguien que ya tiene ese puesto. Es lo que da, más quien esté en almacén. */
export function puedeCambiarA(rol: Rol, suPuesto: Rol): boolean {
  const da = puestosQueDa(rol);
  return da.includes(suPuesto) || (suPuesto === 'almacen' && da.length > 0);
}

/** Dar o quitar un puesto que manda, y tocar el PIN de quien lo tiene, pide otra vez el PIN de quien lo hace. */
export const pideSuPin = (...puestos: readonly Rol[]): boolean => puestos.some(esDeGerencia);
