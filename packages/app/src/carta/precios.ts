import type { PreciosCambiados, SeQuedo } from '@morphiqpos/contracts';
import { repoDatos, repoPlatillos, type repoOperaciones } from '@morphiqpos/data';
import { precioNuevo, REDONDEOS, type CuantoCambia } from '@morphiqpos/domain/carta';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, id, TOPE_CENTAVOS } from '../entradas.ts';
import { Rechazo } from '../fallos.ts';
import { versionEntrada } from '../inventario/entradas.ts';
import { anotar } from '../inventario/operacion.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import { enLista } from '../inventario/unir.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { preciosQueCambian } from './como-queda.ts';
import { cartaInvalida, idsEntrada, sinRepetir, yaNoEsta } from './entradas.ts';
import { exigirPrecio, losQueQuedanSinPrecio } from './sin-precio.ts';

type Guardado = repoPlatillos.PlatilloGuardado;
interface Cambio {
  readonly antes: Guardado;
  readonly queda: Guardado;
}

const cambia = (menos: number, mas: number) =>
  z
    .number()
    .int()
    .min(menos)
    .max(mas)
    .refine((cuanto) => cuanto !== 0);

const elCambio = {
  por: z.union([
    z.strictObject({ puntosBase: cambia(-9_900, 100_000) }),
    z.strictObject({ centavos: cambia(-TOPE_CENTAVOS, TOPE_CENTAVOS) }),
  ]),
  redondeo: z.literal(REDONDEOS),
};
/** Un platillo como lo contestó la vista previa. */
const vistoEntrada = z.object({ id, version: versionEntrada, antesCentavos: centavosEntrada });
type Visto = z.infer<typeof vistoEntrada>;
const VISTOS = 500;

/** Si alguno ya no cuesta lo que se vio, no se cambia ninguno: subiría dos veces, o a un precio que nadie aprobó. */
function exigirLoVisto(vistos: readonly Visto[], cambios: readonly Cambio[]): void {
  const cambiaron = cambios.flatMap(({ antes }) => {
    const visto = vistos.find((uno) => uno.id === antes.id);
    const sigueIgual =
      visto?.version === antes.version && visto.antesCentavos === aNumero(antes.precioCentavos);
    return sigueIgual ? [] : [{ id: antes.id, nombre: antes.nombre }];
  });
  if (cambiaron.length === 0) return;
  throw new Rechazo('CONFLICTO_ESTADO', 'conflicto', {
    codigo: 'CONFLICTO_ESTADO',
    mensaje: `Alguien más cambió ${enLista(cambiaron.map((uno) => uno.nombre))}. No se movió ningún precio: revísalos otra vez.`,
    // Los datos de un rechazo son sueltos, no listas.
    datos: { cambiaron: cambiaron.map((uno) => uno.id).join(',') },
  });
}

/** Escribe los precios que cambiaron, del platillo y de sus medidas. Devuelve los platillos que tocó. */
export async function escribirPrecios({ tx, ambito }: Contexto, cambios: readonly Cambio[]): Promise<ReadonlySet<string>> {
  const { organizacionId } = ambito;
  const distintos = cambios.flatMap(({ antes, queda }) => preciosQueCambian(antes, queda));
  const deMedida = distintos.flatMap(({ medidaId, ahora }) => (medidaId === null ? [] : [{ id: medidaId, precio: ahora }]));
  // También los que sólo cambiaron en una medida: su versión sube.
  const suyos = new Set(distintos.map((uno) => uno.productoId));
  await repoPlatillos.ponerPreciosDeMedida(tx, organizacionId, deMedida);
  await repoPlatillos.ponerPrecios(
    tx,
    organizacionId,
    cambios.filter(({ queda }) => suyos.has(queda.id)).map(({ queda }) => ({ id: queda.id, precio: queda.precioCentavos })),
  );
  return suyos;
}

