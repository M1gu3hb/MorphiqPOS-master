import type { MapaDeMesas } from '@morphiqpos/contracts';
import { repoMapa, repoMapaDeSiempre, repoSalon } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION, DEL_PISO } from '../mesas/roles.ts';
import { huella } from '../saneado.ts';
import { comoSalon, type SalonLeido } from './acomodo.ts';

/**
 * Cómo está el mapa, en una línea. Cambia con lo que se edita, también si lo cambió el motor viejo; no con
 * lo que pasa en el servicio: ocupar una mesa, o cerrar una sección, no le estorba a quien edita.
 */
function versionDe({ pisos, zonas, mesas }: SalonLeido): string {
  return huella({
    pisos,
    zonas: zonas.map(({ id, nombre, orden, pisoId }) => ({ id, nombre, orden, pisoId })),
    mesas: mesas.map(({ id, numero, nombre, zonaId, capacidad, forma, tamano, x, y, acomodo, deFijo }) => ({
      ...{ id, numero, nombre, zonaId, capacidad, forma, tamano, x, y, acomodo, deFijoId: deFijo?.id ?? null },
    })),
  });
}

export async function leerMapa(ctx: Contexto, sucursalId: string) {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const { hoy } = await leerAjustes(tx, organizacionId, ahora);
  const salon = comoSalon(
    await repoSalon.leerSalon(tx, organizacionId, sucursalId, hoy, { conVacias: true, atienden: DEL_PISO }),
  );
  const siguienteNumero = await repoMapa.siguienteNumero(tx, organizacionId);
  return { salon, hoy, siguienteNumero, version: versionDe(salon) };
}

export type MapaLeido = Awaited<ReturnType<typeof leerMapa>>;

/** El mapa para editarlo. */
export const verMapa = definirComando({
  nombre: 'mapa.ver',
  entidad: 'mesa',
  escribe: false,
  roles: DE_LA_DIRECCION,
  modulo: 'mesas',
  entrada: z.object({}),
  ejecutar: async (ctx: Contexto): Promise<MapaDeMesas> => {
    const donde = { organizacionId: ctx.ambito.organizacionId, sucursalId: sucursalDe(ctx.ambito) };
    const { salon, version, siguienteNumero } = await leerMapa(ctx, donde.sucursalId);
    const deSiempre = (await repoMapaDeSiempre.leerDeSiempre(ctx.tx, donde))?.guardadoEn.toISOString() ?? null;
    return { ...salon, version, siguienteNumero, deSiempre };
  },
});
