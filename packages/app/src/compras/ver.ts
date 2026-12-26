import type { ComprasYGastos, NotaPropuesta, Papel } from '@morphiqpos/contracts';
import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoGastosFijos, repoInventario, repoPapeles, repoProveedores } from '@morphiqpos/data';
import { costoPor, valorDe } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, id } from '../entradas.ts';
import { leerAlmacen, unidadDe } from '../inventario/libro.ts';
import { masDias, pasaEn } from '../inventario/ritmo.ts';
import { DE_LAS_COMPRAS } from '../inventario/roles.ts';
import { porComprar, SIN_PRESENTACION } from '../inventario/ver.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { cajasQuePagan } from './dinero.ts';
import { fijoEnPantalla, toca } from './fijos.ts';

const POR_PAGINA = 40;
/** Cuántas notas se miran para saber qué trae siempre. */
const NOTAS_QUE_SE_MIRAN = 6;

/** Cuánto cuesta esa cantidad, al precio de una compra. */
export const alPrecioDe = ({ cantidad, total }: { readonly cantidad: string; readonly total: bigint }, trae: string) =>
  aNumero(valorDe(costoPor(total, cantidad), trae) ?? 0n);

/**
 * La nota casi llena: lo que trae casi siempre y lo que le toca y hoy hace falta. Cuánto: lo que conviene hoy; si
 * de eso hay de sobra, lo de la última vez, que es lo más probable que diga su nota.
 */
export const verNotaPropuesta = definirComando({
  nombre: 'compras.nota_propuesta',
  entidad: 'proveedor',
  escribe: false,
  roles: DE_LAS_COMPRAS,
  modulo: 'compras',
  entrada: z.object({ proveedorId: id }),
  ejecutar: async (ctx: Contexto, { proveedorId }): Promise<NotaPropuesta> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const proveedor = (await repoProveedores.leerProveedores(tx, organizacionId)).find((uno) => uno.id === proveedorId);
    if (proveedor === undefined) {
      throw new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, 'Ese proveedor ya no existe.');
    }
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const almacen = await leerAlmacen(tx, organizacionId, sucursalDe(ambito), ajustes);
    const traido = await repoProveedores.loQueHaTraido(tx, organizacionId, proveedorId, NOTAS_QUE_SE_MIRAN);
    const notas = new Set(traido.map((uno) => uno.compraId)).size;
    const enCuantas = (insumoId: string) =>
      new Set(traido.filter((uno) => uno.insumoId === insumoId).map((uno) => uno.compraId)).size;
    const conviene = new Map(
      porComprar(almacen, ajustes, ahora)
        .find((nota) => nota.proveedor?.id === proveedorId)
        ?.renglones.map((uno) => [uno.insumoId, uno]) ?? [],
    );
    const siempre = traido.map((uno) => uno.insumoId).filter((insumoId) => enCuantas(insumoId) * 2 >= notas);
    const cuales = [...new Set([...siempre, ...conviene.keys()])];
    const conOtros = await repoProveedores.ultimaVez(tx, organizacionId, cuales);

    return {
      proveedor: { id: proveedor.id, nombre: proveedor.nombre, diasDeCredito: proveedor.diasDeCredito },
      renglones: cuales.flatMap((insumoId) => {
        const insumo = almacen.porId.get(insumoId);
        if (!insumo?.activo) return [];
        const ultima = traido.find((uno) => uno.insumoId === insumoId);
        const hoy = conviene.get(insumoId);
        const laDeAntes = insumo.presentaciones.find((una) => una.id === ultima?.presentacionId) ?? null;
        const presentacion = hoy === undefined ? laDeAntes : hoy.presentacion;
        const trae = presentacion?.trae ?? SIN_PRESENTACION[insumo.unidad] ?? '1';
        const precio = ultima ?? conOtros.get(insumoId);
        return [
          {
            insumoId,
            nombre: insumo.nombre,
            unidad: unidadDe(insumo.unidad),
            presentaciones: insumo.presentaciones,
            presentacionId: presentacion?.id ?? null,
            // Sin su presentación de antes, lo que llegó en su unidad.
            cuantas: hoy?.cuantas ?? (laDeAntes === null ? ultima?.cantidad : ultima?.cuantas) ?? '1',
            ultimoCentavos: precio === undefined ? null : alPrecioDe(precio, trae),
          },
        ];
      }),
      cajas: await cajasQuePagan(ctx),
    };
  },
});

