import type { TipoDeHilo } from '@morphiqpos/contracts';
import { FAMILIAS_DE_HECHO, TIPOS_DE_HILO } from '@morphiqpos/contracts';
import { repoRegistros } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { id } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { armar, type HechoArmado } from './armar.ts';
import { FRASES } from './frases/index.ts';

/** Lo que comparten ver y exportar: qué se puede pedir, y leer el día o el hilo de esta sucursal. */

export const filtrosEntrada = {
  familias: z.array(z.enum(FAMILIAS_DE_HECHO)).max(FAMILIAS_DE_HECHO.length).optional(),
  personaId: id.optional(),
  soloOjo: z.boolean().optional(),
  busca: z.string().max(80).optional(),
};
export const hiloEntrada = z.strictObject({ tipo: z.enum(TIPOS_DE_HILO), id });

/** Con qué nombre se anota cada cosa, y con qué clave la nombran las demás. */
const DONDE_SE_ANOTA: Readonly<Record<TipoDeHilo, { readonly entidades: readonly string[]; readonly clave: string | null }>> = {
  cuenta: { entidades: ['orden'], clave: 'cuentaId' },
  caja: { entidades: ['sesion_caja'], clave: 'cajaId' },
  compra: { entidades: ['compra', 'gasto'], clave: null },
  producto: { entidades: ['insumo', 'receta', 'preparacion'], clave: null },
  // De una persona y de un aparato, lo de un día: no hay forma de acotar su vida entera.
  persona: { entidades: [], clave: null },
  aparato: { entidades: [], clave: null },
};
export const esDeUnDia = (tipo: TipoDeHilo): boolean => DONDE_SE_ANOTA[tipo].entidades.length === 0;

export interface Lectura {
  readonly hechos: readonly HechoArmado[];
  readonly inicia: Date;
}

export async function dondeLeer(ctx: Contexto) {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId, rol } = ambito;
  const { hoy, zona, horaCambio } = await leerAjustes(tx, organizacionId, ahora);
  return {
    hoy,
    deGerencia: esDeGerencia(rol),
    donde: { organizacionId, sucursalId: sucursalDe(ambito), acciones: Object.keys(FRASES) },
    elDia: (dia: string): repoRegistros.UnDia => ({ dia, zona, horaCambio }),
  };
}
export type Donde = Awaited<ReturnType<typeof dondeLeer>>;

export async function leerElDia({ tx }: Contexto, { donde, deGerencia, elDia }: Donde, dia: string): Promise<Lectura> {
  const rastros = await repoRegistros.delDia(tx, donde, elDia(dia));
  return {
    hechos: await armar(tx, donde.organizacionId, rastros, deGerencia),
    inicia: await repoRegistros.inicioDelDia(tx, elDia(dia)),
  };
}

/** Lo de una cuenta, una caja, una compra o un insumo, aunque sea de varios días. */
export async function leerElHilo(
  { tx, ahora }: Contexto,
  { donde, deGerencia }: Donde,
  { tipo, id: cual }: z.output<typeof hiloEntrada>,
): Promise<readonly HechoArmado[]> {
  const conVida = tipo === 'cuenta' || tipo === 'caja';
  const vida = conVida ? await repoRegistros.vidaDe(tx, donde, tipo, cual, ahora) : null;
  if (conVida && vida === null) return [];
  const rastros = await repoRegistros.delHilo(tx, donde, { ...DONDE_SE_ANOTA[tipo], id: cual, vida });
  const hechos = await armar(tx, donde.organizacionId, rastros, deGerencia);
  return hechos.filter(({ hilos }) => hilos.some((hilo) => hilo.tipo === tipo && hilo.id === cual));
}
