import type { PreparacionCorta, RecetaEnPantalla } from '@morphiqpos/contracts';
import { repoInsumos, repoRecetas } from '@morphiqpos/data';
import { aDiezmilesimas, deDiezmilesimas, redondear } from '@morphiqpos/domain/dinero';
import { cabeDentro, daLaVuelta } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import {
  cantidadEntrada,
  idONulo,
  mermaEntrada,
  nombreEntrada,
  unidadEntrada,
  versionEntrada,
} from '../inventario/entradas.ts';
import { insumoEscrito } from '../inventario/escrito.ts';
import { yaCambio } from '../inventario/insumos.ts';
import { leerLibro } from '../inventario/libro.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { deQuien, recetaEnPantalla, recetaInvalida } from './ver.ts';

const renglonEntrada = z.object({
  de: z.discriminatedUnion('tipo', [
    z.object({ tipo: z.literal('insumo'), id }),
    z.object({ tipo: z.literal('preparacion'), id }),
    /** No existía: se crea aquí. Si ya hay uno con ese nombre, se usa ése. */
    z.object({ tipo: z.literal('nuevo'), nombre: nombreEntrada, unidad: unidadEntrada }),
  ]),
  cantidad: cantidadEntrada,
  mermaPb: mermaEntrada,
  cuando: z.enum(['siempre', 'aqui', 'llevar']),
});
type RenglonEntrada = z.infer<typeof renglonEntrada>;

const MEDIDAS: Readonly<Record<string, string>> = { g: 'gramos', ml: 'mililitros', pieza: 'piezas' };

/** Guarda la receta completa: queda la que se manda, o no cambia nada. Lo ya vendido no se mueve. */
export const guardarReceta = definirComando({
  nombre: 'recetas.guardar',
  entidad: 'receta',
  escribe: true,
  roles: DE_GERENCIA,
  modulo: 'recetas',
  entrada: z.object({
    de: deQuien,
    version: versionEntrada,
    rinde: cantidadEntrada,
    renglones: z.array(renglonEntrada).max(80),
  }),
  ejecutar: async (ctx: Contexto, { de, version, rinde, renglones }): Promise<RecetaEnPantalla> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    // Siempre en el mismo orden: preparaciones, platillo, insumos.
    await repoRecetas.apartarPreparaciones(tx, organizacionId);
    const antes = await apartar(ctx, de);
    if (antes.version !== version) throw yaCambio(`la receta de ${antes.nombre}`, antes.version);

    const porciones = de.tipo === 'platillo' ? rinde : '1';
    const escritos: repoRecetas.RenglonNuevo[] = [];
    for (const uno of renglones) {
      const { cosaId, unidad } = await queEs(ctx, uno.de);
      escritos.push({
        de: uno.de.tipo === 'preparacion' ? 'preparacion' : 'insumo',
        cosaId,
        unidad,
        cantidad: deUnaPorcion(uno.cantidad, porciones),
        escrita: uno.cantidad,
        mermaPb: uno.mermaPb,
        // Una preparación es la misma aquí y para llevar.
        cuando: de.tipo === 'preparacion' ? 'siempre' : uno.cuando,
      });
    }
    await sinRepetidosNiCirculos(ctx, de, escritos);

    const receta = { rinde, renglones: escritos };
    if (de.tipo === 'platillo') await repoRecetas.escribirReceta(tx, organizacionId, de.id, receta);
    else await repoRecetas.escribirPreparacion(tx, organizacionId, de.id, receta);
    ctx.auditar({ entidadId: de.id, payload: { tipo: de.tipo, renglones: escritos.length } });
    return recetaEnPantalla(ctx, de);
  },
});

async function apartar(
  { tx, ambito }: Contexto,
  de: z.infer<typeof deQuien>,
): Promise<{ readonly nombre: string; readonly version: number }> {
  if (de.tipo === 'platillo') {
    const platillo = await repoRecetas.leerPlatillo(tx, ambito.organizacionId, de.id, { apartar: true });
    if (platillo === undefined) throw recetaInvalida('Ese platillo ya no existe.');
    return platillo;
  }
  const todas = await repoRecetas.leerPreparaciones(tx, ambito.organizacionId);
  const una = todas.find((otra) => otra.id === de.id);
  if (una === undefined) throw recetaInvalida('Esa preparación ya no existe.');
  return una;
}

/** El insumo o la preparación de un renglón, y en qué se mide. */
async function queEs(
  ctx: Contexto,
  de: RenglonEntrada['de'],
): Promise<{ readonly cosaId: string; readonly unidad: string }> {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  if (de.tipo === 'preparacion') {
    const una = (await repoRecetas.leerPreparaciones(tx, organizacionId)).find((otra) => otra.id === de.id);
    if (una === undefined) throw recetaInvalida('Una de las preparaciones ya no existe.');
    return { cosaId: una.id, unidad: una.unidad };
  }
  if (de.tipo === 'insumo') {
    const [insumo] = await repoInsumos.apartarInsumos(tx, organizacionId, [de.id]);
    if (!insumo?.activo) throw recetaInvalida('Uno de los insumos ya no está en el inventario.');
    return { cosaId: insumo.id, unidad: insumo.unidad };
  }
  const hay = await insumoEscrito(ctx, { nombre: de.nombre, unidad: de.unidad });
  if (hay.unidad !== de.unidad) {
    throw recetaInvalida(`${de.nombre} ya existe y se mide en ${MEDIDAS[hay.unidad] ?? hay.unidad}.`);
  }
  return { cosaId: hay.id, unidad: hay.unidad };
}