/**
 * Sube o baja varios a la vez, con sus medidas. Con `soloVer`, contesta cómo quedarían y no cambia nada; al aceptar,
 * trae lo que se vio.
 */
export const cambiarPrecios = definirComando({
  nombre: 'carta.cambiar_precios',
  entidad: 'producto',
  escribe: true,
  roles: DE_GERENCIA,
  entrada: z.discriminatedUnion('soloVer', [
    z.object({ ...elCambio, soloVer: z.literal(true), platilloIds: idsEntrada(VISTOS).min(1) }),
    z.object({
      ...elCambio,
      soloVer: z.literal(false),
      platillos: z
        .array(vistoEntrada)
        .min(1)
        .max(VISTOS)
        .refine((lista) => sinRepetir(lista.map((uno) => uno.id))),
    }),
  ]),
  ejecutar: async (ctx: Contexto, entrada): Promise<PreciosCambiados> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { por, redondeo, soloVer } = entrada;
    const platilloIds = entrada.soloVer ? entrada.platilloIds : entrada.platillos.map((uno) => uno.id);
    if (!soloVer) await repoPlatillos.apartarPlatillos(tx, organizacionId, platilloIds);
    const leidos = new Map(
      (await repoPlatillos.leerPlatillos(tx, organizacionId, ahora, platilloIds)).map((uno) => [uno.id, uno]),
    );
    const cambios = platilloIds.map((cual): Cambio => {
      const antes = leidos.get(cual);
      if (!antes?.activo) throw yaNoEsta();
      return { antes, queda: conOtroPrecio(antes, por, BigInt(redondeo)) };
    });
    if (!entrada.soloVer) exigirLoVisto(entrada.platillos, cambios);
    await exigirPrecio(ctx, cambios.map(({ queda }) => queda));

    const precios = cambios.map(({ antes, queda }) => ({
      id: antes.id,
      version: antes.version,
      antesCentavos: aNumero(antes.precioCentavos),
      ahoraCentavos: aNumero(queda.precioCentavos),
    }));
    if (soloVer) {
      ctx.auditar({ entidadId: null, payload: { por, redondeo, soloVer } });
      return { precios, hecho: null };
    }
    const distintos = cambios.flatMap(({ antes, queda }) => preciosQueCambian(antes, queda));
    if (distintos.length === 0) throw cartaInvalida('Con eso no cambia ningún precio.');
    const hecho = await anotar(ctx, 'precios', { detalle: { por, redondeo } });
    const tocados = await escribirPrecios(ctx, cambios);
    await repoPlatillos.anotarPrecios(tx, organizacionId, hecho.operacionId, distintos, ahora);
    ctx.auditar({ entidadId: hecho.operacionId, payload: { por, redondeo, precios } });
    const quedan = precios.map((uno) => (tocados.has(uno.id) ? { ...uno, version: uno.version + 1 } : uno));
    return { precios: quedan, hecho };
  },
});

function conOtroPrecio(antes: Guardado, por: CuantoCambia, redondeo: bigint): Guardado {
  const otro = (precio: bigint): bigint => {
    const nuevo = precioNuevo(precio, por, redondeo);
    if (nuevo > BigInt(TOPE_CENTAVOS)) throw cartaInvalida(`${antes.nombre} quedaría con un precio demasiado alto.`);
    return nuevo;
  };
  return {
    ...antes,
    precioCentavos: otro(antes.precioCentavos),
    medidas: antes.medidas.map((una) => ({ ...una, precioCentavos: aNumero(otro(BigInt(una.precioCentavos))) })),
  };
}

/**
 * Deshace un cambio de precios. El que alguien cambió después se queda como lo dejó, y también el que con sus opciones
 * de ahora se quedaría sin precio. Devuelve los que se quedaron; si son todos, no se deshace nada. Si fue una carta que
 * se trajo, los que se agregaron salen de la carta.
 */
