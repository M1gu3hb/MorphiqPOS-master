import { repoCuentas, repoSala, type Transaccion } from '@morphiqpos/data';
import { atiendeElPiso, esDeGerencia } from '@morphiqpos/domain';
import type { TopeDePuesto } from '@morphiqpos/domain/venta';

/** Cuánto puede descontar cada puesto sin permiso: lo que puso el negocio o, si no puso, lo de fábrica. */
const DIEZ_POR_CIENTO = 1000;
const TODO = 10_000;

function deFabrica(rol: string): TopeDePuesto {
  const topeBp = esDeGerencia(rol) ? TODO : atiendeElPiso(rol) ? DIEZ_POR_CIENTO : 0;
  return { topeBp, topeCentavos: null };
}

export async function topesDelNegocio(
  tx: Transaccion,
  organizacionId: string,
): Promise<(rol: string) => TopeDePuesto> {
  const guardados = await repoCuentas.leerTopes(tx, organizacionId);
  return (rol) => guardados.find((tope) => tope.rol === rol) ?? deFabrica(rol);
}

/** El tope de quien respalda un descuento ya puesto. Nulo si ya no trabaja aquí. */
export async function topeDeQuien(
  tx: Transaccion,
  organizacionId: string,
  empleoId: string,
): Promise<TopeDePuesto | null> {
  const empleo = await repoSala.empleoActivo(tx, organizacionId, empleoId);
  return empleo === null ? null : (await topesDelNegocio(tx, organizacionId))(empleo.rol);
}
