import { repoInsumos } from '@morphiqpos/data';

import type { Contexto } from '../mesas/apartar.ts';

/**
 * El insumo de un nombre escrito a mano. Uno que ya existe es el mismo: no se hace otro. Si se unió, es el que se
 * quedó; si estaba archivado, vuelve. Quien llama revisa que se mida igual.
 */
export async function insumoEscrito(
  { tx, ambito }: Contexto,
  datos: repoInsumos.DatosDelInsumo,
): Promise<{ readonly id: string; readonly unidad: string }> {
  const { organizacionId } = ambito;
  const buscar = () => repoInsumos.insumoLlamado(tx, organizacionId, datos.nombre);
  let suyo = await buscar();
  if (suyo === undefined) {
    const id = await repoInsumos.crearInsumo(tx, organizacionId, datos);
    if (id !== null) return { id, unidad: datos.unidad };
    // Otra nota lo dio de alta en este momento.
    suyo = await buscar();
  }
  if (suyo === undefined) throw new Error('El insumo no se pudo crear y tampoco está.');
  if (!suyo.activo) await repoInsumos.activarInsumo(tx, organizacionId, suyo.id, true);
  return suyo;
}