export async function regresarPrecios(
  ctx: Contexto,
  operacion: repoOperaciones.Operacion,
): Promise<readonly SeQuedo[]> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const cambiados = await repoPlatillos.preciosDeLaOperacion(tx, organizacionId, operacion.id);
  const ids = [...new Set(cambiados.map((uno) => uno.productoId))];
  const { nuevos } = conNuevos.parse(operacion.detalle);
  await repoPlatillos.apartarPlatillos(tx, organizacionId, [...ids, ...nuevos]);
  const salieron = await repoDatos.quitarPlatillos(tx, organizacionId, nuevos);
  const todos = (await repoPlatillos.leerPlatillos(tx, organizacionId, ahora, ids)).map(
    (antes): Cambio => ({ antes, queda: comoEstaba(antes, cambiados) }),
  );
  const vuelven = todos.filter(({ antes, queda }) => preciosQueCambian(antes, queda).length > 0);
  const sinPrecio = new Set(await losQueQuedanSinPrecio(ctx, vuelven.map(({ queda }) => queda)));
  const seQuedaron = todos.flatMap(({ queda }): readonly SeQuedo[] => {
    const { id: suyo, nombre } = queda;
    if (sinPrecio.has(queda)) return [{ id: suyo, nombre, porque: 'sin-precio' }];
    return regreso(queda, cambiados) ? [] : [{ id: suyo, nombre, porque: 'cambio' }];
  });
  const cambios = vuelven.filter(({ queda }) => !sinPrecio.has(queda));
  if (cambios.length + salieron === 0) throw ningunoRegresa(seQuedaron);
  await escribirPrecios(ctx, cambios);
  return seQuedaron;
}

function ningunoRegresa(seQuedaron: readonly SeQuedo[]) {
  const sinPrecio = seQuedaron.filter((uno) => uno.porque === 'sin-precio').map((uno) => uno.nombre);
  if (sinPrecio.length > 0) {
    return cartaInvalida(`Con sus opciones de ahora, ${enLista(sinPrecio)} se quedaría sin precio. Cambia primero esa opción.`);
  }
  return cartaInvalida(
    seQuedaron.length > 0 ? 'Esos precios ya cambiaron después. Ponlos a mano.' : 'Esos precios ya están como antes.',
  );
}

/** ¿Quedó como antes de la operación? Sólo cuentan los precios que todavía tiene: el suyo, o los de sus medidas. */
function regreso(queda: Guardado, cambiados: readonly repoPlatillos.PrecioCambiado[]): boolean {
  const precios = new Map<string | null, bigint>(
    queda.medidas.length === 0
      ? [[null, queda.precioCentavos]]
      : queda.medidas.map((una) => [una.id, BigInt(una.precioCentavos)]),
  );
  const suyos = cambiados.filter((uno) => uno.productoId === queda.id && precios.has(uno.medidaId));
  return suyos.length > 0 && suyos.every((uno) => precios.get(uno.medidaId) === uno.antes);
}

/** Los que se agregaron en la misma operación: sólo los hay si se trajo una carta. */
const conNuevos = z.object({ nuevos: z.array(id).default([]) });

/** El platillo con los precios que tenía, donde siguen los que se le pusieron. */
function comoEstaba(uno: Guardado, cambiados: readonly repoPlatillos.PrecioCambiado[]): Guardado {
  const era = (medidaId: string | null, precio: bigint): bigint => {
    const cambio = cambiados.find((otro) => otro.productoId === uno.id && otro.medidaId === medidaId);
    return cambio?.ahora === precio ? cambio.antes : precio;
  };
  const medidas = uno.medidas.map((una) => ({
    ...una,
    precioCentavos: aNumero(era(una.id, BigInt(una.precioCentavos))),
  }));
  const [primera] = medidas;
  return {
    ...uno,
    medidas,
    precioCentavos: primera ? BigInt(primera.precioCentavos) : era(null, uno.precioCentavos),
  };
}
