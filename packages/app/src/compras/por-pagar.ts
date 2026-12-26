import { CODIGOS_ERROR, ErrorDominio, type CalendarioPorPagar, type Pagado, type PorPagar } from '@morphiqpos/contracts';
import { repoPapeles } from '@morphiqpos/data';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada, id } from '../entradas.ts';
import { idONulo } from '../inventario/entradas.ts';
import { yaEsOtro } from '../inventario/insumos.ts';
import { anotar } from '../inventario/operacion.ts';
import { masDias } from '../inventario/ritmo.ts';
import { DE_LAS_COMPRAS, DEL_ALMACEN } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { anotarPago, apartarCajasQuePagan, cajasQuePagan, pagoEntrada } from './dinero.ts';
import { fechaEntrada, vencimiento } from './fechas.ts';
import { tituloDe } from './ver.ts';

/** Lo que se debe, y pagarlo. */

const DIAS_QUE_SE_ENSENAN = 60;
const DIAS_DE_LA_SEMANA = 6;
const MAXIMO_DE_NOTAS = 50;
const MILISEGUNDOS_POR_DIA = 86_400_000;

type Guardado = repoPapeles.PapelGuardado;
type Reparto = Guardado & { readonly centavos: bigint };

const noSePuede = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.INVENTARIO_INVALIDO, mensaje);
const sumaDe = (papeles: readonly Guardado[]) => papeles.reduce((suma, uno) => suma + uno.debe, 0n);
/** Una sin fecha vence el día que se hizo. */
const venceEl = (uno: Guardado) => uno.vence ?? uno.fecha;
const conceptoDe = (uno: Guardado) =>
  uno.concepto ?? (uno.folio === null ? `Compra del ${uno.fecha.slice(8)}/${uno.fecha.slice(5, 7)}` : `Nota ${uno.folio}`);

const enPantalla = (uno: Guardado, hoy: string): PorPagar => ({
  id: uno.id,
  proveedor:
    uno.proveedorId === null || uno.proveedor === null ? null : { id: uno.proveedorId, nombre: uno.proveedor },
  concepto: conceptoDe(uno),
  origen: { tipo: uno.tipo, id: uno.id },
  totalCentavos: aNumero(uno.total),
  debeCentavos: aNumero(uno.debe),
  vence: venceEl(uno),
  faltanDias: Math.round((Date.parse(venceEl(uno)) - Date.parse(hoy)) / MILISEGUNDOS_POR_DIA),
});

export const verPorPagar = definirComando({
  nombre: 'compras.por_pagar',
  entidad: 'compra',
  escribe: false,
  roles: DE_LAS_COMPRAS,
  modulo: 'compras',
  entrada: z.object({}),
  ejecutar: async (ctx: Contexto): Promise<CalendarioPorPagar> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const sucursalId = sucursalDe(ambito);
    const { hoy, zona, horaCambio } = await leerAjustes(tx, organizacionId, ahora);
    const todos = await repoPapeles.porPagar(tx, organizacionId, sucursalId);
    const entre = (desde: string, hasta: string) =>
      todos.filter((uno) => venceEl(uno) >= desde && venceEl(uno) <= hasta);
    const pagados = await repoPapeles.pagadosDesde(tx, organizacionId, sucursalId, { zona, horaCambio }, `${hoy.slice(0, 8)}01`);
    return {
      hoy,
      debeCentavos: aNumero(sumaDe(todos)),
      vencidoCentavos: aNumero(sumaDe(todos.filter((uno) => venceEl(uno) < hoy))),
      estaSemanaCentavos: aNumero(sumaDe(entre(hoy, masDias(hoy, DIAS_DE_LA_SEMANA)))),
      documentos: todos
        .filter((uno) => venceEl(uno) <= masDias(hoy, DIAS_QUE_SE_ENSENAN))
        .map((uno) => enPantalla(uno, hoy))
        .toSorted((a, b) => a.faltanDias - b.faltanDias),
      pagadosEsteMes: pagados.map((uno) => ({
        operacionId: uno.operacionId,
        proveedor: uno.aQuien,
        fecha: uno.fecha,
        centavos: aNumero(uno.centavos),
        pago: uno.forma,
        deshecho: uno.deshecho,
      })),
      cajas: await cajasQuePagan(ctx),
    };
  },
});

/** Lo que se dijo de cada nota. Todas del mismo proveedor, y a ninguna más de lo que se le debe. */
async function lasQueDijo(
  { tx, ambito }: Contexto,
  documentos: readonly { readonly id: string; readonly centavos: number }[],
  proveedorId: string | null,
): Promise<readonly Reparto[]> {
  const ids = documentos.map((uno) => uno.id);
  if (new Set(ids).size !== ids.length) throw noSePuede('Una nota viene dos veces.');
  const suyas = await repoPapeles.apartarPapeles(tx, ambito.organizacionId, sucursalDe(ambito), ids);
  if (suyas.length !== ids.length) throw noSePuede('Una de esas notas ya no existe.');
  if (suyas.some((uno) => uno.proveedorId !== proveedorId)) throw noSePuede('Esas notas no son de ese proveedor.');
  return suyas.map((uno) => ({
    ...uno,
    centavos: BigInt(documentos.find((otro) => otro.id === uno.id)?.centavos ?? 0),
  }));
}

