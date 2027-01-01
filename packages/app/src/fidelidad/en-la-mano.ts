import { randomUUID } from 'node:crypto';

import type { MovimientoDeTarjeta } from '@morphiqpos/contracts';
import { repoFidelidad, type Transaccion } from '@morphiqpos/data';
import {
  alReves,
  alSumar,
  aLaVista,
  anulados,
  foto,
  type Foto,
  type Movimiento,
  type PorEscribir,
  type Programa,
} from '@morphiqpos/domain/fidelidad';

import { leerAjustes } from '../ajustes.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { noSuma } from './no-suma.ts';
import { leerPrograma } from './programa.ts';

/**
 * Una tarjeta apartada, con todo lo suyo. Los candados van en el orden de siempre y la tarjeta al final: primero la
 * cuenta, si hay; luego la tarjeta.
 */
export interface EnLaMano {
  readonly programa: Programa;
  readonly tarjeta: repoFidelidad.TarjetaGuardada;
  readonly movimientos: readonly Movimiento[];
  /** Los de hoy que siguen valiendo. */
  readonly deHoy: readonly Movimiento[];
  readonly foto: Foto;
  readonly donde: Donde;
}

/** Quien le mueve. Sin empleado: su dueño, con su ticket. */
export type QuienMueve = Pick<Contexto, 'tx' | 'ahora'> & {
  readonly ambito: { readonly organizacionId: string; readonly empleoId: string | null };
};

/** De qué tarjeta y dónde pasó. La sucursal es la de la cuenta o la del aparato. */
export interface Donde {
  readonly tarjetaId: string;
  readonly sucursalId: string;
  readonly hoy: string;
}

/** Los suyos, como los entienden las reglas. Lo que escribió este mismo código no se vuelve a revisar. */
export const comoMovimiento = (uno: repoFidelidad.MovimientoGuardado): Movimiento => ({
  id: uno.id,
  cuando: uno.cuando.getTime(),
  dia: uno.dia,
  que: uno.que as Movimiento['que'],
  de: uno.de as Movimiento['de'],
  cuanto: uno.cuanto,
  grupo: uno.grupo,
  sobre: uno.sobre,
  cuentaId: uno.cuentaId,
  consumo: uno.consumo === null ? null : Number(uno.consumo),
  cobrado: uno.cobrado === null ? null : Number(uno.cobrado),
  regla: uno.regla as Movimiento['regla'],
  premio: uno.premio as Movimiento['premio'],
});

export async function movimientosDe(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
): Promise<readonly Movimiento[]> {
  return (await repoFidelidad.leerMovimientos(tx, organizacionId, [tarjetaId])).map(comoMovimiento);
}

export async function tomarTarjeta(
  { tx, ambito, ahora }: QuienMueve,
  tarjetaId: string,
  sucursalId: string,
): Promise<EnLaMano> {
  const { organizacionId } = ambito;
  const { programa } = await leerPrograma(tx, organizacionId);
  if (!programa.encendido) throw noSuma('apagado');
  const tarjeta = await repoFidelidad.apartarTarjeta(tx, organizacionId, tarjetaId);
  if (tarjeta === null) throw noSuma('sin-tarjeta');
  const movimientos = await movimientosDe(tx, organizacionId, tarjetaId);
  const { hoy } = await leerAjustes(tx, organizacionId, ahora);
  const nulos = anulados(movimientos);
  return {
    programa,
    tarjeta,
    movimientos,
    deHoy: movimientos.filter((uno) => uno.dia === hoy && !nulos.has(uno.id)),
    foto: foto(programa, movimientos, ahora.getTime()),
    donde: { tarjetaId, sucursalId, hoy },
  };
}

type ComoFue = Partial<Pick<repoFidelidad.DondeSeAnota, 'como' | 'motivo' | 'autorizaId' | 'empleadoId'>>;
type Nuevo = PorEscribir & { readonly id?: string };

