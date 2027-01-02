import { repoExpo, type Transaccion } from '@morphiqpos/data';
import { atiendeElPiso, esDeGerencia } from '@morphiqpos/domain';
import { puedeMoverLaCocina } from '@morphiqpos/domain/cocina';

import type { Azar } from './azar.ts';

export type Persona = repoExpo.DelEquipo;

/** Quién hace cada cosa. Son personas del propio negocio: lo inventado queda a su nombre, como todo. */
export interface Quienes {
  readonly todos: ReadonlyMap<string, Persona>;
  readonly piso: readonly Persona[];
  readonly cocina: readonly Persona[];
  readonly caja: readonly Persona[];
  readonly gerencia: readonly Persona[];
}

/** `dentro`: está usando su sesión en este momento. */
type DelTurno = Persona & { readonly dentro?: boolean };

/** Los de ese puesto; si no hay, los que también lo pueden hacer. Antes, quien no esté usando su sesión. */
function losDe(equipo: readonly DelTurno[], puestos: readonly string[], puede: (rol: string) => boolean): readonly Persona[] {
  const suyos = equipo.filter(({ rol }) => puestos.includes(rol));
  const pueden = suyos.length > 0 ? suyos : equipo.filter(({ rol }) => puede(rol));
  const fuera = pueden.filter(({ dentro }) => dentro !== true);
  return fuera.length > 0 ? fuera : pueden;
}

/** Nulo si al negocio le falta quien atienda, cocine, cobre o autorice. */
export async function quienesTrabajan(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  ahora: Date,
): Promise<Quienes | null> {
  return repartir(await repoExpo.equipo(tx, organizacionId, sucursalId, ahora));
}

/** Lo mismo, con el equipo ya leído. */
export function repartir(equipo: readonly DelTurno[]): Quienes | null {
  const quienes = {
    todos: new Map(equipo.map((persona) => [persona.empleoId, persona])),
    piso: losDe(equipo, ['mesero'], atiendeElPiso),
    cocina: losDe(equipo, ['cocina'], puedeMoverLaCocina),
    caja: losDe(equipo, ['cajero'], (rol) => rol === 'cajero' || esDeGerencia(rol)),
    gerencia: losDe(equipo, ['gerente'], esDeGerencia),
  };
  const { piso, cocina, caja, gerencia } = quienes;
  return [piso, cocina, caja, gerencia].some((grupo) => grupo.length === 0) ? null : quienes;
}

/** Quien atiende esa mesa: si es de alguien siempre, esa persona. */
export function quienAtiende({ piso, todos }: Quienes, azar: Azar, deFijoId: string | null): Persona {
  const deFijo = deFijoId === null ? undefined : todos.get(deFijoId);
  return deFijo !== undefined && atiendeElPiso(deFijo.rol) ? deFijo : azar.elige(piso);
}
