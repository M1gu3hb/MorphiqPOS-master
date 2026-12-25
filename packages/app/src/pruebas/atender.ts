import type { CocinaPorEstacion, CuentaEnPantalla } from '@morphiqpos/contracts';

import { verCocina } from '../cocina/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import type { Servicio } from './servicio.ts';

/** Sienta una mesa, le toma la orden y la manda: queda lista para cobrarse. */
export async function atender(
  s: Servicio,
  numero: number,
  pedido: readonly (readonly [platillo: string, cantidad?: number])[],
): Promise<CuentaEnPantalla> {
  const mesera = s.como('Mesera');
  const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(numero), personas: 2 });
  await mesera.hace(guardarRenglones, {
    cuentaId,
    agregar: pedido.map(([platillo, cantidad = 1]) => ({
      productoId: s.platillo(platillo),
      cantidad,
    })),
  });
  return (await mesera.hace(enviarACocina, { cuentaId })).cuenta;
}

/** La pantalla de cocina completa, como la ve alguien. */
export async function laCocina(quien: ReturnType<Servicio['como']>, estacionId?: string): Promise<CocinaPorEstacion> {
  const cocina = await quien.hace(verCocina, estacionId === undefined ? {} : { estacionId });
  if ('igual' in cocina) throw new Error('No se mandó ninguna huella y contestó que sigue igual.');
  return cocina;
}

/** La respuesta de una regla que no se cumplió. */
export const regla = (codigo: string) => ({
  ok: false,
  error: { codigo: 'REGLA_DE_NEGOCIO', datos: { regla: codigo } },
});