/** Escribe juntos esos movimientos y contesta sus ids. El primero le da nombre al grupo. */
export async function escribir(
  { tx, ambito, ahora }: QuienMueve,
  { hoy, ...donde }: Donde,
  nuevos: readonly Nuevo[],
  fue: ComoFue = {},
): Promise<readonly string[]> {
  const conId = nuevos.map((uno) => ({ ...uno, id: uno.id ?? randomUUID() }));
  const [primero] = conId;
  if (primero === undefined) return [];
  await repoFidelidad.escribirMovimientos(
    tx,
    {
      organizacionId: ambito.organizacionId,
      ...donde,
      empleadoId: ambito.empleoId,
      autorizaId: null,
      como: null,
      motivo: null,
      ...fue,
      dia: hoy,
      ahora,
    },
    conId.map((uno) => ({
      sobre: null, cuentaId: null, consumo: null, cobrado: null, regla: null, premio: null, ...uno, grupo: primero.id,
    })),
  );
  return conId.map((uno) => uno.id);
}

/** Cómo quedó después de escribirle. */
export async function comoQueda(
  { tx, ambito, ahora }: QuienMueve,
  { programa, donde }: Pick<EnLaMano, 'programa' | 'donde'>,
): Promise<Foto> {
  return foto(programa, await movimientosDe(tx, ambito.organizacionId, donde.tarjetaId), ahora.getTime());
}

/** Suma `base` con lo que eso provoca: lo que ya había vencido, los premios que gana y empezar otra tarjeta. */
export async function subir(
  ctx: QuienMueve,
  mano: Pick<EnLaMano, 'programa' | 'movimientos' | 'donde'>,
  base: PorEscribir,
  fue: ComoFue,
): Promise<MovimientoDeTarjeta> {
  const { programa, movimientos, donde } = mano;
  const { vencido, nuevo, gana, llena } = alSumar(programa, movimientos, ctx.ahora.getTime(), base);
  // Venció solo: no lo hizo nadie.
  if (vencido !== null) await escribir(ctx, donde, [vencido], { empleadoId: null });
  const { de } = base;
  const ganados = gana.map((premio) => ({ id: randomUUID(), que: 'gana' as const, de, cuanto: 0, premio }));
  const lleno: readonly Nuevo[] =
    llena === null ? [] : [{ que: 'llena', de, cuanto: -llena, sobre: ganados.at(-1)?.id ?? null }];
  const [movimiento = ''] = await escribir(ctx, donde, [nuevo, ...ganados, ...lleno], fue);
  const { saldo } = await comoQueda(ctx, mano);
  return { movimiento, cuanto: base.cuanto, saldo, gano: gana.map(aLaVista) };
}

/**
 * Aparta la tarjeta que diga `donde`, aunque ya no esté, y contesta lo que dijo. Si mientras la esperaba la unieron con
 * otra, lo suyo ya está en ésa: se pregunta otra vez y se aparta la que es.
 */
export async function apartarDonde<T extends { readonly tarjetaId: string }>(
  { tx, ambito }: QuienMueve,
  donde: () => Promise<T | null>,
): Promise<T | null> {
  let dice = await donde();
  for (let apartada = ''; dice !== null && dice.tarjetaId !== apartada; dice = await donde()) {
    apartada = dice.tarjetaId;
    await repoFidelidad.apartarAunqueNoEste(tx, ambito.organizacionId, apartada);
  }
  return dice;
}

/** Escribe lo contrario de un grupo, y lo que usó (la cuenta, el premio) se puede volver a usar. `cuentaId`: si fue en otra. */
export async function revertir(
  ctx: QuienMueve,
  donde: Donde,
  movimientos: readonly Movimiento[],
  grupo: string,
  que: 'regresa' | 'deshace',
  { autorizaId = null, cuentaId = null }: { readonly autorizaId?: string | null; readonly cuentaId?: string | null } = {},
): Promise<string> {
  const contrarios = alReves(movimientos, grupo, que).map((uno) => (cuentaId === null ? uno : { ...uno, cuentaId }));
  const [primero = ''] = await escribir(ctx, donde, contrarios, { autorizaId });
  const { organizacionId } = ctx.ambito;
  await repoFidelidad.soltar(ctx.tx, organizacionId, contrarios.flatMap(({ sobre }) => sobre ?? []));
  return primero;
}
