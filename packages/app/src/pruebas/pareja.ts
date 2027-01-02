import { randomUUID } from 'node:crypto';

import type { SesionEnPantalla } from '@morphiqpos/contracts';
import { obtenerDb, repoIgualar } from '@morphiqpos/data';
import { sql } from 'kysely';
import { expect } from 'vitest';

import type { Entorno } from '../entorno.ts';
import { crearPuerta } from '../http/puerta.ts';
import { asignarPin } from '../identidad/asignar-pin.ts';
import { RUTAS } from '../rutas.ts';
import { demostracionDePrueba, type DemostracionDePrueba } from './demostracion.ts';
import { entornoDe, navegadorEn } from './navegador.ts';

/** Los dos negocios de la demostración por la puerta de verdad: aparatos que entran con su PIN y pasan de un lado al otro. */

export const PIN = { dueno: '6293', mesero: '7418', nuevo: '3850' } as const;

export type Aparato = ReturnType<typeof navegadorEn>;
export interface Escena {
  readonly d: DemostracionDePrueba;
  readonly entorno: Entorno;
  /** El mismo dato en el otro negocio. */
  readonly hermano: (id: string) => string;
  /** Ya adentro, en el que se mueve solo. */
  readonly aparato: Aparato;
  /** Uno que todavía no entra. */
  otro(): Aparato;
}

export async function escena(rol: 'dueno' | 'mesero' = 'dueno', { recetas = true }: { readonly recetas?: boolean } = {}): Promise<Escena> {
  const d = await demostracionDePrueba({ recetas });
  const { organizacionId, slug } = d.viva;
  const entorno: Entorno = { ...entornoDe(slug), clavePines: Buffer.alloc(32, 7) };
  for (const cual of ['dueno', 'mesero'] as const) {
    await asignarPin({ organizacionId, identidadId: d.viva.ambito(cual).identidadId, pin: PIN[cual] }, entorno.pimienta);
  }
  const otro = () => navegadorEn(crearPuerta(RUTAS, () => entorno), randomUUID());
  const aparato = otro();
  expect((await aparato.entrar(PIN[rol])).estado).toBe(200);
  return { d, entorno, aparato, otro, hermano: repoIgualar.hermanoEn(organizacionId, d.manoId) };
}

export const cambiar = (de: Aparato, a: 'viva' | 'mano') => de.pedir('demostracion-cambiar', { a }, randomUUID());
export const datosDe = <T>({ cuerpo }: { readonly cuerpo: unknown }): T => (cuerpo as { readonly datos: T }).datos;
export const dondeEsta = async (quien: Aparato) => datosDe<SesionEnPantalla>(await quien.pedir('sesion'));
export const cuantas = async (organizacionId: string): Promise<number> => {
  const { rows } = await sql<{ n: number }>`select count(*)::int as n from ordenes where organizacion_id = ${organizacionId}`.execute(obtenerDb());
  return rows[0]?.n ?? 0;
};
