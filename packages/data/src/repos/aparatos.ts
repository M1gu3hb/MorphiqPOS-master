import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Los aparatos de una sucursal. Con qué cookie se reconocen y cómo se dan de alta está en `identidad.ts`. */

export interface AparatoGuardado {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: string | null;
  readonly sistema: string | null;
  /** Como lo contó él. Se lee con cuidado. */
  readonly conectado: unknown;
  readonly sinMandar: number;
  /** La caja que le toca. */
  readonly lugar: number | null;
  readonly visto: Date;
  readonly pruebaDe: string | null;
  readonly pruebaPedidaEn: Date | null;
  readonly personaId: string | null;
  readonly persona: string | null;
  readonly version: number;
}

/** Los que siguen dados de alta, con quién está abierto cada uno. */
export async function leerAparatos(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  ahora: Date,
): Promise<readonly AparatoGuardado[]> {
  const { rows } = await sql<AparatoGuardado>`
    select t.id, t.nombre, t.tipo, t.sistema, t.conectado, t.sin_mandar as "sinMandar", t.lugar_de_caja as lugar,
           coalesce(t.ultima_actividad, t.enrolada_en) as visto,
           t.prueba_de as "pruebaDe", t.prueba_pedida_en as "pruebaPedidaEn", t.version,
           q.id as "personaId", q.nombre as persona
      from terminales t
      left join lateral (
        select e.id, p.nombre
          from sesiones s join empleos e on e.id = s.empleo_id and e.activo join personas p on p.id = e.persona_id
         where s.terminal_id = t.id and s.organizacion_id = t.organizacion_id
           and s.revocada_en is null and s.expira_en > ${ahora}
         order by s.creada_en desc limit 1
      ) q on true
     where t.organizacion_id = ${organizacionId} and t.sucursal_id = ${sucursalId}
       and t.activa and t.enrolada_en is not null
     order by q.id is null, visto desc, t.id
  `.execute(tx);
  return rows;
}

export type AparatoApartado = Pick<AparatoGuardado, 'id' | 'nombre' | 'tipo' | 'lugar' | 'conectado' | 'version'>;

/** Lo aparta. Nulo si ya no está dado de alta en esa sucursal. */
export async function apartarAparato(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  id: string,
): Promise<AparatoApartado | null> {
  const fila = await tx
    .selectFrom('terminales')
    .select(['id', 'nombre', 'tipo', 'lugar_de_caja as lugar', 'conectado', 'version'])
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('id', '=', id)
    .where('activa', '=', true)
    .where('enrolada_en', 'is not', null)
    .forUpdate()
    .executeTakeFirst();
  return fila ?? null;
}

/** Cambia lo que alguien decide de un aparato. */
export async function cambiarAparato(
  tx: Transaccion,
  organizacionId: string,
  id: string,
  cambio: { readonly nombre?: string; readonly lugar_de_caja?: number | null },
): Promise<void> {
  await tx
    .updateTable('terminales')
    .set((eb) => ({ ...cambio, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .execute();
}

/** Una caja le toca a uno solo: se le quita a quien la tenía. */
export async function soltarLugarDeCaja(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  lugar: number,
): Promise<void> {
  await tx
    .updateTable('terminales')
    .set((eb) => ({ lugar_de_caja: null, version: eb('version', '+', 1) }))
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('lugar_de_caja', '=', lugar)
    .execute();
}

/** Su llave deja de valer y ya no sale en la lista. Lo que se hizo desde él se queda con su nombre. */
export async function olvidarAparato(tx: Transaccion, organizacionId: string, id: string): Promise<void> {
  await tx
    .updateTable('terminales')
    .set((eb) => ({
      activa: false,
      device_token_hash: null,
      lugar_de_caja: null,
      prueba_de: null,
      prueba_pedida_en: null,
      version: eb('version', '+', 1),
    }))
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', id)
    .execute();
}

/** Los que se ponen nombre solos van en fila: dos tabletas de la misma persona, abiertas a la vez, escogerían el mismo. */
export async function formarParaNombre(tx: Transaccion, sucursalId: string): Promise<void> {
  await sql`
    select pg_advisory_xact_lock(hashtext('morphiqpos.aparatos.nombre'), hashtext(${sucursalId}))
  `.execute(tx);
}

/** Quién más se llama así en la sucursal. La base no deja dos iguales, aunque una ya esté olvidada. */
export async function elQueSeLlama(
  tx: Transaccion,
  sucursalId: string,
  nombre: string,
  menos: string,
): Promise<{ readonly id: string; readonly activa: boolean } | null> {
  const fila = await tx
    .selectFrom('terminales')
    .select(['id', 'activa'])
    .where('sucursal_id', '=', sucursalId)
    .where(sql`lower(nombre)`, '=', sql`lower(${nombre})`)
    .where('id', '!=', menos)
    .executeTakeFirst();
  return fila ?? null;
}

/** «Barra (de antes, 24-12-2026 21:40)»: uno olvidado suelta su nombre cuando otro lo quiere. */
export async function soltarNombre(tx: Transaccion, id: string, ahora: Date): Promise<void> {
  await sql`
    update terminales t
       set nombre = t.nombre || ' (de antes, ' || to_char(${ahora}::timestamptz at time zone o.zona_horaria, 'DD-MM-YYYY HH24:MI') || ')'
      from organizaciones o
     where t.id = ${id} and o.id = t.organizacion_id and not t.activa
  `.execute(tx);
}

export interface LoQueCuenta {
  readonly tipo: string;
  readonly sistema: string;
  /** JSON. */
  readonly conectado: string;
  readonly sinMandar: number;
  /** Cambia si todavía se llamaba como se le puso solo. */
  readonly nombre: string;
}

/** Lo que el aparato dice de sí mismo. No cambia su versión: nadie más lo edita. */
export async function anotarLoSuyo(tx: Transaccion, id: string, cuenta: LoQueCuenta, contesto: boolean): Promise<void> {
  await tx
    .updateTable('terminales')
    .set({
      tipo: cuenta.tipo,
      sistema: cuenta.sistema,
      conectado: sql`${cuenta.conectado}::jsonb`,
      sin_mandar: cuenta.sinMandar,
      nombre: cuenta.nombre,
      ...(contesto && { prueba_de: null, prueba_pedida_en: null }),
    })
    .where('id', '=', id)
    .execute();
}

/** Le deja encargada una prueba. La que tuviera sin contestar se cambia por ésta. */
export async function pedirPrueba(tx: Transaccion, id: string, que: string, ahora: Date): Promise<void> {
  await tx.updateTable('terminales').set({ prueba_de: que, prueba_pedida_en: ahora }).where('id', '=', id).execute();
}

/** Lo que un aparato pregunta de sí mismo. */
export async function leerMiAparato(
  tx: Transaccion,
  id: string,
): Promise<Pick<AparatoGuardado, 'nombre' | 'pruebaDe' | 'pruebaPedidaEn'> | null> {
  const fila = await tx
    .selectFrom('terminales')
    .select(['nombre', 'prueba_de as pruebaDe', 'prueba_pedida_en as pruebaPedidaEn'])
    .where('id', '=', id)
    .executeTakeFirst();
  return fila ?? null;
}

/** La caja que le toca a un aparato, si le toca una. */
export async function lugarDelAparato(tx: Transaccion, id: string): Promise<number | null> {
  const fila = await tx.selectFrom('terminales').select('lugar_de_caja').where('id', '=', id).executeTakeFirst();
  return fila?.lugar_de_caja ?? null;
}
