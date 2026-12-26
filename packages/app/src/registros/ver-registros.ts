import { createHash } from 'node:crypto';

import type { HechoDelDia, RegistrosEnPantalla, RegistrosIgual } from '@morphiqpos/contracts';
import { repoRegistros } from '@morphiqpos/data';
import { diaDeTrabajo } from '@morphiqpos/domain/tiempo';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { faltaContarACiegas } from '../caja/corte.ts';
import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_CAJA } from '../mesas/roles.ts';
import type { HechoArmado } from './armar.ts';
import { deFamilias, filtrar, resumir } from './filtrar.ts';
import { dondeLeer, esDeUnDia, filtrosEntrada, hiloEntrada, leerElDia, leerElHilo, type Donde } from './leer.ts';

const POR_PAGINA = 60;

export const sinMomento = ({ momento: _momento, ...hecho }: HechoArmado): HechoDelDia => hecho;

/** El día más cercano que tiene algo, hacia un lado o hacia el otro. */
async function diaCercano({ tx }: Contexto, { donde, elDia }: Donde, dia: string, hacia: 'antes' | 'despues') {
  const momento = await repoRegistros.elMasCercano(tx, donde, elDia(dia), hacia);
  return momento === null ? null : diaDeTrabajo(momento, elDia(dia));
}

/** La caja, sólo lo de su caja de hoy. Lo de los demás ni se cuenta. */
async function loDeSuCaja(ctx: Contexto, { donde, elDia, hoy }: Donde, hechos: readonly HechoArmado[]) {
  const { empleoId, terminalId } = ctx.ambito;
  const suyas = await repoRegistros.cajasSuyas(ctx.tx, donde, { empleoId, aparatoId: terminalId }, elDia(hoy));
  return hechos.filter(({ hilos }) => hilos.some(({ tipo, id }) => tipo === 'caja' && suyas.includes(id)));
}

/** Quien tiene que contar a ciegas ve qué pasó, pero no cuánto: sumado da lo que debe haber. */
async function sinDecirCuanto(ctx: Contexto, hechos: readonly HechoArmado[]): Promise<readonly HechoArmado[]> {
  const ajustes = await leerAjustes(ctx.tx, ctx.ambito.organizacionId, ctx.ahora);
  if (!(await faltaContarACiegas(ctx, ajustes))) return hechos;
  return hechos.map((hecho) => ({ ...hecho, detalle: null, centavos: null }));
}

export const verRegistros = definirComando({
  nombre: 'registros.ver',
  entidad: 'auditoria',
  escribe: false,
  roles: DE_LA_CAJA,
  entrada: z.object({
    ...filtrosEntrada,
    dia: z.iso.date().optional(),
    hilo: hiloEntrada.optional(),
    /** El último que ya se vio. */
    despuesDe: z.string().max(40).optional(),
    huella: z.string().max(64).optional(),
  }),
  ejecutar: async (ctx: Contexto, pedido): Promise<RegistrosEnPantalla | RegistrosIgual> => {
    const lugar = await dondeLeer(ctx);
    const { deGerencia, hoy } = lugar;
    const { hilo } = pedido;
    const deVariosDias = deGerencia && hilo !== undefined && !esDeUnDia(hilo.tipo);
    const dia = deGerencia ? (pedido.dia ?? hoy) : hoy;
    const { hechos: todos, inicia } = deVariosDias
      ? { hechos: await leerElHilo(ctx, lugar, hilo), inicia: null }
      : await leerElDia(ctx, lugar, dia);
    const suyos = await sinDecirCuanto(ctx, deGerencia ? todos : await loDeSuCaja(ctx, lugar, todos));
    const filtrados = filtrar(suyos, pedido);
    const vistos = deFamilias(filtrados, pedido.familias);
    const desde = pedido.despuesDe === undefined ? 0 : vistos.findIndex(({ id }) => id === pedido.despuesDe) + 1;
    const pagina = vistos.slice(desde, desde + POR_PAGINA);
    const leido = {
      dia: deVariosDias ? null : dia,
      alcance: deGerencia ? ('todo' as const) : ('caja' as const),
      hechos: pagina.map(sinMomento),
      siguiente: vistos.length > desde + POR_PAGINA ? (pagina.at(-1)?.id ?? null) : null,
      ...resumir(filtrados, inicia),
      anterior: deVariosDias || !deGerencia ? null : await diaCercano(ctx, lugar, dia, 'antes'),
      posterior: deVariosDias || !deGerencia ? null : await diaCercano(ctx, lugar, dia, 'despues'),
    };
    const huella = createHash('sha256').update(JSON.stringify(leido)).digest('hex');
    return huella === pedido.huella ? { igual: true } : { ...leido, huella };
  },
});