/** Cómo se llama: el proveedor y su nota, o el concepto del gasto. */
export const tituloDe = (uno: repoPapeles.PapelGuardado) => uno.concepto ?? uno.proveedor ?? 'Compra';
const detalleDe = (uno: repoPapeles.PapelGuardado) =>
  uno.tipo === 'gasto' ? (uno.categoria ?? 'Gasto') : uno.folio === null ? 'Sin folio' : `Nota ${uno.folio}`;

const enPantalla = (uno: repoPapeles.PapelGuardado): Papel => ({
  tipo: uno.tipo,
  id: uno.id,
  operacionId: uno.operacionId,
  titulo: tituloDe(uno),
  detalle: detalleDe(uno),
  fecha: uno.fecha,
  totalCentavos: aNumero(uno.total),
  debeCentavos: aNumero(uno.debe),
  pago: uno.formas.length > 1 ? 'varios' : (uno.formas[0] ?? 'nada'),
  conFoto: uno.conFoto,
  deshecho: uno.deshecho,
});

const primeroDelMes = (dia: string) => `${dia.slice(0, 8)}01`;
/** Con más días de los que tiene un mes ya se cae en el que sigue. */
const ultimoDelMes = (dia: string) => masDias(primeroDelMes(masDias(primeroDelMes(dia), 31)), -1);

/** Un día y lo que hace falta para seguir desde ahí. */
const LUGAR = /^\d{4}-\d{2}-\d{2}\|\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?:\.\d+)?[+-]\d{2}(?::\d{2})?\|[0-9a-f-]{36}$/;

export const verComprasYGastos = definirComando({
  nombre: 'compras.ver',
  entidad: 'compra',
  escribe: false,
  roles: DE_LAS_COMPRAS,
  modulo: 'compras',
  entrada: z.object({ desde: z.string().regex(LUGAR).nullable().default(null) }),
  ejecutar: async ({ tx, ambito, ahora }: Contexto, { desde }): Promise<ComprasYGastos> => {
    const { organizacionId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const { hoy, zona } = await leerAjustes(tx, organizacionId, ahora);
    const esteMes = primeroDelMes(hoy);
    const finDelPasado = masDias(esteMes, -1);
    // El mes entero: de madrugada, la nota de hoy puede traer la fecha del calendario, que es la de mañana.
    const van = await repoPapeles.sumaDelPeriodo(tx, organizacionId, sucursalId, esteMes, ultimoDelMes(hoy));
    const antes = await repoPapeles.sumaDelPeriodo(
      tx,
      organizacionId,
      sucursalId,
      primeroDelMes(finDelPasado),
      finDelPasado,
    );
    const fijos = await repoGastosFijos.leerFijos(tx, organizacionId, sucursalId, zona);
    const vinieron = await repoInventario.yaVinieron(tx, organizacionId, sucursalId, hoy);
    const proveedores = await repoProveedores.leerProveedores(tx, organizacionId);
    const { papeles, sigue } = await repoPapeles.leerPapeles(tx, organizacionId, sucursalId, POR_PAGINA, desde);
    return {
      esteMes: {
        comprasCentavos: aNumero(van.compras),
        gastosCentavos: aNumero(van.gastos),
        mesPasadoCentavos: antes.cuantos === 0 ? null : aNumero(antes.compras + antes.gastos),
      },
      tocanHoy: fijos.filter((uno) => toca(uno, hoy)).map(fijoEnPantalla),
      vienenHoy: proveedores
        .filter((uno) => pasaEn(uno.pasa, hoy) === 0 && !vinieron.has(uno.id))
        .map(({ id: suyo, nombre }) => ({ id: suyo, nombre })),
      papeles: papeles.map(enPantalla),
      sigue,
      ahora: ahora.toISOString(),
    };
  },
});
