import type { CajaEnPantalla, CorteEnPantalla } from '@morphiqpos/contracts';

import { verCaja } from '../caja/ver.ts';
import type { Servicio } from './servicio.ts';

/** La caja con su corte, como la ve la dueña: quien la lleva no lo ve hasta que cuenta. Sin id, la del cajero. */
export async function cajaConCorte(
  s: Servicio,
  cajaId?: string,
): Promise<CajaEnPantalla & { readonly corte: CorteEnPantalla }> {
  const { caja } = await s.como('Dueña', { aparato: 'caja' }).hace(verCaja, { cajaId });
  if (caja?.corte == null) throw new Error('No hay caja, o no trae su corte.');
  return { ...caja, corte: caja.corte };
}

/** Lo que debe haber en el cajón. */
export const debeHaber = async (s: Servicio, cajaId?: string): Promise<number> =>
  (await cajaConCorte(s, cajaId)).corte.esperadoCentavos;
