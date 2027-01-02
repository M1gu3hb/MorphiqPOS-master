import { MARCAS_DE_PLATILLO, type FichaDePlatillo } from '@morphiqpos/contracts';
import { repoGrupos, repoPlatillos } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirImagen } from '../imagenes/usar.ts';
import { cantidadEntrada, nombreEntrada, versionEntrada } from '../inventario/entradas.ts';
import { yaCambio } from '../inventario/insumos.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { comoQueda, preciosQueCambian } from './como-queda.ts';
import { cartaInvalida, conNombre, idsEntrada, precioEntrada, todosDistintos, yaNoEsta } from './entradas.ts';
import { exigirPrecio, losQueQuedanSinPrecio } from './sin-precio.ts';
import { fichaEnPantalla } from './ver.ts';

/** Los platillos: agregarlos, cambiarlos, sacarlos y regresarlos. Se aparta su parte de la carta y después el platillo. */

type Guardado = repoPlatillos.PlatilloGuardado;

async function exigirSeccion({ tx, ambito }: Contexto, seccionId: string): Promise<void> {
  if (await repoPlatillos.apartarSeccion(tx, ambito.organizacionId, seccionId)) return;
  throw cartaInvalida('Esa parte de la carta ya no está.');
}

async function exigirNombre(
  { tx, ambito }: Contexto,
  uno: { readonly nombre: string; readonly seccionId: string; readonly menos: string | null },
): Promise<void> {
  if (!(await repoPlatillos.hayOtroLlamado(tx, ambito.organizacionId, uno))) return;
  throw cartaInvalida(`Ya hay otro ${uno.nombre} en esa parte de la carta.`);
}

async function leerUno({ tx, ambito, ahora }: Contexto, platilloId: string): Promise<Guardado> {
  const [uno] = await repoPlatillos.leerPlatillos(tx, ambito.organizacionId, ahora, [platilloId]);
  if (uno === undefined) throw yaNoEsta();
  return uno;
}

/** Aparta el platillo y la parte de la carta en la que está o a la que se va. */
async function apartar(ctx: Contexto, platilloId: string, seccionId?: string): Promise<Guardado> {
  await exigirSeccion(ctx, seccionId ?? (await leerUno(ctx, platilloId)).seccionId);
  await repoPlatillos.apartarPlatillos(ctx.tx, ctx.ambito.organizacionId, [platilloId]);
  return leerUno(ctx, platilloId);
}

/** Lo que tienen igual todos, o nada. */
function loMismo<T>(suyos: readonly Guardado[], cual: (uno: Guardado) => T): T | undefined {
  const [primero] = suyos;
  return primero && suyos.every((uno) => cual(uno) === cual(primero)) ? cual(primero) : undefined;
}

/** Pide nombre y precio. Lo demás es lo que comparten todos los de su parte de la carta. */
export const crearPlatillo = definirComando({
  nombre: 'carta.crear_platillo',
  entidad: 'producto',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({ nombre: nombreEntrada, precioCentavos: precioEntrada, seccionId: id }),
  ejecutar: async (ctx: Contexto, { nombre, precioCentavos, seccionId }): Promise<FichaDePlatillo> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    await exigirSeccion(ctx, seccionId);
    await exigirNombre(ctx, { nombre, seccionId, menos: null });
    const suyos = (await repoPlatillos.leerPlatillos(tx, organizacionId, ahora)).filter(
      (uno) => uno.activo && uno.seccionId === seccionId,
    );
    const precio = BigInt(precioCentavos);
    const grupoIds = (suyos[0]?.grupoIds ?? []).filter((uno) => suyos.every((otro) => otro.grupoIds.includes(uno)));
    const nuevo = { id: '', nombre, precioCentavos: precio, medidas: [], peso: null, grupoIds };
    const sinPrecio = (await losQueQuedanSinPrecio(ctx, [nuevo])).length > 0;
    const platilloId = await repoPlatillos.crearPlatillo(tx, organizacionId, {
      nombre,
      precio,
      seccionId,
      area: loMismo(suyos, (uno) => uno.area) ?? 'cocina',
      estacionId: loMismo(suyos, (uno) => uno.estacionId) ?? null,
      enPuntoDeVenta: loMismo(suyos, (uno) => uno.enPuntoDeVenta) ?? true,
      enPortal: loMismo(suyos, (uno) => uno.enPortal) ?? true,
      enParaLlevar: loMismo(suyos, (uno) => uno.enParaLlevar) ?? null,
    });
    await repoGrupos.ponerGrupos(tx, organizacionId, platilloId, sinPrecio ? [] : grupoIds);
    ctx.auditar({ entidadId: platilloId, payload: { nombre, precioCentavos, seccionId } });
    return fichaEnPantalla(ctx, platilloId);
  },
});

