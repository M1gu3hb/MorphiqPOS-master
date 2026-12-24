import type {
  PreparacionCorta,
  PreparacionesEnPantalla,
  RecetaEnPantalla,
  RecetasPorEscribir,
  RenglonDeReceta,
} from '@morphiqpos/contracts';
import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoRecetas } from '@morphiqpos/data';
import {
  alcanzaPara,
  costoDe,
  costoDePreparacion,
  costoDeRenglon,
  margenPb,
  sinCosto,
  type Renglon,
} from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { leerAlmacen, unidadDe, type Almacen } from '../inventario/libro.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';

export const deQuien = z.object({ tipo: z.enum(['platillo', 'preparacion']), id });
export type DeQuien = z.infer<typeof deQuien>;

export const recetaInvalida = (mensaje: string) =>
  new ErrorDominio(CODIGOS_ERROR.CATALOGO_INVALIDO, mensaje);

const enCentavos = (valor: bigint | null) => (valor === null ? null : aNumero(valor));

const cortaDe = (almacen: Almacen, una: repoRecetas.PreparacionGuardada): PreparacionCorta => ({
  id: una.id,
  nombre: una.nombre,
  unidad: unidadDe(una.unidad),
  rinde: una.rinde,
  costoDeLaTandaCentavos:
    una.renglones.length === 0 ? null : enCentavos(costoDePreparacion(almacen.libro, una.id)),
  version: una.version,
});

/** Un renglón como se escribió. Si le falta lo que nombra —se borró a mano en la base—, no se enseña. */
function renglonEnPantalla(
  almacen: Almacen,
  uno: repoRecetas.RenglonGuardado,
): readonly RenglonDeReceta[] {
  const insumo = uno.de === 'insumo' ? almacen.porId.get(uno.cosaId) : undefined;
  const preparacion =
    uno.de === 'preparacion' ? almacen.preparaciones.find((una) => una.id === uno.cosaId) : undefined;
  const de: RenglonDeReceta['de'] | undefined = insumo
    ? { tipo: 'insumo', insumo: almacen.corto(insumo) }
    : preparacion && { tipo: 'preparacion', preparacion: cortaDe(almacen, preparacion) };
  if (de === undefined) return [];
  const { mermaPb, cuando } = uno;
  const escrito: Renglon = { de: uno.de, id: uno.cosaId, cantidad: uno.escrita, mermaPb, cuando };
  return [
    {
      id: uno.id,
      de,
      cantidad: uno.escrita,
      mermaPb,
      costoCentavos: enCentavos(costoDeRenglon(almacen.libro, escrito)),
      cuando,
    },
  ];
}

const nombresDe = (almacen: Almacen, ids: Iterable<string>): readonly string[] =>
  [...ids].flatMap((cual) => almacen.porId.get(cual)?.nombre ?? []);

/** La receta de un platillo o de una preparación, con su costo y para cuántos alcanza. */
export async function recetaEnPantalla(ctx: Contexto, de: DeQuien): Promise<RecetaEnPantalla> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const ajustes = await leerAjustes(tx, organizacionId, ahora);
  const almacen = await leerAlmacen(tx, organizacionId, sucursalDe(ambito), ajustes);
  return de.tipo === 'platillo' ? deUnPlatillo(ctx, almacen, de.id) : deUnaPreparacion(almacen, de.id);
}

function deUnaPreparacion(almacen: Almacen, preparacionId: string): RecetaEnPantalla {
  const una = almacen.preparaciones.find((otra) => otra.id === preparacionId);
  if (una === undefined) throw recetaInvalida('Esa preparación ya no existe.');
  // Como si fuera un platillo que la lleva entera: así sale qué insumo no tiene costo.
  const entera: Renglon = {
    de: 'preparacion',
    id: una.id,
    cantidad: una.rinde,
    mermaPb: 0,
    cuando: 'siempre',
  };
  const libro = { ...almacen.libro, recetas: { [una.id]: [entera] } };
  return {
    de: { tipo: 'preparacion', id: una.id, nombre: una.nombre },
    rinde: una.rinde,
    renglones: una.renglones.flatMap((uno) => renglonEnPantalla(almacen, uno)),
    costoCentavos: cortaDe(almacen, una).costoDeLaTandaCentavos,
    sinCosto: nombresDe(almacen, sinCosto(libro, una.id)),
    precioCentavos: null,
    margenPb: null,
    margenDeSuSeccionPb: null,
    alcanzaPara: null,
    seAcabaPrimero: null,
    version: una.version,
  };
}

