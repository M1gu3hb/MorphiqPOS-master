import { randomUUID } from 'node:crypto';

import type { CartaTraida } from '@morphiqpos/contracts';
import { repoDatos, repoPlatillos } from '@morphiqpos/data';
import { z } from 'zod';

import { comoQueda, preciosQueCambian } from '../carta/como-queda.ts';
import { cartaInvalida, llano, precioEntrada } from '../carta/entradas.ts';
import { escribirPrecios } from '../carta/precios.ts';
import { exigirPrecio, losQueQuedanSinPrecio } from '../carta/sin-precio.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { nombreEntrada } from '../inventario/entradas.ts';
import { yaCambio } from '../inventario/insumos.ts';
import { anotar } from '../inventario/operacion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_ADMINISTRACION } from './ver.ts';

/** Traer una carta de Excel: los que no estaban y los que cambian de precio, todos o ninguno. */

/** Lo mismo que lee la pantalla de una vez. */
const TOPE = 2000;
type Guardado = repoPlatillos.PlatilloGuardado;

const sinRepetir = (textos: readonly string[]) => new Set(textos).size === textos.length;
const nuevoEntrada = z.strictObject({ nombre: nombreEntrada, precioCentavos: precioEntrada, seccionId: id });
const cambiaEntrada = z.strictObject({ id, antesCentavos: precioEntrada, precioCentavos: precioEntrada });
type Nuevo = z.infer<typeof nuevoEntrada>;
type Cambia = z.infer<typeof cambiaEntrada>;

/** Lo que comparten los de su parte de la carta, o lo de fábrica. */
function loMismo<T>(suyos: readonly Guardado[], cual: (uno: Guardado) => T, si: T): T {
  const [primero] = suyos;
  return primero && suyos.every((uno) => cual(uno) === cual(primero)) ? cual(primero) : si;
}

/** Como si cada uno se agregara a mano: con el lugar, la estación y las opciones que comparten los de su parte de la carta. */
async function comoSusVecinos(ctx: Contexto, hay: readonly Guardado[], nuevos: readonly Nuevo[]) {
  const deLaSeccion = new Map(
    [...new Set(nuevos.map((uno) => uno.seccionId))].map((seccionId) => {
      const suyos = hay.filter((uno) => uno.seccionId === seccionId);
      const vecinos = {
        area: loMismo(suyos, (uno) => uno.area, 'cocina'),
        estacionId: loMismo(suyos, (uno) => uno.estacionId, null),
        enPuntoDeVenta: loMismo(suyos, (uno) => uno.enPuntoDeVenta, true),
        enPortal: loMismo(suyos, (uno) => uno.enPortal, true),
        enParaLlevar: loMismo(suyos, (uno) => uno.enParaLlevar, null),
        grupoIds: (suyos[0]?.grupoIds ?? []).filter((uno) => suyos.every((otro) => otro.grupoIds.includes(uno))),
      };
      return [seccionId, vecinos];
    }),
  );
  const listos = nuevos.map(({ nombre, precioCentavos, seccionId }) => {
    const vecinos = deLaSeccion.get(seccionId);
    if (vecinos === undefined) throw new Error('Un platillo se quedó sin su parte de la carta.');
    return { id: randomUUID(), nombre, seccionId, precioCentavos: BigInt(precioCentavos), medidas: [], peso: null, ...vecinos };
  });
  // Al que con esas opciones se quedaría sin precio no se le ponen.
  const sinPrecio = new Set(await losQueQuedanSinPrecio(ctx, listos));
  return listos.map((uno) => (sinPrecio.has(uno) ? { ...uno, grupoIds: [] } : uno));
}

/** Entre que se revisó y se aceptó, alguien pudo cambiar la carta: se revisa otra vez. */
function losQueCambian(hay: readonly Guardado[], cambian: readonly Cambia[]) {
  const porId = new Map(hay.map((uno) => [uno.id, uno]));
  return cambian.map(({ id: platilloId, antesCentavos, precioCentavos }) => {
    const antes = porId.get(platilloId);
    if (antes === undefined) throw yaCambio('la carta', 0);
    if (antes.precioCentavos !== BigInt(antesCentavos)) throw yaCambio(antes.nombre, antes.version);
    return { antes, queda: comoQueda(antes, { precioCentavos }) };
  });
}

export const traerCarta = definirComando({
  nombre: 'carta.traer',
  entidad: 'operacion',
  escribe: true,
  roles: DE_ADMINISTRACION,
  entrada: z
    .object({
      nuevos: z.array(nuevoEntrada).max(TOPE).refine((lista) => sinRepetir(lista.map((uno) => llano(uno.nombre)))),
      cambian: z.array(cambiaEntrada).max(TOPE).refine((lista) => sinRepetir(lista.map((uno) => uno.id))),
    })
    .refine(({ nuevos, cambian }) => nuevos.length + cambian.length > 0),
  ejecutar: async (ctx: Contexto, { nuevos, cambian }): Promise<CartaTraida> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    for (const seccionId of [...new Set(nuevos.map((uno) => uno.seccionId))].toSorted()) {
      if (!(await repoPlatillos.apartarSeccion(tx, organizacionId, seccionId))) {
        throw cartaInvalida('Una parte de la carta ya no está.');
      }
    }
    await repoPlatillos.apartarPlatillos(tx, organizacionId, cambian.map((uno) => uno.id));
    const hay = (await repoPlatillos.leerPlatillos(tx, organizacionId, ahora)).filter((uno) => uno.activo);
    const conEseNombre = new Map(hay.map((uno) => [llano(uno.nombre), uno]));
    for (const { nombre } of nuevos) {
      const ya = conEseNombre.get(llano(nombre));
      if (ya !== undefined) throw yaCambio(ya.nombre, ya.version);
    }

    const cambios = losQueCambian(hay, cambian);
    await exigirPrecio(ctx, cambios.map(({ queda }) => queda));
    const distintos = cambios.flatMap(({ antes, queda }) => preciosQueCambian(antes, queda));
    const listos = await comoSusVecinos(ctx, hay, nuevos);
    if (distintos.length + listos.length === 0) throw cartaInvalida('Con eso no cambia nada.');

    const hecho = await anotar(ctx, 'precios', { detalle: { nuevos: listos.map((uno) => uno.id) } });
    await repoDatos.agregarPlatillos(
      tx,
      organizacionId,
      listos.map(({ precioCentavos, ...uno }) => ({ ...uno, precio: String(precioCentavos) })),
    );
    await escribirPrecios(ctx, cambios);
    await repoPlatillos.anotarPrecios(tx, organizacionId, hecho.operacionId, distintos, ahora);
    const cuantos = { nuevos: listos.length, cambiaron: new Set(distintos.map((uno) => uno.productoId)).size };
    ctx.auditar({ entidadId: hecho.operacionId, payload: cuantos });
    return { ...cuantos, hecho };
  },
});