/** Sin decir cuáles: el que vence primero se salda primero. */
async function deLaMasVieja(
  { tx, ambito }: Contexto,
  proveedorId: string | null,
  centavos: bigint,
): Promise<readonly Reparto[]> {
  if (proveedorId === null) throw noSePuede('Di qué se está pagando.');
  const sucursalId = sucursalDe(ambito);
  const vistas = await repoPapeles.porPagar(tx, ambito.organizacionId, sucursalId, proveedorId);
  const ids = vistas.map((uno) => uno.id);
  const suyas = await repoPapeles.apartarPapeles(tx, ambito.organizacionId, sucursalId, ids);
  let queda = centavos;
  const reparto: Reparto[] = [];
  for (const uno of suyas) {
    const leToca = uno.debe < queda ? uno.debe : queda;
    if (leToca > 0n) reparto.push({ ...uno, centavos: leToca });
    queda -= leToca;
  }
  if (queda > 0n) throw noSePuede('Es más de lo que se le debe.');
  return reparto;
}

export const pagar = definirComando({
  nombre: 'compras.pagar',
  entidad: 'operacion',
  escribe: true,
  roles: DE_LAS_COMPRAS,
  modulo: 'compras',
  pideGerencia: true,
  entrada: z.object({
    proveedorId: idONulo,
    documentos: z
      .array(z.object({ id, centavos: centavosEntrada.refine((centavos) => centavos > 0) }))
      .max(MAXIMO_DE_NOTAS),
    pago: pagoEntrada,
  }),
  ejecutar: async (ctx: Contexto, { proveedorId, documentos, pago }): Promise<Pagado> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const ajustes = await leerAjustes(tx, organizacionId, ahora);
    const centavos = BigInt(pago.centavos);
    const reparto =
      documentos.length === 0
        ? await deLaMasVieja(ctx, proveedorId, centavos)
        : await lasQueDijo(ctx, documentos, proveedorId);
    if (reparto.reduce((suma, uno) => suma + uno.centavos, 0n) !== centavos) {
      throw noSePuede('Lo de cada nota no suma lo que se paga.');
    }
    const deMas = reparto.find((uno) => uno.centavos > uno.debe);
    if (deMas !== undefined) {
      throw noSePuede(deMas.debe === 0n ? `${conceptoDe(deMas)} ya no se debe.` : `Es más de lo que se debe de ${conceptoDe(deMas)}.`);
    }

    const cajas = await apartarCajasQuePagan(ctx, ajustes, [pago]);
    const hecha = await anotar(ctx, 'pago');
    const [primera] = reparto;
    const deQue = reparto.length === 1 && primera ? conceptoDe(primera) : `${String(reparto.length)} notas`;
    const quien = primera === undefined || primera.tipo === 'gasto' ? null : tituloDe(primera);
    await anotarPago(ctx, cajas, hecha.operacionId, pago, reparto, {
      motivo: quien === null ? deQue : `${quien}, ${deQue.toLocaleLowerCase('es')}`,
      es: proveedorId === null ? 'gasto' : 'pago_proveedor',
    });
    ctx.auditar({
      entidadId: hecha.operacionId,
      payload: {
        proveedorId,
        forma: pago.forma,
        centavos: String(centavos),
        notas: reparto.map((uno) => ({ id: uno.id, centavos: String(uno.centavos) })),
      },
    });
    const quedan =
      proveedorId === null
        ? reparto.reduce((suma, uno) => suma + uno.debe - uno.centavos, 0n)
        : sumaDe(await repoPapeles.porPagar(tx, organizacionId, sucursalDe(ambito), proveedorId));
    return {
      ...hecha,
      debeCentavos: aNumero(quedan),
      saldados: reparto.filter((uno) => uno.centavos === uno.debe).map((uno) => uno.id),
    };
  },
});

/** Se quedó con el proveedor en otra fecha. */
export const moverVencimiento = definirComando({
  nombre: 'compras.mover_vencimiento',
  entidad: 'compra',
  escribe: true,
  roles: DEL_ALMACEN,
  modulo: 'compras',
  entrada: z.object({
    documentoId: id,
    vence: fechaEntrada,
    /** Cuándo vencía al moverla. Si ya es otro día, alguien más quedó en otra cosa: no se guarda encima. */
    antes: fechaEntrada.optional(),
  }),
  ejecutar: async (ctx: Contexto, { documentoId, vence, antes }): Promise<PorPagar> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { hoy } = await leerAjustes(tx, organizacionId, ahora);
    const [suya] = await repoPapeles.apartarPapeles(tx, organizacionId, sucursalDe(ambito), [documentoId]);
    if (suya === undefined || suya.debe === 0n) throw noSePuede('Eso ya no se debe.');
    if (antes !== undefined && antes !== venceEl(suya)) throw yaEsOtro(`cuándo vence ${conceptoDe(suya)}`);
    vencimiento(suya.debe, vence, suya.fecha);
    await repoPapeles.moverVencimiento(tx, organizacionId, suya, vence);
    ctx.auditar({ entidadId: documentoId, payload: { antes: suya.vence, vence } });
    return enPantalla({ ...suya, vence }, hoy);
  },
});