const vendeEntrada = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('pieza') }),
  z
    .object({
      tipo: z.literal('peso'),
      unidad: z.enum(['g', 'ml']),
      minimo: cantidadEntrada,
      sugeridas: z.array(cantidadEntrada).max(8),
    })
    .refine(({ minimo, sugeridas }) => sugeridas.every((una) => Number(una) >= Number(minimo))),
]);
const medidaEntrada = z.object({
  ...conNombre,
  precioCentavos: precioEntrada,
  recetaPb: z.number().int().min(1).max(1_000_000),
});
const cambioEntrada = z
  .strictObject({
    nombre: nombreEntrada,
    descripcion: z.string().trim().max(300).nullable(),
    /** La dirección que contestó `subir-imagen`. Nula la quita. */
    foto: z.string().min(1).max(500).nullable(),
    precioCentavos: precioEntrada,
    seccionId: id,
    /** Nulo: la de su parte de la carta. */
    estacionId: id.nullable(),
    vende: vendeEntrada,
    /** Vacía: un solo precio. Una sola medida sería eso mismo. */
    medidas: z.array(medidaEntrada).max(8).refine((lista) => lista.length !== 1 && todosDistintos(lista)),
    grupoIds: idsEntrada(12),
    marcas: z.array(z.enum(MARCAS_DE_PLATILLO)).max(4),
    /** Sin `paraLlevar`, ése se queda como está. */
    seVe: z.object({ puntoDeVenta: z.boolean(), portal: z.boolean(), paraLlevar: z.boolean().optional() }),
  })
  .partial()
  .refine((cambio) => Object.keys(cambio).length > 0);
export type CambioDeFicha = z.infer<typeof cambioEntrada>;

/** Cambia sólo lo que se manda. Lo ya pedido conserva el precio con que se pidió. */
export const guardarPlatillo = definirComando({
  nombre: 'carta.guardar_platillo',
  entidad: 'producto',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({ id, version: versionEntrada, cambio: cambioEntrada }),
  ejecutar: async (ctx: Contexto, { id: platilloId, version, cambio }): Promise<FichaDePlatillo> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const antes = await apartar(ctx, platilloId, cambio.seccionId);
    if (!antes.activo) throw yaNoEsta();
    if (antes.version !== version) throw yaCambio(antes.nombre, antes.version);
    const queda = comoQueda(antes, cambio);
    if (cambio.nombre !== undefined || cambio.seccionId !== undefined) {
      await exigirNombre(ctx, { ...queda, menos: platilloId });
    }
    if (cambio.foto) await exigirImagen(ctx, 'platillo', cambio.foto, antes.foto);
    if (cambio.precioCentavos ?? cambio.medidas ?? cambio.grupoIds ?? cambio.vende) await exigirPrecio(ctx, [queda]);

    await repoPlatillos.cambiarPlatillo(tx, organizacionId, platilloId, {
      nombre: cambio.nombre,
      descripcion: cambio.descripcion === '' ? null : cambio.descripcion,
      foto: cambio.foto,
      seccionId: cambio.seccionId,
      marcas: cambio.marcas && [...new Set(cambio.marcas)],
      enPuntoDeVenta: cambio.seVe?.puntoDeVenta,
      enPortal: cambio.seVe?.portal,
      enParaLlevar: cambio.seVe?.paraLlevar,
      peso: cambio.vende && queda.peso,
      ...(await dondeSePrepara(ctx, antes, cambio)),
    });
    if (cambio.medidas) await ponerMedidas(ctx, platilloId, cambio.medidas);
    if (cambio.grupoIds) await ponerGrupos(ctx, platilloId, cambio.grupoIds);
    if (cambio.vende || queda.precioCentavos !== antes.precioCentavos) {
      await repoPlatillos.ponerPrecios(tx, organizacionId, [{ id: platilloId, precio: queda.precioCentavos }]);
    }
    await repoPlatillos.anotarPrecios(tx, organizacionId, null, preciosQueCambian(antes, queda), ahora);
    ctx.auditar({
      entidadId: platilloId,
      payload: { cambio, precioAntes: String(antes.precioCentavos), precioAhora: String(queda.precioCentavos) },
    });
    return fichaEnPantalla(ctx, platilloId);
  },
});

