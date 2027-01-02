import { FOTOS_DE_LA_CARTA, type FotosDeLaCarta } from '@morphiqpos/contracts';
import { repoAjustes, repoCuentas, type Transaccion } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';

/** Cómo se enseña la carta en todo el negocio. La foto de cada platillo va con él. */

export const AJUSTE_DE_FOTOS = 'fotos_de_la_carta';
const fotosEntrada = z.enum(FOTOS_DE_LA_CARTA);
const guardado = z.object({ [AJUSTE_DE_FOTOS]: fotosEntrada });

export function fotosEn(valores: unknown): FotosDeLaCarta {
  const leido = guardado.safeParse(valores);
  return leido.success ? leido.data[AJUSTE_DE_FOTOS] : 'sin';
}

export async function fotosDeLaCarta(tx: Transaccion, organizacionId: string): Promise<FotosDeLaCarta> {
  return fotosEn((await repoCuentas.leerAjustes(tx, organizacionId)).valores);
}

export const fijarFotosDeLaCarta = definirComando({
  nombre: 'carta.fijar_fotos',
  entidad: 'configuracion',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({ fotos: fotosEntrada }),
  ejecutar: async ({ tx, ambito, auditar }: Contexto, { fotos }) => {
    const { organizacionId } = ambito;
    const antes = await fotosDeLaCarta(tx, organizacionId);
    await repoAjustes.guardarAjustes(tx, organizacionId, { [AJUSTE_DE_FOTOS]: fotos });
    auditar({ entidadId: organizacionId, payload: { antes, despues: fotos } });
    return { fotos };
  },
});
