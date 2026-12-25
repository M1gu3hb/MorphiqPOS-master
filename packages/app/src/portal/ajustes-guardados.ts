import type { AjustesDelPortal, AjustesDeVenta, AspectoDelPortal } from '@morphiqpos/contracts';
import { GUARDA_DIAS } from '@morphiqpos/domain/portal';
import { z } from 'zod';

import { historialGuardado, type Historial } from '../por-partes.ts';
import { aspectoGuardado } from './aspecto.ts';

/**
 * El portal del comensal en el documento del negocio. El motor viejo tiene sus propias claves (`portal_qr_…`) y no
 * conoce ésta: al guardar la conserva. Los porcentajes de propina no se guardan aquí: los manda «Ventas y cobro».
 */
export const CLAVE_PORTAL = 'portal_comensal';

/** Cuánto se pueden guardar los datos de los clientes: por lo menos un día, y nunca más de un año. */
export const guardaDiasEntrada = z.number().int().min(1).max(365);

/** Sin esto, o dañado, está apagado: abrirle la puerta a la calle lo decide el negocio. */
const guardado = aspectoGuardado.extend({
  encendido: z.boolean().catch(false),
  pide: z.boolean().catch(true),
  llamar: z.boolean().catch(true),
  cuenta: z.boolean().catch(true),
  propina: z.boolean().catch(true),
  confirma: z.enum(['mesero', 'mesa']).catch('mesero'),
  guardaDias: guardaDiasEntrada.catch(GUARDA_DIAS),
  cambios: historialGuardado,
});

export interface PortalGuardado {
  readonly puede: Omit<AjustesDelPortal, 'porcentajes'>;
  readonly aspecto: AspectoDelPortal;
  readonly guardaDias: number;
  readonly historial: Historial;
}

export function portalGuardado(valores: unknown): PortalGuardado {
  const documento = z.object({ [CLAVE_PORTAL]: z.unknown() }).safeParse(valores);
  const leido = guardado.safeParse(documento.success ? documento.data[CLAVE_PORTAL] : undefined);
  const {
    guardado: diseno,
    colores,
    cambios,
    guardaDias,
    ...puede
  } = leido.success ? leido.data : guardado.parse({});
  return { puede, aspecto: { guardado: diseno, colores }, guardaDias, historial: cambios };
}

/** Lo que de verdad se puede desde el teléfono: la propina, sólo si «Ventas y cobro» deja que la elija el cliente. */
export const loQueSePuede = (
  puede: PortalGuardado['puede'],
  propina: AjustesDeVenta['propina'],
): AjustesDelPortal => ({
  ...puede,
  propina: puede.propina && propina.activa && propina.elige !== 'caja',
  porcentajes: propina.sugeridas,
});
