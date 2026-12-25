import type { TelefonoDeCocina } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Los teléfonos que hacen de pantalla de una estación. De sus llaves sólo se guarda la huella. */

const EN_ISO = (columna: string) =>
  sql.raw(`to_char(${columna} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`);

export interface CodigoNuevo {
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly estacionId: string;
  readonly huella: string;
  readonly venceEn: Date;
  readonly empleadoId: string;
  readonly ahora: Date;
}

/** Guarda un código por usar, y tira los que nadie usó. */
export async function guardarCodigo(tx: Transaccion, nuevo: CodigoNuevo): Promise<string> {
  await tx
    .deleteFrom('telefonos_de_cocina')
    .where('organizacion_id', '=', nuevo.organizacionId)
    .where('conectado_en', 'is', null)
    .where('codigo_vence_en', '<', nuevo.ahora)
    .execute();
  const { id } = await tx
    .insertInto('telefonos_de_cocina')
    .values({
      organizacion_id: nuevo.organizacionId,
      sucursal_id: nuevo.sucursalId,
      estacion_id: nuevo.estacionId,
      codigo_huella: nuevo.huella,
      codigo_vence_en: nuevo.venceEn,
      empleado_conecto_id: nuevo.empleadoId,
      created_at: nuevo.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export interface Telefono {
  readonly id: string;
  readonly sucursalId: string;
  readonly estacion: { readonly id: string; readonly nombre: string; readonly color: string; readonly general: boolean };
}

/** Cambia un código por la llave del teléfono. Nulo: ya se usó, venció o no es de este negocio. */
export async function conectar(
  tx: Transaccion,
  organizacionId: string,
  codigoHuella: string,
  {
    llaveHuella,
    aparato,
    dia,
    ahora,
  }: {
    readonly llaveHuella: string;
    readonly aparato: string;
    readonly dia: string;
    readonly ahora: Date;
  },
): Promise<Telefono | null> {
  await sql`
    update telefonos_de_cocina
       set llave_huella = ${llaveHuella}, aparato = ${aparato}, dia = ${dia}::date,
           conectado_en = ${ahora}, visto_en = ${ahora}
     where organizacion_id = ${organizacionId} and codigo_huella = ${codigoHuella}
       and conectado_en is null and desconectado_en is null and codigo_vence_en > ${ahora}
  `.execute(tx);
  return leerTelefono(tx, organizacionId, llaveHuella, dia);
}

/** De quién es esa llave. Nulo: no es de nadie, se desconectó o es de otro día. */
export async function leerTelefono(
  tx: Transaccion,
  organizacionId: string,
  llaveHuella: string,
  dia: string,
): Promise<Telefono | null> {
  const { rows } = await sql<Telefono>`
    select t.id, t.sucursal_id as "sucursalId",
           json_build_object('id', e.id, 'nombre', e.nombre, 'color', e.color, 'general', e.es_general) as estacion
      from telefonos_de_cocina t
      join estaciones_preparacion e on e.id = t.estacion_id
      join sucursales s on s.id = t.sucursal_id
     where t.organizacion_id = ${organizacionId} and t.llave_huella = ${llaveHuella}
       and t.dia = ${dia}::date and t.desconectado_en is null and s.activa
  `.execute(tx);
  return rows[0] ?? null;
}

/** Que se le vio, una vez por minuto cuando mucho: su pantalla pregunta cada tres segundos. */
export async function anotarQueSigue(tx: Transaccion, telefonoId: string, ahora: Date): Promise<void> {
  await sql`
    update telefonos_de_cocina set visto_en = ${ahora}
     where id = ${telefonoId} and visto_en < ${ahora}::timestamptz - interval '1 minute'
  `.execute(tx);
}

/** Falso si ese toque ya se había contado. */
export async function anotarIntento(tx: Transaccion, telefonoId: string, intento: string): Promise<boolean> {
  const { numInsertedOrUpdatedRows } = await tx
    .insertInto('telefonos_de_cocina_intentos')
    .values({ telefono_id: telefonoId, intento })
    .onConflict((oc) => oc.doNothing())
    .executeTakeFirstOrThrow();
  return numInsertedOrUpdatedRows === 1n;
}

/** Los de hoy en una sucursal. */
export async function leerConectados(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  dia: string,
): Promise<readonly TelefonoDeCocina[]> {
  const { rows } = await sql<TelefonoDeCocina>`
    select id, estacion_id as "estacionId", aparato,
           ${EN_ISO('conectado_en')} as desde, ${EN_ISO('visto_en')} as visto
      from telefonos_de_cocina
     where organizacion_id = ${organizacionId} and sucursal_id = ${sucursalId}
       and dia = ${dia}::date and desconectado_en is null
     order by conectado_en, id
  `.execute(tx);
  return rows;
}

/** Lo desconecta. Repetirlo no cambia la hora. */
export async function desconectar(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  telefonoId: string,
  ahora: Date,
): Promise<void> {
  await sql`
    update telefonos_de_cocina set desconectado_en = coalesce(desconectado_en, ${ahora})
     where organizacion_id = ${organizacionId} and sucursal_id = ${sucursalId} and id = ${telefonoId}
  `.execute(tx);
}

export async function estacionDelTelefono(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  telefonoId: string,
): Promise<string | null> {
  const fila = await tx
    .selectFrom('telefonos_de_cocina')
    .select('estacion_id')
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .where('id', '=', telefonoId)
    .executeTakeFirst();
  return fila?.estacion_id ?? null;
}

/** La estación fija de quien cocina. Nula: las ve todas. */
export async function estacionDeQuienCocina(
  tx: Transaccion,
  organizacionId: string,
  empleadoId: string,
): Promise<string | null> {
  const fila = await tx
    .selectFrom('empleos')
    .select(['estacion_preparacion_id', 've_todas_las_estaciones'])
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', empleadoId)
    .executeTakeFirst();
  return fila === undefined || fila.ve_todas_las_estaciones ? null : fila.estacion_preparacion_id;
}
