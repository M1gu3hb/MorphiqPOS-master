import { CODIGOS_ERROR, ErrorDominio, type CategoriaDeGasto, type GastoFijo, type GastoRegistrado } from '@morphiqpos/contracts';
import { repoGastosFijos, repoPapeles } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, id } from '../entradas.ts';
import { idONulo, nombreEntrada } from '../inventario/entradas.ts';
import { anotar } from '../inventario/operacion.ts';
import { DE_GERENCIA, DE_LAS_COMPRAS } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { anotarPago, apartarCajasQuePagan, pagosEntrada, sumaDePagos } from './dinero.ts';
import { cuandoLlego, fechaEntrada, vencimiento } from './fechas.ts';
import { fijoEnPantalla, periodoDe } from './fijos.ts';
import { fotoEntrada } from './registrar.ts';

/** El gasto suelto, sus categorías y los que se repiten. No mueven inventario. */

const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);
const importe = centavosEntrada.refine((centavos) => centavos > 0);

/** Lo que se escogió de una lista tiene que seguir ahí. */
async function exigirQueExistan(
  { tx, ambito }: Contexto,
  cuales: { readonly categoriaId: string | null; readonly fijoId: string | null },
): Promise<void> {
  const { categoria, fijo } = await repoGastosFijos.sonDelNegocio(tx, ambito.organizacionId, sucursalDe(ambito), cuales);
  if (!categoria) throw noSePuede('Esa categoría ya no existe.');
  if (!fijo) throw noSePuede('Ese gasto fijo ya no existe.');
}

/** Dentro de estos días cabe cualquier periodo. */
const UN_PERIODO = 31;

/** El mismo gasto fijo dos veces en su periodo es dinero de más. Se avisa con el otro, y se puede seguir. */
async function avisarSiYaSePago({ tx, ambito }: Contexto, fijoId: string, fecha: string): Promise<void> {
  const { organizacionId } = ambito;
  const fijo = await repoGastosFijos.apartarFijo(tx, organizacionId, fijoId);
  if (fijo === null) return;
  const cerca = await repoGastosFijos.pagosDelFijo(tx, organizacionId, fijoId, { fecha, dias: UN_PERIODO });
  const otro = cerca.find((uno) => periodoDe(fijo, uno.fecha) === periodoDe(fijo, fecha));
  if (otro === undefined) return;
  throw new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, `${fijo.concepto} ya se anotó esta vez.`, {
    motivo: 'fijo_repetido',
    gastoId: otro.id,
    fecha: otro.fecha,
    totalCentavos: String(otro.total),
  });
}

export const registrarGasto = definirComando({
  nombre: 'gastos.registrar',
  entidad: 'gasto',
  escribe: true,
  roles: DE_LAS_COMPRAS,
  modulo: 'gastos',
  pideGerencia: true,
  entrada: z.object({
    concepto: nombreEntrada.min(3),
    categoriaId: idONulo,
    totalCentavos: importe,
    fecha: fechaEntrada,
    pagos: pagosEntrada,
    /** Obligatorio si los pagos no llegan al total. */
    venceEn: fechaEntrada.nullable(),
    foto: fotoEntrada,
    /** Vino de un gasto fijo: ése ya no se propone en este periodo. */
    fijoId: idONulo,
    /** Ya se avisó que ese fijo está anotado en este periodo, y de verdad es otro. */
    aunqueSeRepita: z.boolean().default(false),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<GastoRegistrado> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const { concepto, categoriaId, fijoId, fecha, pagos, foto } = entrada;
    const hechaEn = await cuandoLlego(ctx, ajustes, fecha);
    const total = BigInt(entrada.totalCentavos);
    const debe = total - sumaDePagos(pagos);
    const vence = vencimiento(debe, entrada.venceEn, fecha);
    await exigirQueExistan(ctx, { categoriaId, fijoId });
    if (fijoId !== null && !entrada.aunqueSeRepita) await avisarSiYaSePago(ctx, fijoId, fecha);

    const cajas = await apartarCajasQuePagan(ctx, ajustes, pagos);
    const hecha = await anotar(ctx, 'gasto', { hechaEn });
    const gastoId = await repoPapeles.crearGasto(tx, {
      organizacionId,
      sucursalId: sucursalDe(ambito),
      operacionId: hecha.operacionId,
      empleadoId: empleoId,
      concepto,
      categoriaId,
      fijoId,
      fecha,
      total,
      vence,
      foto,
      formas: pagos.map((pago) => pago.forma),
    });
    for (const pago of pagos) {
      const suyo = { tipo: 'gasto', id: gastoId, centavos: BigInt(pago.centavos) } as const;
      await anotarPago(ctx, cajas, hecha.operacionId, pago, [suyo], { motivo: concepto, es: 'gasto' });
    }
    ctx.auditar({
      entidadId: gastoId,
      payload: { operacionId: hecha.operacionId, concepto, totalCentavos: String(total), debeCentavos: String(debe) },
    });
    return { ...hecha, gastoId, quedaADeberCentavos: aNumero(debe) };
  },
});

export const verCategoriasDeGasto = definirComando({
  nombre: 'gastos.categorias',
  entidad: 'categoria_de_gasto',
  escribe: false,
  roles: DE_LAS_COMPRAS,
  modulo: 'gastos',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: Contexto): Promise<{ readonly categorias: readonly CategoriaDeGasto[] }> => ({
    categorias: await repoGastosFijos.leerCategorias(tx, ambito.organizacionId),
  }),
});

