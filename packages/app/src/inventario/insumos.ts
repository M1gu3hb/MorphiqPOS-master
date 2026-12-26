import { CODIGOS_ERROR, ErrorDominio, type InsumoEnInventario } from '@morphiqpos/contracts';
import { repoInsumos } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { Rechazo } from '../fallos.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { cantidadEntrada, idONulo, nombreEntrada, unidadEntrada, versionEntrada } from './entradas.ts';
import { leerAlmacen } from './libro.ts';
import { DEL_ALMACEN } from './roles.ts';
import { enLista } from './unir.ts';
import { insumosEnPantalla } from './ver.ts';

const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);

/** Alguien lo cambió antes. La pantalla lo vuelve a pedir y enseña los dos. */
export const yaCambio = (nombre: string, version: number) =>
  new Rechazo('CONFLICTO_ESTADO', 'conflicto', {
    codigo: 'CONFLICTO_ESTADO',
    mensaje: `Alguien más cambió ${nombre} mientras lo editabas.`,
    datos: { version },
  });

/** Lo mismo, de lo que no lleva versión: se manda lo que se veía. */
export const yaEsOtro = (que: string) =>
  new Rechazo('CONFLICTO_ESTADO', 'conflicto', {
    codigo: 'CONFLICTO_ESTADO',
    mensaje: `Alguien más cambió ${que} mientras lo editabas.`,
  });

/** Un insumo como se enseña en el inventario. */
export async function insumoEnPantalla(ctx: Contexto, insumoId: string): Promise<InsumoEnInventario> {
  const { tx, ambito, ahora } = ctx;
  const ajustes = await leerAjustes(tx, ambito.organizacionId, ahora);
  const almacen = await leerAlmacen(tx, ambito.organizacionId, sucursalDe(ambito), ajustes);
  const [uno] = await insumosEnPantalla(ctx, almacen, ajustes, insumoId);
  if (uno === undefined) throw noSePuede('Ese insumo ya no está en el inventario.');
  return uno;
}

const presentaciones = z
  .array(z.object({ nombre: z.string().trim().min(1).max(40), trae: cantidadEntrada }))
  .max(12)
  .refine((todas) => new Set(todas.map((una) => una.nombre.toLowerCase())).size === todas.length, {
    message: 'Hay dos presentaciones con el mismo nombre.',
  });

/** Guarda sus datos. Lo que hay no se escribe aquí: se cuenta o se compra. */
export const guardarInsumo = definirComando({
  nombre: 'inventario.guardar_insumo',
  entidad: 'insumo',
  escribe: true,
  roles: DEL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({
    id: idONulo,
    version: versionEntrada.nullable(),
    nombre: nombreEntrada,
    unidad: unidadEntrada,
    categoria: z.string().trim().min(1).max(60).nullable(),
    lugarId: idONulo,
    proveedorId: idONulo,
    presentaciones,
    /** Nulo: sale de lo que se gasta. */
    minimo: cantidadEntrada.nullable(),
    llevaCuenta: z.boolean(),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<InsumoEnInventario> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    const suyos = await repoInsumos.esDelNegocio(tx, organizacionId, sucursalDe(ambito), entrada);
    if (!suyos.lugar) throw noSePuede('Ese lugar del almacén ya no existe.');
    if (!suyos.proveedor) throw noSePuede('Ese proveedor ya no existe.');

    const llamado = await repoInsumos.insumoLlamado(tx, organizacionId, entrada.nombre);
    if (llamado?.porUnion) {
      throw noSePuede(
        `${entrada.nombre} se unió a ${llamado.nombre}. Sepáralos primero, o ponle otro nombre.`,
      );
    }
    // Si estaba archivado con ese nombre, vuelve: su historia es la misma.
    const insumoId = entrada.id ?? (llamado?.activo === false ? llamado.id : null);
    if (llamado !== undefined && llamado.id !== insumoId) {
      throw noSePuede(
        llamado.activo
          ? `Ya hay un insumo que se llama ${entrada.nombre}.`
          : `${entrada.nombre} está archivado. Agrégalo otra vez con ese nombre y vuelve.`,
      );
    }
    const datos: repoInsumos.DatosDelInsumo = {
      nombre: entrada.nombre,
      unidad: entrada.unidad,
      categoriaId:
        entrada.categoria === null
          ? null
          : await repoInsumos.categoriaDeInsumos(tx, organizacionId, entrada.categoria),
      lugarId: entrada.lugarId,
      proveedorId: entrada.proveedorId,
      minimo: entrada.minimo,
      llevaCuenta: entrada.llevaCuenta,
    };
    const guardadoId =
      insumoId === null
        ? await repoInsumos.crearInsumo(tx, organizacionId, datos)
        : await cambiar(ctx, insumoId, entrada.id === null ? null : entrada.version, datos);
    if (guardadoId === null) throw noSePuede(`Ya hay un insumo que se llama ${entrada.nombre}.`);
    await repoInsumos.guardarPresentaciones(tx, organizacionId, guardadoId, entrada.presentaciones);
    ctx.auditar({ entidadId: guardadoId, payload: { nombre: entrada.nombre, nuevo: insumoId === null } });
    return insumoEnPantalla(ctx, guardadoId);
  },
});

async function cambiar(
  { tx, ambito }: Contexto,
  insumoId: string,
  version: number | null,
  datos: repoInsumos.DatosDelInsumo,
): Promise<string> {
  const { organizacionId } = ambito;
  const [antes] = await repoInsumos.apartarInsumos(tx, organizacionId, [insumoId]);
  if (antes === undefined) throw noSePuede('Ese insumo no existe.');
  if (antes.unidoCon !== null) throw noSePuede(`${antes.nombre} se unió a ${antes.unidoCon}. Sepáralos primero.`);
  if (version !== null && version !== antes.version) throw yaCambio(antes.nombre, antes.version);
  if (antes.unidad !== datos.unidad && (await repoInsumos.tieneHistoria(tx, organizacionId, insumoId))) {
    throw noSePuede(`${antes.nombre} ya tiene historia con otra medida. Agrega uno nuevo con la que quieres.`);
  }
  await repoInsumos.cambiarInsumo(tx, organizacionId, insumoId, datos);
  return insumoId;
}

/** Lo quita del inventario. Con ese nombre, vuelve con su historia. */
export const archivarInsumo = definirComando({
  nombre: 'inventario.archivar_insumo',
  entidad: 'insumo',
  escribe: true,
  roles: DEL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: insumoId }): Promise<{ readonly id: string }> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    const [insumo] = await repoInsumos.apartarInsumos(tx, organizacionId, [insumoId]);
    if (insumo === undefined) throw noSePuede('Ese insumo no existe.');
    const usan = await repoInsumos.loQueLleva(tx, organizacionId, [insumoId]);
    if (usan.length > 0) {
      throw noSePuede(`${insumo.nombre} está en la receta de ${enLista(usan)}. Quítalo de ahí primero.`);
    }
    await repoInsumos.activarInsumo(tx, organizacionId, insumoId, false);
    ctx.auditar({ entidadId: insumoId, payload: { nombre: insumo.nombre } });
    return { id: insumoId };
  },
});
