import { CODIGOS_ERROR, ErrorDominio, type MapaGuardado } from '@morphiqpos/contracts';
import { repoMapa, repoMapaDeSiempre, repoSala } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { losQueAtienden } from '../mesas/de-fijo.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { acomodoEntrada, type SalonLeido } from './acomodo.ts';
import { escribirMapa, exigirElMismo, exigirNumerosLibres, resumen, revisarBajas } from './escribir.ts';
import { leerMapa } from './ver.ts';

/** El mapa de siempre: el negocio marca uno, y después de una noche especial vuelve a él. */

const piso = z.object({ id: z.string(), nombre: z.string(), orden: z.number() });
const zona = piso.extend({ pisoId: z.string().nullable() });
const mesa = z.object({
  id: z.string(),
  numero: z.number(),
  nombre: z.string().nullable(),
  zonaId: z.string().nullable(),
  capacidad: z.number(),
  forma: z.string(),
  tamano: z.string(),
  x: z.number(),
  y: z.number(),
  acomodo: acomodoEntrada.nullable(),
  deFijoId: z.string().nullable(),
});
const marcado = z.object({ pisos: z.array(piso), zonas: z.array(zona), mesas: z.array(mesa) });
type Marcado = z.infer<typeof marcado>;

/** Sólo el mapa: nada de lo que pasa en el servicio. */
const soloElMapa = ({ pisos, zonas, mesas }: SalonLeido): Marcado =>
  marcado.parse({ pisos, zonas, mesas: mesas.map((una) => ({ ...una, deFijoId: una.deFijo?.id ?? null })) });

const COMUN = { entidad: 'sucursal', escribe: true, roles: DE_LA_DIRECCION, modulo: 'mesas' } as const;
const entrada = z.object({ version: z.string().min(1).max(100) });
const dondeDe = ({ ambito }: Contexto): repoMapa.DondeEsta => ({
  organizacionId: ambito.organizacionId,
  sucursalId: sucursalDe(ambito),
});

/** El mapa que se está viendo es el de siempre. Le gana al que estaba marcado. */
export const marcarDeSiempre = definirComando({
  ...COMUN,
  nombre: 'mapa.marcar_de_siempre',
  entrada,
  ejecutar: async (ctx: Contexto, { version }): Promise<{ readonly deSiempre: string }> => {
    const { tx, ambito, ahora } = ctx;
    const donde = dondeDe(ctx);
    await repoMapa.apartarMapa(tx, donde);
    const actual = await leerMapa(ctx, donde.sucursalId);
    exigirElMismo(actual, version);
    await repoMapaDeSiempre.marcarDeSiempre(tx, donde, { mapa: soloElMapa(actual.salon), empleadoId: ambito.empleoId, ahora });
    ctx.auditar({ entidadId: donde.sucursalId, payload: { mesas: actual.salon.mesas.length } });
    return { deSiempre: ahora.toISOString() };
  },
});

async function elDeSiempre({ tx }: Contexto, donde: repoMapa.DondeEsta): Promise<Marcado> {
  const guardado = marcado.safeParse((await repoMapaDeSiempre.leerDeSiempre(tx, donde))?.mapa);
  if (!guardado.success) {
    throw new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_INVALIDA, 'Todavía no has dicho cuál es el mapa de siempre.');
  }
  const { mesas } = guardado.data;
  // Quien ya no trabaja aquí no vuelve con el mapa.
  const atienden = await losQueAtienden(tx, donde, mesas.map((una) => una.deFijoId));
  return {
    ...guardado.data,
    mesas: mesas.map((una) => ({ ...una, deFijoId: atienden.has(una.deFijoId ?? '') ? una.deFijoId : null })),
  };
}

interface ConId {
  readonly id: string;
}
const idsDe = (cosas: readonly ConId[]) => cosas.map((una) => una.id);
/** De lo que había, lo que en el otro no está. */
const sobran = (habia: readonly ConId[], quedan: readonly ConId[]) =>
  idsDe(habia).filter((id) => !quedan.some((una) => una.id === id));
/** De lo que queda, lo que no está ya igual. */
const cambian = <T extends ConId>(habia: readonly T[], quedan: readonly T[]) => {
  const ya = new Map(habia.map((una) => [una.id, JSON.stringify(una)]));
  return quedan.filter((una) => ya.get(una.id) !== JSON.stringify(una));
};

/**
 * Deja el mapa como el de siempre. Una mesa que está en los dos sólo cambia de lugar: su cuenta, su gente y su reserva siguen con
 * ella. Una que allá no existe se quita, y si está en uso se dice cuál y no se hace nada.
 */
export const volverAlDeSiempre = definirComando({
  ...COMUN,
  nombre: 'mapa.volver_al_de_siempre',
  entrada,
  ejecutar: async (ctx: Contexto, { version }): Promise<MapaGuardado> => {
    const { tx } = ctx;
    const donde = dondeDe(ctx);
    await repoMapa.apartarMapa(tx, donde);
    const siempre = await elDeSiempre(ctx, donde);
    // Nadie las abre ni las reserva mientras tanto: también las que van a volver.
    const deAhora = (await leerMapa(ctx, donde.sucursalId)).salon.mesas;
    const todas = [...new Set([...idsDe(deAhora), ...idsDe(siempre.mesas)])];
    if (todas.length > 0) await repoSala.bloquearMesas(tx, donde.organizacionId, todas);

    const antes = await leerMapa(ctx, donde.sucursalId);
    exigirElMismo(antes, version);
    const actual = soloElMapa(antes.salon);
    const quitar = {
      mesas: sobran(actual.mesas, siempre.mesas),
      zonas: sobran(actual.zonas, siempre.zonas),
      pisos: sobran(actual.pisos, siempre.pisos),
    };
    await revisarBajas(ctx, antes, quitar.mesas, 'En el mapa de siempre no está.');
    const pone = {
      pisos: cambian(actual.pisos, siempre.pisos),
      zonas: cambian(actual.zonas, siempre.zonas),
      mesas: cambian(actual.mesas, siempre.mesas),
      quitar,
    };
    await exigirNumerosLibres(ctx, donde, pone.mesas);
    await escribirMapa(ctx, donde, antes.salon, { ...pone, visibles: idsDe([...actual.zonas, ...siempre.zonas]) });

    ctx.auditar({ entidadId: donde.sucursalId, payload: resumen(antes.salon, pone) });
    const despues = await leerMapa(ctx, donde.sucursalId);
    return { version: despues.version, siguienteNumero: despues.siguienteNumero };
  },
});
