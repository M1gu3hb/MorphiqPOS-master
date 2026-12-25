import { repoAjustes, type Transaccion } from '@morphiqpos/data';

import { Rechazo } from './fallos.ts';
import { loQueChoca, type Historial } from './por-partes.ts';

const ALGUIEN = 'Otra persona';

/** Quién lo cambió por última vez, para decirlo en la pantalla. */
export async function quienCambio(
  tx: Transaccion,
  organizacionId: string,
  { ultimo }: Historial,
): Promise<{ readonly quien: string; readonly cuando: string } | null> {
  if (ultimo === null) return null;
  const quien = await repoAjustes.nombreDeEmpleo(tx, organizacionId, ultimo.de);
  return { quien: quien ?? ALGUIEN, cuando: ultimo.cuando };
}

/** Si otro cambió lo mismo después de lo que se vio, no se le pasa por encima: se dice quién fue. */
export async function exigirQueNoChoque(
  tx: Transaccion,
  organizacionId: string,
  historial: Historial,
  vista: number,
  partes: readonly string[],
): Promise<void> {
  const chocan = loQueChoca(historial, vista, partes);
  const de = historial.desde[chocan[0] ?? '']?.de;
  if (de === undefined) return;
  const quien = (await repoAjustes.nombreDeEmpleo(tx, organizacionId, de)) ?? ALGUIEN;
  throw new Rechazo('CONFLICTO_ESTADO', 'conflicto', {
    codigo: 'CONFLICTO_ESTADO',
    mensaje: `${quien} cambió esto mientras lo veías.`,
    datos: { quien, partes: chocan.join(',') },
  });
}
