import { CODIGOS_ERROR, ErrorDominio, type AlmacenMovido, type MotivosDeMerma } from '@morphiqpos/contracts';
import { repoConteos, repoExistencias, repoInsumos, repoRecetas } from '@morphiqpos/data';
import { conPinDeGerencia } from '@morphiqpos/domain';
import { costoTrasComprar, gastaDe, sumaDe, valorDe, veces, type Cantidad } from '@morphiqpos/domain/inventario';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, id, notaEntrada } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { motivoConocido } from './contar.ts';
import { cantidadEntrada, instanteEntrada } from './entradas.ts';
import { leerLibro } from './libro.ts';
import { anotar, cuandoPaso } from './operacion.ts';
import { DEL_ALMACEN, DE_LA_COCINA_Y_EL_ALMACEN } from './roles.ts';

const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);

const queSale = {
  que: z.object({ tipo: z.enum(['insumo', 'platillo']), id }),
  cantidad: cantidadEntrada,
  nota: notaEntrada.nullable(),
  hechoEn: instanteEntrada,
};
type QueSale = { readonly que: { readonly tipo: 'insumo' | 'platillo'; readonly id: string }; readonly cantidad: Cantidad };

/** Los insumos de lo que sale: él mismo, o los de la receta del platillo. */
async function losInsumosDe(
  { tx, ambito }: Contexto,
  { que, cantidad }: QueSale,
): Promise<ReadonlyMap<string, Cantidad>> {
  const { organizacionId } = ambito;
  await repoInsumos.apartarUniones(tx, organizacionId, 'mover');
  if (que.tipo === 'insumo') {
    const [insumo] = await repoInsumos.leerInsumos(tx, organizacionId, sucursalDe(ambito), que.id);
    if (!insumo?.activo) throw noSePuede('Ese insumo ya no está en el inventario.');
    if (insumo.existencia === null) throw noSePuede(`A ${insumo.nombre} no se le lleva cuenta.`);
    return new Map([[que.id, cantidad]]);
  }
  const platillo = await repoRecetas.leerPlatillo(tx, organizacionId, que.id, { apartar: false });
  if (platillo === undefined) throw noSePuede('Ese platillo ya no existe.');
  const { libro } = await leerLibro(tx, organizacionId, sucursalDe(ambito), [que.id]);
  const gasta = [...gastaDe(libro, que.id)].filter(([, suya]) => Number(suya) > 0);
  if (gasta.length === 0) {
    throw noSePuede(`${platillo.nombre} no tiene receta: anota lo que lleva, insumo por insumo.`);
  }
  return new Map(gasta.map(([insumoId, una]) => [insumoId, veces(una, cantidad)]));
}

interface Salida {
  readonly tipo: 'merma' | 'consumo';
  readonly motivo: string;
  readonly nota: string | null;
  readonly hechoEn: string;
}

/** Saca del inventario lo que se perdió o se consumió. Más de lo que hay se acepta: lo que está mal es la cuenta. */
async function sacar(
  ctx: Contexto,
  salen: ReadonlyMap<string, Cantidad>,
  { tipo, motivo, nota, hechoEn }: Salida,
): Promise<AlmacenMovido> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId, empleoId } = ambito;
  const ocurrioEn = cuandoPaso(ctx, hechoEn);
  const almacenId = await repoExistencias.almacenDe(tx, organizacionId, sucursalDe(ambito));
  const hecha = await anotar(ctx, tipo, { hechaEn: ocurrioEn, motivo, nota });
  await repoExistencias.moverExistencia(
    tx,
    { organizacionId, almacenId, empleadoId: empleoId, ahora },
    [...salen].map(([insumoId, cantidad]) => ({
      insumoId,
      tipo: tipo === 'merma' ? 'merma' : 'salida_consumo_interno',
      cantidad: veces(cantidad, '-1'),
      operacionId: hecha.operacionId,
      referencia: { tipo: tipo === 'merma' ? 'merma' : 'consumo_interno', id: hecha.operacionId },
      motivo,
      nota,
      ocurrioEn,
    })),
  );
  ctx.auditar({
    entidadId: hecha.operacionId,
    payload: { tipo, motivo, insumos: Object.fromEntries(salen) },
  });
  return { ...hecha, ...(await comoQuedo(ctx, salen)) };
}

/** Lo que valen y lo que queda de unos insumos, a quien puede ver el inventario. La cocina cuenta a ciegas: no se le dice. */
async function comoQuedo(
  { tx, ambito }: Contexto,
  movidos: ReadonlyMap<string, Cantidad>,
): Promise<Pick<AlmacenMovido, 'valorCentavos' | 'quedo'>> {
  if (!DEL_ALMACEN.includes(ambito.rol)) return { valorCentavos: null, quedo: [] };
  const insumos = (await repoInsumos.leerInsumos(tx, ambito.organizacionId, sucursalDe(ambito))).filter((uno) =>
    movidos.has(uno.id),
  );
  const valores = insumos.map((uno) => valorDe(uno.costo, movidos.get(uno.id) ?? '0'));
  return {
    valorCentavos: valores.includes(null)
      ? null
      : aNumero(valores.reduce<bigint>((suma, uno) => suma + (uno ?? 0n), 0n)),
    quedo: insumos.flatMap(({ id: insumoId, nombre, existencia }) =>
      existencia === null ? [] : [{ insumoId, nombre, existencia }],
    ),
  };
}

