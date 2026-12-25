import type { CodigoDeMesa, DisenoDeCodigo } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { COMO_SE_LLAMA } from './portal.ts';

/** Los códigos de las mesas de una sucursal, y qué se ha impreso. */

export interface Donde {
  readonly organizacionId: string;
  readonly sucursalId: string;
}

export interface CodigosLeidos {
  readonly mesas: readonly CodigoDeMesa[];
  readonly disenoImpreso: DisenoDeCodigo | null;
}

export async function leerCodigos(
  tx: Transaccion,
  { organizacionId, sucursalId }: Donde,
): Promise<CodigosLeidos> {
  const { rows: mesas } = await sql<CodigoDeMesa>`
    select m.id as "mesaId", m.numero, ${COMO_SE_LLAMA} as nombre, coalesce(m.qr_token, '') as llave,
           m.qr_activa as abre,
           (select json_build_object('llave', i.llave, 'nombre', i.nombre, 'cuando',
                     to_char(t.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
              from codigos_impresos i join codigos_tandas t on t.id = i.tanda_id
             where i.mesa_id = m.id and t.anulada_en is null
             order by t.created_at desc limit 1) as impreso
      from mesas m
     where m.organizacion_id = ${organizacionId} and m.sucursal_id = ${sucursalId} and m.activa
     order by m.numero
  `.execute(tx);
  const ultima = await tx
    .selectFrom('codigos_tandas')
    .select('diseno')
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('anulada_en', 'is', null)
    .orderBy('created_at', 'desc')
    .limit(1)
    .executeTakeFirst();
  return { mesas, disenoImpreso: (ultima?.diseno ?? null) as DisenoDeCodigo | null };
}

/** Otra llave para esa mesa, si la suya sigue siendo la que se vio. La de antes deja de abrir. */
export async function cambiarLlave(
  tx: Transaccion,
  organizacionId: string,
  mesaId: string,
  llave: string,
): Promise<boolean> {
  const { numAffectedRows } = await sql`
    update mesas
       set qr_anterior = qr_token, qr_cambiada_en = now(), qr_token = default, qr_activa = true
     where id = ${mesaId} and organizacion_id = ${organizacionId} and coalesce(qr_token, '') = ${llave}
  `.execute(tx);
  return numAffectedRows === 1n;
}

/** Vuelve la de antes, mientras nadie tenga la nueva: ni en un papel ni en un teléfono. */
export async function regresarLlave(
  tx: Transaccion,
  organizacionId: string,
  mesaId: string,
  llave: string,
): Promise<boolean> {
  const { numAffectedRows } = await sql`
    update mesas m
       set qr_token = m.qr_anterior, qr_anterior = null, qr_cambiada_en = null
     where m.id = ${mesaId} and m.organizacion_id = ${organizacionId}
       and m.qr_token = ${llave} and m.qr_anterior is not null
       and not exists (select 1 from codigos_impresos i join codigos_tandas t on t.id = i.tanda_id
                        where i.mesa_id = m.id and i.llave = m.qr_token and t.anulada_en is null)
       and not exists (select 1 from portal_lugares g join portal_visitas v on v.id = g.visita_id
                        where v.mesa_id = coalesce(m.unida_a_mesa_id, m.id) and g.created_at > m.qr_cambiada_en)
  `.execute(tx);
  return numAffectedRows === 1n;
}

export interface Papel {
  readonly mesaId: string;
  readonly llave: string;
  readonly nombre: string;
}

/** Lo que salió de la impresora. Nula si algún papel no es de una mesa de esa sucursal. */
export async function anotarTanda(
  tx: Transaccion,
  { organizacionId, sucursalId }: Donde,
  empleadoId: string,
  papeles: readonly Papel[],
  diseno: DisenoDeCodigo,
): Promise<string | null> {
  const { id } = await tx
    .insertInto('codigos_tandas')
    .values({
      organizacion_id: organizacionId,
      sucursal_id: sucursalId,
      empleado_id: empleadoId,
      diseno: JSON.stringify(diseno),
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  const { numAffectedRows } = await sql`
    insert into codigos_impresos (tanda_id, organizacion_id, mesa_id, llave, nombre)
    select ${id}, m.organizacion_id, m.id, p.llave, p.nombre
      from json_to_recordset(${JSON.stringify(papeles)}::json) p ("mesaId" uuid, llave text, nombre text)
      join mesas m on m.id = p."mesaId"
     where m.organizacion_id = ${organizacionId} and m.sucursal_id = ${sucursalId}
  `.execute(tx);
  return numAffectedRows === BigInt(papeles.length) ? id : null;
}

/** Al final no salieron: vale lo que estaba impreso antes. */
export async function anularTanda(
  tx: Transaccion,
  { organizacionId, sucursalId }: Donde,
  tandaId: string,
  ahora: Date,
): Promise<boolean> {
  const { numUpdatedRows } = await tx
    .updateTable('codigos_tandas')
    .set({ anulada_en: ahora })
    .where('id', '=', tandaId)
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('anulada_en', 'is', null)
    .executeTakeFirst();
  return numUpdatedRows === 1n;
}
