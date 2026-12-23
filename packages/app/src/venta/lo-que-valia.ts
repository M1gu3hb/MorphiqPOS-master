import { ROLES } from '@morphiqpos/contracts';
import { repoCuentas } from '@morphiqpos/data';

import { leerAjustes } from '../ajustes.ts';
import type { Contexto } from '../mesas/apartar.ts';
import type { CambioDeVenta } from './ajustes-guardados.ts';
import { topesDelNegocio } from './topes.ts';

/**
 * Una cuenta abierta que no trae escrito su IVA, o el tope de su descuento, usa el del negocio. Antes de cambiarlo
 * se le anota el que valía: mover un ajuste no le cambia el total a nadie que ya está sentado.
 *
 * Con el documento del negocio ya apartado, y antes de guardar el cambio.
 */
export async function anotarLoQueValia(
  { tx, ambito, ahora }: Contexto,
  { iva, descuentos }: CambioDeVenta,
): Promise<void> {
  const { organizacionId } = ambito;
  const { impuestoSinAnotar, venta } = await leerAjustes(tx, organizacionId, ahora);
  if (iva !== undefined) await repoCuentas.anotarIva(tx, organizacionId, impuestoSinAnotar);
  if (descuentos?.topes !== undefined) {
    const topeDe = await topesDelNegocio(tx, organizacionId, venta);
    await repoCuentas.anotarTopes(
      tx,
      organizacionId,
      ROLES.map((rol) => ({ rol, ...topeDe(rol) })),
    );
  }
}
