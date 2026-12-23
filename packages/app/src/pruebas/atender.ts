import type { CuentaEnPantalla } from '@morphiqpos/contracts';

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

/** La respuesta de una regla que no se cumplió. */
export const regla = (codigo: string) => ({
  ok: false,
  error: { codigo: 'REGLA_DE_NEGOCIO', datos: { regla: codigo } },
});