/** Lo de una porción, con cuatro decimales: es lo que caben en la base. */
function deUnaPorcion(escrita: string, porciones: string): string {
  const una = redondear(aDiezmilesimas(escrita) * 10_000n, aDiezmilesimas(porciones));
  if (una <= 0n) throw recetaInvalida('Con tantas porciones, a una no le toca nada. Revisa cuánto rinde.');
  return deDiezmilesimas(una);
}

async function sinRepetidosNiCirculos(
  { tx, ambito }: Contexto,
  de: z.infer<typeof deQuien>,
  escritos: readonly repoRecetas.RenglonNuevo[],
): Promise<void> {
  const { libro, insumos } = await leerLibro(tx, ambito.organizacionId, sucursalDe(ambito), []);
  const seLlama = (cosaId: string) =>
    insumos.find((uno) => uno.id === cosaId)?.nombre ??
    libro.preparaciones.find((una) => una.id === cosaId)?.nombre ??
    'Algo';
  const vistos = new Set<string>();
  for (const { cosaId } of escritos) {
    if (vistos.has(cosaId)) throw recetaInvalida(`${seLlama(cosaId)} está dos veces. Júntalo en un renglón.`);
    vistos.add(cosaId);
  }
  if (de.tipo === 'platillo') return;
  const preparaciones = escritos.filter((uno) => uno.de === 'preparacion');
  const circulo = preparaciones.find((uno) => daLaVuelta(libro, de.id, uno.cosaId));
  if (circulo === undefined) {
    const honda = preparaciones.find((uno) => !cabeDentro(libro, de.id, uno.cosaId));
    if (honda === undefined) return;
    throw recetaInvalida(`${seLlama(honda.cosaId)} ya lleva demasiadas preparaciones una dentro de otra.`);
  }
  throw recetaInvalida(
    circulo.cosaId === de.id
      ? `${seLlama(de.id)} no puede llevarse a sí misma.`
      : `${seLlama(circulo.cosaId)} ya lleva ${seLlama(de.id)}: no puede ir también dentro.`,
  );
}

/** Pone o cambia el nombre y lo que rinde una preparación. Lo que lleva va con su receta. */
export const guardarPreparacion = definirComando({
  nombre: 'recetas.guardar_preparacion',
  entidad: 'preparacion',
  escribe: true,
  roles: DE_GERENCIA,
  modulo: 'recetas',
  entrada: z.object({
    id: idONulo,
    version: versionEntrada.nullable().default(null),
    nombre: nombreEntrada,
    unidad: unidadEntrada,
    rinde: cantidadEntrada,
  }),
  ejecutar: async (
    ctx: Contexto,
    { id: cual, version, ...datos },
  ): Promise<Omit<PreparacionCorta, 'costoDeLaTandaCentavos'>> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    await repoRecetas.apartarPreparaciones(tx, organizacionId);
    const todas = await repoRecetas.leerPreparaciones(tx, organizacionId);
    const antes = todas.find((una) => una.id === cual);
    if (cual !== null && antes === undefined) throw recetaInvalida('Esa preparación ya no existe.');
    if (antes !== undefined && version !== null && antes.version !== version) {
      throw yaCambio(antes.nombre, antes.version);
    }
    if (await repoRecetas.preparacionLlamada(tx, organizacionId, datos.nombre, cual)) {
      throw recetaInvalida(`Ya hay una preparación que se llama ${datos.nombre}.`);
    }
    if (antes !== undefined && antes.unidad !== datos.unidad) {
      const { libro } = await leerLibro(tx, organizacionId, sucursalDe(ambito));
      const laLlevan = [...Object.values(libro.recetas), ...libro.preparaciones.map((una) => una.renglones)];
      if (laLlevan.some((renglones) => renglones.some((uno) => uno.id === antes.id))) {
        throw recetaInvalida(`${antes.nombre} ya va en otras recetas con otra medida.`);
      }
    }
    const preparacionId =
      cual === null ? await repoRecetas.crearPreparacion(tx, organizacionId, datos) : cual;
    if (cual !== null) await repoRecetas.cambiarPreparacion(tx, organizacionId, cual, datos);
    ctx.auditar({ entidadId: preparacionId, payload: { nombre: datos.nombre, nueva: cual === null } });
    return { id: preparacionId, ...datos, version: antes === undefined ? 1 : antes.version + 1 };
  },
});