export const registrarMerma = definirComando({
  nombre: 'inventario.merma',
  entidad: 'insumo',
  escribe: true,
  roles: DE_LA_COCINA_Y_EL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({ ...queSale, motivoId: z.string().min(1).max(60) }),
  ejecutar: async (ctx: Contexto, { que, cantidad, motivoId, nota, hechoEn }): Promise<AlmacenMovido> => {
    const motivo = await motivoConocido(ctx, motivoId);
    return sacar(ctx, await losInsumosDe(ctx, { que, cantidad }), { tipo: 'merma', motivo, nota, hechoEn });
  },
});

const PARA_QUIEN = { personal: 'consumo_personal', degustacion: 'muestra' } as const;

/** Lo que se comió el equipo o se dio a probar. Sale del inventario y no entra a las ventas. */
export const registrarConsumo = definirComando({
  nombre: 'inventario.consumo',
  entidad: 'insumo',
  escribe: true,
  roles: DE_LA_COCINA_Y_EL_ALMACEN,
  modulo: 'inventario',
  pideGerencia: true,
  entrada: z.object({ ...queSale, para: z.enum(['personal', 'degustacion']) }),
  ejecutar: async (ctx: Contexto, { que, cantidad, para, nota, hechoEn }): Promise<AlmacenMovido> => {
    exigirPermiso(ctx, conPinDeGerencia(ctx.ambito.rol) === 'libre' ? 'libre' : 'con_pin');
    const motivo = PARA_QUIEN[para];
    return sacar(ctx, await losInsumosDe(ctx, { que, cantidad }), { tipo: 'consumo', motivo, nota, hechoEn });
  },
});

/** Llegó sin nota: un regalo, o lo que ya había el primer día. Con lo que costó, entra al promedio. */
export const registrarEntrada = definirComando({
  nombre: 'inventario.entrada',
  entidad: 'insumo',
  escribe: true,
  roles: DEL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({
    insumoId: id,
    cantidad: cantidadEntrada,
    /** Lo que costó todo junto. Nulo: no se sabe, y el insumo se queda con el costo que tenía. */
    costoCentavos: centavosEntrada.nullable(),
    nota: notaEntrada.nullable(),
    hechoEn: instanteEntrada,
  }),
  ejecutar: async (ctx: Contexto, { insumoId, cantidad, costoCentavos, nota, hechoEn }): Promise<AlmacenMovido> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const ocurrioEn = cuandoPaso(ctx, hechoEn);
    const [insumo] = await repoInsumos.apartarInsumos(tx, organizacionId, [insumoId]);
    if (!insumo?.activo) throw noSePuede('Ese insumo ya no está en el inventario.');
    if (!insumo.llevaCuenta) throw noSePuede(`A ${insumo.nombre} no se le lleva cuenta.`);
    const almacenId = await repoExistencias.almacenDe(tx, organizacionId, sucursalId);
    const primera = !(await repoExistencias.seHabiaMovido(tx, organizacionId, sucursalId, insumoId));
    const hay = await repoInsumos.enCadaAlmacen(tx, organizacionId, [insumoId]);
    const existencia = sumaDe(...hay.map((uno) => uno.cantidad));
    const costo =
      costoCentavos === null
        ? insumo.costo
        : costoTrasComprar({ existencia, costo: insumo.costo }, cantidad, BigInt(costoCentavos));
    if (costo !== insumo.costo) await repoInsumos.ponerCosto(tx, organizacionId, insumoId, costo);

    const hecha = await anotar(ctx, 'entrada', {
      hechaEn: ocurrioEn,
      nota,
      detalle: { costos: [{ insumoId, antes: insumo.costo, despues: costo }] },
    });
    await repoExistencias.moverExistencia(tx, { organizacionId, almacenId, empleadoId: empleoId, ahora }, [
      {
        insumoId,
        tipo: primera ? 'inventario_inicial' : 'ajuste',
        cantidad,
        operacionId: hecha.operacionId,
        referencia: { tipo: 'manual', id: hecha.operacionId },
        nota,
        ocurrioEn,
      },
    ]);
    ctx.auditar({ entidadId: insumoId, payload: { operacionId: hecha.operacionId, cantidad, costoCentavos } });
    return { ...hecha, ...(await comoQuedo(ctx, new Map([[insumoId, cantidad]]))) };
  },
});

export const verMotivos = definirComando({
  nombre: 'inventario.motivos',
  entidad: 'motivo',
  escribe: false,
  roles: DE_LA_COCINA_Y_EL_ALMACEN,
  modulo: 'inventario',
  entrada: z.object({ con: z.literal('veces').optional() }),
  ejecutar: async ({ tx, ambito, ahora }: Contexto, { con }): Promise<MotivosDeMerma> => {
    const { organizacionId } = ambito;
    const motivos = await repoConteos.motivosDeMerma(tx, organizacionId, ahora);
    // Quien cuenta a ciegas no se entera de cuánto se tira.
    if (con === undefined || !DEL_ALMACEN.includes(ambito.rol)) return { motivos };
    const { hoy, zona, horaCambio } = await leerAjustes(tx, organizacionId, ahora);
    const desde = `${hoy.slice(0, 7)}-01`;
    const veces = await repoConteos.vecesDeMerma(tx, { organizacionId, sucursalId: sucursalDe(ambito), desde, hasta: hoy, zona, horaCambio });
    return { motivos: motivos.map((uno) => ({ ...uno, veces: veces.get(uno.id) ?? 0 })) };
  },
});