export const guardarCategoriaDeGasto = definirComando({
  nombre: 'gastos.guardar_categoria',
  entidad: 'categoria_de_gasto',
  escribe: true,
  roles: DE_GERENCIA,
  modulo: 'gastos',
  entrada: z.object({ id: idONulo, nombre: z.string().trim().min(1).max(40) }),
  ejecutar: async (ctx: Contexto, { id: cual, nombre }): Promise<CategoriaDeGasto> => {
    const { tx, ambito } = ctx;
    const llamadas = await repoGastosFijos.leerCategorias(tx, ambito.organizacionId);
    const igual = (otro: string) => otro.toLocaleLowerCase('es') === nombre.toLocaleLowerCase('es');
    if (llamadas.some((una) => una.id !== cual && igual(una.nombre))) {
      throw noSePuede(`Ya hay una categoría que se llama ${nombre}.`);
    }
    const suya = await repoGastosFijos.guardarCategoria(tx, ambito.organizacionId, { id: cual, nombre });
    if (suya === null) throw noSePuede('Esa categoría ya no existe.');
    ctx.auditar({ entidadId: suya, payload: { nombre } });
    return { id: suya, nombre };
  },
});

const cadaEntrada = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('semana'), dia: z.number().int().min(1).max(7) }),
  z.object({ tipo: z.literal('mes'), dia: z.number().int().min(1).max(31) }),
]);

/** Todos los que se repiten, para editarlos. Los que tocan hoy vienen en Compras y gastos. */
export const verGastosFijos = definirComando({
  nombre: 'gastos.fijos',
  entidad: 'gasto_fijo',
  escribe: false,
  roles: DE_GERENCIA,
  modulo: 'gastos',
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito, ahora }: Contexto): Promise<{ readonly fijos: readonly GastoFijo[] }> => {
    const { zona } = await leerAjustes(tx, ambito.organizacionId, ahora);
    const fijos = await repoGastosFijos.leerFijos(tx, ambito.organizacionId, sucursalDe(ambito), zona);
    return { fijos: fijos.map(fijoEnPantalla) };
  },
});

export const guardarGastoFijo = definirComando({
  nombre: 'gastos.guardar_fijo',
  entidad: 'gasto_fijo',
  escribe: true,
  roles: DE_GERENCIA,
  modulo: 'gastos',
  entrada: z.object({
    id: idONulo,
    concepto: nombreEntrada.min(3),
    categoriaId: idONulo,
    ultimoCentavos: importe.nullable(),
    cada: cadaEntrada,
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<GastoFijo> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { concepto, categoriaId, ultimoCentavos, cada } = entrada;
    await exigirQueExistan(ctx, { categoriaId, fijoId: null });
    const datos = {
      concepto,
      categoriaId,
      ultimo: ultimoCentavos === null ? null : BigInt(ultimoCentavos),
      cada: cada.tipo,
      dia: cada.dia,
    };
    const suyo = await repoGastosFijos.guardarFijo(tx, organizacionId, sucursalDe(ambito), entrada.id, datos, ahora);
    if (suyo === null) throw noSePuede('Ese gasto fijo ya no existe.');
    ctx.auditar({ entidadId: suyo, payload: { concepto, ultimoCentavos, cada: cada.tipo, dia: cada.dia } });
    return { id: suyo, concepto, categoriaId, ultimoCentavos, cada };
  },
});

export const archivarGastoFijo = definirComando({
  nombre: 'gastos.archivar_fijo',
  entidad: 'gasto_fijo',
  escribe: true,
  roles: DE_GERENCIA,
  modulo: 'gastos',
  entrada: z.object({ id }),
  ejecutar: async (ctx: Contexto, { id: cual }): Promise<{ readonly id: string }> => {
    const { tx, ambito } = ctx;
    if (!(await repoGastosFijos.archivarFijo(tx, ambito.organizacionId, sucursalDe(ambito), cual))) {
      throw noSePuede('Ese gasto fijo ya no existe.');
    }
    ctx.auditar({ entidadId: cual, payload: { archivado: true } });
    return { id: cual };
  },
});
