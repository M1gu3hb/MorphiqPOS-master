import type { AspectoDelPortal } from '@morphiqpos/contracts';
import { repoImagenes } from '@morphiqpos/data';
import type { UsoDeImagen } from '@morphiqpos/domain/imagenes';

import { Rechazo } from '../fallos.ts';
import type { Contexto } from '../mesas/apartar.ts';

/**
 * Una imagen se pone sólo si este negocio la subió para eso y sigue guardada. La que ya estaba puesta se puede quedar, venga de donde
 * venga. `antes`: ésa.
 */
export async function exigirImagen({ tx, ambito }: Contexto, uso: UsoDeImagen, direccion: string, antes: string | null): Promise<void> {
  if (direccion === antes) return;
  if ((await repoImagenes.hayImagenes(tx)) && (await repoImagenes.sePuedeUsar(tx, ambito.organizacionId, uso, direccion))) return;
  throw new Rechazo('CONFLICTO_ESTADO', 'conflicto', { codigo: 'CONFLICTO_ESTADO', mensaje: 'Esa imagen ya no está guardada. Súbela otra vez.' });
}

type Guardado = AspectoDelPortal['guardado'] | null | undefined;
/** Lo mismo con la portada que trae cómo se ve una página, si trae. Las de este mismo sitio no se suben. */
export async function exigirPortada(ctx: Contexto, queda: Guardado, antes: Guardado): Promise<void> {
  const portada = queda?.cambios.portada;
  if (portada && !portada.startsWith('/')) await exigirImagen(ctx, 'portada', portada, antes?.cambios.portada ?? null);
}
