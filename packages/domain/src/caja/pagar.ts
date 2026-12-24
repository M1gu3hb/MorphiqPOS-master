import { conPinDeGerencia, esDeGerencia, type Permiso } from '../permiso.ts';
import { permisoParaMover, type ReglasDeSalida } from './quien-puede.ts';

/**
 * Quién paga una nota o un gasto con el dinero de una caja: gerencia, y quien diga el ajuste del negocio. Si les
 * toca a la caja y al almacén, lo que paga cualquiera de los dos cuenta para el mismo límite que un retiro. A
 * quien no le toca se le pide el PIN de gerencia.
 */
export function permisoParaPagar(rol: string, montoCentavos: bigint, reglas: ReglasDeSalida): Permiso {
  if (esDeGerencia(rol)) return 'libre';
  if (rol !== 'cajero' && rol !== 'almacen') return conPinDeGerencia(rol);
  if (rol === 'almacen' && reglas.pagaProveedores === 'almacen') return 'libre';
  if (rol === 'almacen' && reglas.pagaProveedores === 'caja') return 'con_pin';
  return permisoParaMover('cajero', 'gasto', montoCentavos, reglas);
}
