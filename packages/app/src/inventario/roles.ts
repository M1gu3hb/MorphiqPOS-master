import { ROLES } from '@morphiqpos/contracts';
import { esDeGerencia } from '@morphiqpos/domain';

/** Quien decide sobre recetas, costos y proveedores. */
export const DE_GERENCIA = ROLES.filter(esDeGerencia);
/** Quien lleva el almacén: ve lo que hay, sus costos y lo que falta. */
export const DEL_ALMACEN = ROLES.filter((rol) => rol === 'almacen' || esDeGerencia(rol));
/** Quien cuenta y anota lo que se echó a perder. */
export const DE_LA_COCINA_Y_EL_ALMACEN = ROLES.filter(
  (rol) => rol === 'cocina' || rol === 'almacen' || esDeGerencia(rol),
);
/** Quien pudo haber hecho algo que se deshace: también la caja, que paga las notas. */
export const DE_LO_QUE_SE_DESHACE = ROLES.filter((rol) => rol !== 'mesero');
/** Quien recibe la nota y la paga. */
export const DE_LAS_COMPRAS = ROLES.filter((rol) => rol === 'cajero' || rol === 'almacen' || esDeGerencia(rol));
