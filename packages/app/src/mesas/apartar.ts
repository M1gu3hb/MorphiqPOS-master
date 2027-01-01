import { CODIGOS_ERROR, ErrorDominio, type Ambito } from '@morphiqpos/contracts';
import { repoCuentas, repoSala, type Transaccion } from '@morphiqpos/data';
import type { MesaDeSala } from '@morphiqpos/domain/sala';

import { leerAjustes, type Ajustes } from '../ajustes.ts';
import type { ContextoComando } from '../definicion.ts';
import { Cruce } from '../fallos.ts';

/**
 * El orden de los candados, siempre el mismo para que dos acciones nunca se esperen entre sí:
 * sucursal → cuentas → mesas → caja → folios; y dentro de cada uno, por id.
 *
 * La cuenta es la raíz: sus renglones, su cocina, sus partes y sus pagos sólo se tocan con ella apartada.
 */
export type Contexto = ContextoComando<Transaccion>;

/** Lo que necesita el servicio de una mesa. Sin empleado, lo pidió la mesa desde su teléfono. */
export interface EnServicio {
  readonly tx: Transaccion;
  readonly ahora: Date;
  readonly ambito: Pick<Ambito, 'organizacionId'> & { readonly empleoId: string | null };
}

export interface Apartado {
  /** Las pedidas y las de sus grupos. */
  readonly mesas: readonly repoSala.MesaApartada[];
  readonly cuentas: readonly repoCuentas.CuentaApartada[];
  readonly ajustes: Ajustes;
}

export const mesaMovida = () => new Cruce('Alguien más movió esa mesa. Vuelve a intentarlo.');

const retrato = (mesas: readonly repoSala.MesaApartada[]): string =>
  JSON.stringify(mesas.map(({ id, cuentaId, unidaA }) => [id, cuentaId, unidaA]));

/** Aparta unas mesas con sus grupos y sus cuentas. */
export async function apartarMesas(ctx: EnServicio, mesaIds: readonly string[]): Promise<Apartado> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const ajustes = await leerAjustes(tx, organizacionId, ahora);
  const leer = () => repoSala.leerMesas(tx, organizacionId, mesaIds, ajustes.hoy);

  // Para saber qué cuentas apartar primero hay que ver las mesas, y verlas no las aparta.
  const vistas = await leer();
  if (mesaIds.some((id) => !vistas.some((mesa) => mesa.id === id))) throw mesaNoEncontrada();
  const cuentas = await repoCuentas.apartarCuentas(
    tx,
    organizacionId,
    vistas.flatMap(({ cuentaId }) => cuentaId ?? []),
  );
  await repoSala.bloquearMesas(
    tx,
    organizacionId,
    vistas.map((mesa) => mesa.id),
  );
  const mesas = await leer();
  if (retrato(mesas) !== retrato(vistas)) throw mesaMovida();
  return { mesas, cuentas, ajustes };
}

export interface CuentaConSusMesas {
  readonly cuenta: repoCuentas.CuentaApartada;
  /** Vacía si la cuenta ya se cobró. */
  readonly mesas: readonly repoSala.MesaApartada[];
  readonly ajustes: Ajustes;
}

/** Aparta una cuenta y las mesas donde está. */
export async function apartarCuenta(ctx: EnServicio, cuentaId: string): Promise<CuentaConSusMesas> {
  const [apartada] = await apartarVariasCuentas(ctx, [cuentaId]);
  if (apartada === undefined) throw cuentaNoEncontrada();
  return apartada;
}

/** Aparta varias cuentas y las mesas donde están, siempre en el mismo orden. En orden de id. */
export async function apartarVariasCuentas(
  ctx: EnServicio,
  cuentaIds: readonly string[],
): Promise<readonly CuentaConSusMesas[]> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const cuentas = await repoCuentas.apartarCuentas(tx, organizacionId, cuentaIds);
  if (cuentas.length < new Set(cuentaIds).size) throw cuentaNoEncontrada();
  const ajustes = await leerAjustes(tx, organizacionId, ahora);
  // Con la cuenta apartada, nadie más mueve sus mesas.
  const suyas = new Map<string, readonly string[]>();
  for (const { id } of cuentas) {
    suyas.set(id, await repoSala.mesasDeLaCuenta(tx, organizacionId, id));
  }
  const ids = [...suyas.values()].flat();
  if (ids.length > 0) await repoSala.bloquearMesas(tx, organizacionId, ids);
  const mesas = await repoSala.leerMesas(tx, organizacionId, ids, ajustes.hoy);
  return cuentas.map((cuenta) => ({
    cuenta,
    ajustes,
    mesas: mesas.filter(({ id }) => suyas.get(cuenta.id)?.includes(id)),
  }));
}

/** La mesa como la entienden las reglas de la sala. */
export function comoDeSala(mesa: repoSala.MesaApartada): MesaDeSala {
  return { ...mesa, fuera: mesa.fuera?.motivo ?? null };
}

export function quien<C extends EnServicio>(ctx: C) {
  const { organizacionId, empleoId } = ctx.ambito;
  return { organizacionId, empleadoId: empleoId as C['ambito']['empleoId'], ahora: ctx.ahora };
}

/** La mesa que manda en un grupo: la que tiene la cuenta. Sola, ella misma. */
export function principalDe(
  mesas: readonly repoSala.MesaApartada[],
  mesaId: string,
): repoSala.MesaApartada {
  const suya = mesas.find((mesa) => mesa.id === mesaId);
  const principal = mesas.find((mesa) => mesa.id === (suya?.unidaA ?? mesaId));
  if (principal === undefined) throw mesaNoEncontrada();
  return principal;
}

/** El grupo completo de una principal, con ella. */
export function grupoDe(
  mesas: readonly repoSala.MesaApartada[],
  principal: repoSala.MesaApartada,
): readonly repoSala.MesaApartada[] {
  return mesas.filter((mesa) => mesa.id === principal.id || mesa.unidaA === principal.id);
}

export const mesaNoEncontrada = () =>
  new ErrorDominio(CODIGOS_ERROR.MESA_NO_ENCONTRADA, 'Esa mesa ya no está en el salón.');
export const cuentaNoEncontrada = () =>
  new ErrorDominio(CODIGOS_ERROR.ORDEN_NO_ENCONTRADA, 'Esa cuenta ya no existe.');
