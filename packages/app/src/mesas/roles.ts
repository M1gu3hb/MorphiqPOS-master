import { ROLES, veConsolidado } from '@morphiqpos/contracts';
import { atiendeElPiso, esDeGerencia } from '@morphiqpos/domain';
import { puedeMoverLaCocina } from '@morphiqpos/domain/cocina';

/** Los puestos de cada parte del servicio, según las reglas. */
export const DEL_PISO = ROLES.filter(atiendeElPiso);
export const DE_LA_COCINA = ROLES.filter(puedeMoverLaCocina);
export const DE_LA_CAJA = ROLES.filter((rol) => rol === 'cajero' || esDeGerencia(rol));
/** Quien configura el negocio: la dueña y la administración. */
export const DE_LA_DIRECCION = ROLES.filter(veConsolidado);
export const esDeLaDireccion = (rol: string): boolean => DE_LA_DIRECCION.some((uno) => uno === rol);