/** Su estación, sólo si es otra que la de su parte de la carta: si ésa cambia después, el platillo se va con ella. */
async function dondeSePrepara(
  { tx, ambito }: Contexto,
  antes: Guardado,
  { estacionId, seccionId = antes.seccionId }: CambioDeFicha,
): Promise<Pick<repoPlatillos.CambioDePlatillo, 'estacionId' | 'area'>> {
  const { organizacionId } = ambito;
  if (estacionId) {
    const hay = await repoPlatillos.leerEstaciones(tx, organizacionId);
    if (!hay.some((una) => una.id === estacionId)) throw cartaInvalida('Esa estación ya no está en Cocina.');
  }
  const seccion = (await repoPlatillos.leerSecciones(tx, organizacionId)).find((una) => una.id === seccionId);
  const suya = estacionId === undefined ? antes.estacionId : estacionId;
  return {
    estacionId: suya === seccion?.estacionId ? null : suya,
    // Lo que no pasaba por cocina, ahora sí: se eligió quién lo prepara.
    area: estacionId && antes.area === 'ninguno' ? 'cocina' : undefined,
  };
}

async function ponerMedidas(
  { tx, ambito }: Contexto,
  platilloId: string,
  medidas: NonNullable<CambioDeFicha['medidas']>,
): Promise<void> {
  if (await repoPlatillos.medidasDeOtro(tx, platilloId, medidas.map((una) => una.id))) {
    throw cartaInvalida('Una de esas medidas es de otro platillo.');
  }
  await repoPlatillos.ponerMedidas(tx, ambito.organizacionId, platilloId, medidas);
}

async function ponerGrupos({ tx, ambito, ahora }: Contexto, platilloId: string, ids: readonly string[]): Promise<void> {
  const { organizacionId } = ambito;
  if ((await repoGrupos.leerGrupos(tx, organizacionId, ahora, ids)).length !== ids.length) {
    throw cartaInvalida('Uno de esos grupos de opciones ya no existe.');
  }
  await repoGrupos.ponerGrupos(tx, organizacionId, platilloId, ids);
}

/** Sale de la carta sin borrarse: lo vendido y las cuentas abiertas no cambian. */
export const archivarPlatillo = definirComando({
  nombre: 'carta.archivar_platillo',
  entidad: 'producto',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: platilloId }) => {
    const { nombre, activo } = await apartar(ctx, platilloId);
    if (!activo) throw yaNoEsta();
    await repoPlatillos.cambiarPlatillo(ctx.tx, ctx.ambito.organizacionId, platilloId, { activo: false });
    ctx.auditar({ entidadId: platilloId, payload: { nombre } });
    return { id: platilloId };
  },
});

export const volverPlatillo = definirComando({
  nombre: 'carta.volver_platillo',
  entidad: 'producto',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: platilloId }): Promise<FichaDePlatillo> => {
    const uno = await apartar(ctx, platilloId);
    if (uno.activo) throw cartaInvalida(`${uno.nombre} ya está en la carta.`);
    await exigirNombre(ctx, { ...uno, menos: platilloId });
    // Mientras no estuvo, le pudieron bajar una opción sin que nadie revisara la suya.
    await exigirPrecio(ctx, [uno]);
    await repoPlatillos.cambiarPlatillo(ctx.tx, ctx.ambito.organizacionId, platilloId, { activo: true });
    ctx.auditar({ entidadId: platilloId, payload: { nombre: uno.nombre } });
    return fichaEnPantalla(ctx, platilloId);
  },
});
