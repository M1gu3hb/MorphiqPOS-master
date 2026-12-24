import { CODIGOS_ERROR, ErrorDominio, type FichaDeProveedor, type ProveedoresEnPantalla } from '@morphiqpos/contracts';
import { repoPapeles, repoProveedores } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { idONulo, nombreEntrada, versionEntrada } from '../inventario/entradas.ts';
import { yaCambio } from '../inventario/insumos.ts';
import { leerAlmacen } from '../inventario/libro.ts';
import { masDias } from '../inventario/ritmo.ts';
import { DE_LAS_COMPRAS, DEL_ALMACEN } from '../inventario/roles.ts';
import { SIN_PRESENTACION } from '../inventario/ver.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { alPrecioDe } from './ver.ts';

const DIAS_DE_COMPRAS = 90;
const NOTAS_CON_SUS_PRECIOS = 12;
const PRECIOS_QUE_SE_ENSENAN = 6;
const DIAS_DE_CREDITO = 180;

const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);

async function laFicha(
  { tx, ambito, ahora }: Contexto,
  suyo: repoProveedores.ProveedorGuardado,
): Promise<FichaDeProveedor> {
  const { organizacionId } = ambito;
  const sucursalId = sucursalDe(ambito);
  const ajustes = await leerAjustes(tx, organizacionId, ahora);
  const almacen = await leerAlmacen(tx, organizacionId, sucursalId, ajustes);
  const debe = await repoPapeles.porPagar(tx, organizacionId, sucursalId, suyo.id);
  const desde = masDias(ajustes.hoy, -DIAS_DE_COMPRAS);
  const traido = await repoProveedores.loQueHaTraido(tx, organizacionId, suyo.id, NOTAS_CON_SUS_PRECIOS);
  return {
    id: suyo.id,
    nombre: suyo.nombre,
    telefono: suyo.telefono,
    contacto: suyo.contacto,
    vieneLos: suyo.pasa,
    diasDeCredito: suyo.diasDeCredito,
    debeCentavos: aNumero(debe.reduce((suma, uno) => suma + uno.debe, 0n)),
    compradoEnNoventaDiasCentavos: aNumero(
      await repoProveedores.compradoDesde(tx, organizacionId, suyo.id, desde),
    ),
    trae: [...new Set(traido.map((uno) => uno.insumoId))].flatMap((insumoId) => {
      const insumo = almacen.porId.get(insumoId);
      if (insumo === undefined) return [];
      const suyas = traido.filter((uno) => uno.insumoId === insumoId);
      const presentacion = insumo.presentaciones.find((una) => una.id === suyas[0]?.presentacionId) ?? null;
      const trae = presentacion?.trae ?? SIN_PRESENTACION[insumo.unidad] ?? '1';
      return [
        {
          insumoId,
          nombre: insumo.nombre,
          presentacion,
          precios: suyas
            .slice(0, PRECIOS_QUE_SE_ENSENAN)
            .map((uno) => ({ fecha: uno.fecha, centavos: alPrecioDe(uno, trae) })),
        },
      ];
    }),
    version: suyo.version,
  };
}

export const verProveedores = definirComando({
  nombre: 'proveedores.lista',
  entidad: 'proveedor',
  escribe: false,
  roles: DE_LAS_COMPRAS,
  modulo: 'compras',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<ProveedoresEnPantalla> => {
    const { organizacionId } = ambito;
    const todos = await repoProveedores.leerProveedores(tx, organizacionId);
    const debe = await repoPapeles.porPagar(tx, organizacionId, sucursalDe(ambito));
    return {
      ahora: ahora.toISOString(),
      proveedores: todos.map((uno) => ({
        id: uno.id,
        nombre: uno.nombre,
        telefono: uno.telefono,
        vieneLos: uno.pasa,
        debeCentavos: aNumero(
          debe.filter((papel) => papel.proveedorId === uno.id).reduce((suma, papel) => suma + papel.debe, 0n),
        ),
      })),
    };
  },
});

export const verProveedor = definirComando({
  nombre: 'proveedores.ver',
  entidad: 'proveedor',
  escribe: false,
  roles: DEL_ALMACEN,
  modulo: 'compras',
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: cual }): Promise<FichaDeProveedor> => {
    const todos = await repoProveedores.leerProveedores(ctx.tx, ctx.ambito.organizacionId);
    const suyo = todos.find((uno) => uno.id === cual);
    if (suyo === undefined) throw noSePuede('Ese proveedor ya no existe.');
    return laFicha(ctx, suyo);
  },
});

const textoCorto = z.string().trim().min(1).max(80).nullable();

export const guardarProveedor = definirComando({
  nombre: 'proveedores.guardar',
  entidad: 'proveedor',
  escribe: true,
  roles: DEL_ALMACEN,
  modulo: 'compras',
  entrada: z.object({
    id: idONulo,
    version: versionEntrada.nullable(),
    nombre: nombreEntrada,
    telefono: textoCorto,
    contacto: textoCorto,
    vieneLos: z.array(z.number().int().min(1).max(7)).max(7),
    diasDeCredito: z.number().int().min(0).max(DIAS_DE_CREDITO),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<FichaDeProveedor> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    const { nombre, telefono, contacto, diasDeCredito } = entrada;
    const llamado = await repoProveedores.apartarProveedor(tx, organizacionId, { nombre });
    // Si estaba archivado con ese nombre, vuelve con sus compras.
    const suyo = entrada.id ?? (llamado?.activo === false ? llamado.id : null);
    if (llamado?.activo === true && llamado.id !== suyo) {
      throw noSePuede(`Ya hay un proveedor que se llama ${nombre}.`);
    }
    const datos = {
      nombre,
      telefono,
      contacto,
      pasa: [...new Set(entrada.vieneLos)].toSorted((a, b) => a - b),
      diasDeCredito,
    };
    if (entrada.id !== null) {
      const antes = await repoProveedores.apartarProveedor(tx, organizacionId, { id: entrada.id });
      if (!antes?.activo) throw noSePuede('Ese proveedor ya no existe.');
      if (antes.version !== entrada.version) throw yaCambio(antes.nombre, antes.version);
    }
    if (suyo !== null) await repoProveedores.cambiarProveedor(tx, organizacionId, suyo, datos);
    const quedo = suyo ?? (await repoProveedores.crearProveedor(tx, organizacionId, datos));
    ctx.auditar({ entidadId: quedo, payload: { ...datos } });
    const guardado = await repoProveedores.apartarProveedor(tx, organizacionId, { id: quedo });
    if (guardado === undefined) throw new Error('El proveedor recién guardado no está.');
    return laFicha(ctx, guardado);
  },
});

export const archivarProveedor = definirComando({
  nombre: 'proveedores.archivar',
  entidad: 'proveedor',
  escribe: true,
  roles: DEL_ALMACEN,
  modulo: 'compras',
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: cual }): Promise<{ readonly id: string }> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    const suyo = await repoProveedores.apartarProveedor(tx, organizacionId, { id: cual });
    if (!suyo?.activo) throw noSePuede('Ese proveedor ya no existe.');
    if (await repoPapeles.seLeDebe(tx, organizacionId, cual)) {
      throw noSePuede(`A ${suyo.nombre} todavía se le debe. Págale antes de archivarlo.`);
    }
    await repoProveedores.activarProveedor(tx, organizacionId, cual, false);
    ctx.auditar({ entidadId: cual, payload: { archivado: true } });
    return { id: cual };
  },
});