async function deUnPlatillo(
  { tx, ambito }: Contexto,
  almacen: Almacen,
  productoId: string,
): Promise<RecetaEnPantalla> {
  const { organizacionId } = ambito;
  const platillo = await repoRecetas.leerPlatillo(tx, organizacionId, productoId, { apartar: false });
  if (platillo === undefined) throw recetaInvalida('Ese platillo ya no existe.');
  const renglones = (await repoRecetas.leerRecetas(tx, organizacionId, [productoId])).get(productoId) ?? [];
  const costo = costoDe(almacen.libro, productoId);
  const alcance = alcanzaPara(almacen.libro, productoId);
  const primero = almacen.porId.get(alcance?.primero ?? '');
  const deLosDemas = (await repoRecetas.platillosDe(tx, organizacionId))
    .filter((otro) => otro.id !== productoId && otro.categoriaId === platillo.categoriaId)
    .flatMap((otro) => margenPb(otro.precioCentavos, costoDe(almacen.libro, otro.id)) ?? []);
  return {
    de: { tipo: 'platillo', id: platillo.id, nombre: platillo.nombre },
    rinde: platillo.rinde,
    renglones: renglones.flatMap((uno) => renglonEnPantalla(almacen, uno)),
    costoCentavos: enCentavos(costo),
    sinCosto: nombresDe(almacen, sinCosto(almacen.libro, productoId)),
    precioCentavos: aNumero(platillo.precioCentavos),
    margenPb: margenPb(platillo.precioCentavos, costo),
    margenDeSuSeccionPb:
      deLosDemas.length === 0
        ? null
        : Math.round(deLosDemas.reduce((suma, uno) => suma + uno, 0) / deLosDemas.length),
    alcanzaPara: alcance?.platillos ?? null,
    seAcabaPrimero: primero === undefined ? null : { id: primero.id, nombre: primero.nombre },
    version: platillo.version,
  };
}

export const verReceta = definirComando({
  nombre: 'recetas.ver',
  entidad: 'receta',
  escribe: false,
  roles: DE_GERENCIA,
  modulo: 'recetas',
  entrada: deQuien,
  ejecutar: recetaEnPantalla,
});

export const verPreparaciones = definirComando({
  nombre: 'recetas.preparaciones',
  entidad: 'preparacion',
  escribe: false,
  roles: DE_GERENCIA,
  modulo: 'recetas',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<PreparacionesEnPantalla> => {
    const ajustes = await leerAjustes(tx, ambito.organizacionId, ahora);
    const almacen = await leerAlmacen(tx, ambito.organizacionId, sucursalDe(ambito), ajustes);
    return { preparaciones: almacen.preparaciones.map((una) => cortaDe(almacen, una)) };
  },
});

const TREINTA_DIAS = 30 * 86_400_000;

/** Lo que se vende y nadie ha dicho qué lleva. */
export const recetasPorEscribir = definirComando({
  nombre: 'recetas.por_escribir',
  entidad: 'receta',
  escribe: false,
  roles: DE_GERENCIA,
  modulo: 'recetas',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<RecetasPorEscribir> => {
    const desde = new Date(ahora.getTime() - TREINTA_DIAS);
    const filas = await repoRecetas.porEscribir(tx, ambito.organizacionId, sucursalDe(ambito), desde);
    return {
      platillos: filas.map(({ vendidos, ...uno }) => ({ ...uno, vendidosEnTreintaDias: vendidos })),
    };
  },
});
