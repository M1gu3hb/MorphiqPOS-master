import { sql, type Kysely } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Esquema } from '../esquema.ts';
import { leerMarca } from './demostracion.ts';
import { hayDemostracion } from './hay-demostracion.ts';
import { crearAparato, laPersonaCon, tocarAparato, type DuenoDelPin } from './identidad.ts';
import { hermanoEn } from './igualar.ts';
import { revocarLasDe } from './sesion.ts';

/**
 * Lo que un aparato y una persona necesitan para pasar de un negocio de demostración a su pareja sin volver a entrar.
 *
 * El PIN de cada quien vive en un solo lado, en el último donde se lo pusieron, y vale en los dos. En un negocio de verdad
 * nada de esto encuentra pareja y contesta que no.
 */

/** Quien tiene ese PIN en la pareja, ya como la persona de aquí. Si aquí tiene el suyo, el de allá no vale: sería el de antes. */
export async function duenoDelPinDeAlla(
  db: Kysely<Esquema>,
  organizacionId: string,
  huellaEn: (organizacionId: string) => string,
  ahora: Date,
): Promise<DuenoDelPin | null> {
  const marca = await leerMarca(db, organizacionId);
  if (marca === null) return null;
  const { parejaId } = marca;
  const { rows } = await sql<{ identidadId: string }>`
    select c.identidad_id as "identidadId" from credenciales_pin c
      join identidades i on i.id = c.identidad_id join personas p on p.id = i.persona_id
     where c.huella = ${huellaEn(parejaId)} and c.huella_de = c.pin_hash and p.organizacion_id = ${parejaId}
  `.execute(db);
  const [alla] = rows;
  if (alla === undefined) return null;
  const identidadId = hermanoEn(organizacionId, parejaId)(alla.identidadId);
  return laPersonaCon(
    db,
    sql`c.identidad_id = ${alla.identidadId} and i.id = ${identidadId} and o.id = ${organizacionId}
        and not exists (select 1 from credenciales_pin suya where suya.identidad_id = i.id)`,
    ahora,
  );
}

/** De éstas, las que tienen su PIN en la pareja. */
export async function conPinAlla(tx: Transaccion, organizacionId: string, identidades: readonly string[]): Promise<ReadonlySet<string>> {
  const marca = identidades.length === 0 ? null : await leerMarca(tx, organizacionId);
  if (marca === null) return new Set();
  const hermano = hermanoEn(organizacionId, marca.parejaId);
  const filas = await tx
    .selectFrom('credenciales_pin')
    .select('identidad_id')
    .where('identidad_id', 'in', identidades.map(hermano))
    .whereRef('huella_de', '=', 'pin_hash')
    .execute();
  return new Set(filas.map(({ identidad_id: id }) => hermano(id)));
}

export interface LaMisma {
  readonly organizacionId: string;
  readonly identidadId: string;
}

/** La misma persona en la pareja, o nulo en un negocio de verdad. */
export async function laMismaAlla(tx: Transaccion, organizacionId: string, identidadId: string): Promise<LaMisma | null> {
  const marca = await leerMarca(tx, organizacionId);
  return marca && { organizacionId: marca.parejaId, identidadId: hermanoEn(organizacionId, marca.parejaId)(identidadId) };
}

/**
 * En cuál de los dos se guarda su PIN: en el que se mueve solo, se ponga donde se ponga, porque es el que sigue abierto si se
 * le quita la marca. A quien sólo está en el quieto, ahí.
 */
export async function dondeVaSuPin(tx: Transaccion, aqui: LaMisma, alla: LaMisma): Promise<LaMisma> {
  const { rows } = await sql`
    select 1 from demostracion d join personas p on p.organizacion_id = d.organizacion_id join identidades i on i.persona_id = p.id
     where d.organizacion_id = ${alla.organizacionId} and d.es_viva and i.id = ${alla.identidadId}
  `.execute(tx);
  return rows.length > 0 ? alla : aqui;
}

/** El PIN que tenía en la pareja deja de abrir: el que vale es el que le acaban de poner aquí. */
export async function quitarPin(tx: Transaccion, identidadId: string): Promise<void> {
  await tx.deleteFrom('credenciales_pin').where('identidad_id', '=', identidadId).execute();
}

/**
 * Darse de baja, cambiar de puesto o de PIN vale en los dos negocios, en ese momento: allá se le cierra lo que tenga abierto y
 * queda con el mismo puesto. Si no, quien se fue seguiría dentro del otro, y al cambiar de lado regresaría a éste.
 */
export async function tambienAlla(tx: Transaccion, organizacionId: string, empleoId: string, ahora: Date): Promise<void> {
  const marca = await leerMarca(tx, organizacionId);
  if (marca === null) return;
  const { parejaId } = marca;
  const suyo = hermanoEn(organizacionId, parejaId)(empleoId);
  await sql`
    update empleos alla set activo = aqui.activo, rol = aqui.rol, vigente_hasta = aqui.vigente_hasta from empleos aqui
     where aqui.id = ${empleoId} and aqui.organizacion_id = ${organizacionId} and alla.id = ${suyo} and alla.organizacion_id = ${parejaId}
       and (alla.activo, alla.rol, alla.vigente_hasta) is distinct from (aqui.activo, aqui.rol, aqui.vigente_hasta)
  `.execute(tx);
  await revocarLasDe(tx, parejaId, suyo, ahora);
}

/** Después de igualar: quien tiene su PIN en `de` ya no usa el que tenía en `a`. */
export async function dejarUnSoloPin(tx: Transaccion, { de, a }: { readonly de: string; readonly a: string }): Promise<void> {
  const filas = await tx
    .selectFrom('credenciales_pin as c')
    .innerJoin('identidades as i', 'i.id', 'c.identidad_id')
    .innerJoin('personas as p', 'p.id', 'i.persona_id')
    .select('c.identidad_id')
    .where('p.organizacion_id', '=', de)
    .whereRef('c.huella_de', '=', 'c.pin_hash')
    .execute();
  if (filas.length === 0) return;
  const deAlla = filas.map(({ identidad_id: id }) => hermanoEn(de, a)(id));
  await tx.deleteFrom('credenciales_pin').where('identidad_id', 'in', deAlla).execute();
}

export interface AparatoConSuNegocio {
  readonly organizacionId: string;
  readonly terminalId: string;
  readonly sucursalId: string;
}

/** El aparato que trae esa cookie. Si está en los dos negocios de la demostración, donde se usó por última vez. */
export async function ultimoAparato(db: Kysely<Esquema>, organizacionId: string, tokenHash: string): Promise<AparatoConSuNegocio | null> {
  const deLaPareja = (await hayDemostracion(db))
    ? sql`or t.organizacion_id = (select d.pareja_id from demostracion d where d.organizacion_id = ${organizacionId})`
    : sql``;
  const { rows } = await sql<AparatoConSuNegocio>`
    select t.organizacion_id as "organizacionId", t.id as "terminalId", t.sucursal_id as "sucursalId" from terminales t
     where t.device_token_hash = ${tokenHash} and t.activa and t.enrolada_en is not null
       and (t.organizacion_id = ${organizacionId} ${deLaPareja})
     order by t.ultima_actividad desc nulls last limit 1
  `.execute(db);
  return rows[0] ?? null;
}

/** Ese mismo aparato en la pareja, si ya pasó por ahí. Nulo en un negocio de verdad. */
export async function aparatoDeAlla(
  tx: Transaccion,
  organizacionId: string,
  terminalId: string,
): Promise<{ readonly organizacionId: string; readonly terminalId: string } | null> {
  if (!(await hayDemostracion(tx))) return null;
  const { rows } = await sql<{ organizacionId: string; terminalId: string }>`
    select alla.organizacion_id as "organizacionId", alla.id as "terminalId"
      from terminales aqui
      join demostracion d on d.organizacion_id = aqui.organizacion_id
      join terminales alla on alla.organizacion_id = d.pareja_id and alla.device_token_hash = aqui.device_token_hash and alla.activa
     where aqui.id = ${terminalId} and aqui.organizacion_id = ${organizacionId}
  `.execute(tx);
  return rows[0] ?? null;
}

/**
 * Dónde se cuentan los PIN malos de un aparato: los de la pareja, junto con los del que se mueve solo. Si cada lado llevara su
 * cuenta, pasarse al otro daría otros tantos intentos.
 */
export async function dondeSeCuenta<Q extends { readonly organizacionId: string; readonly terminalId: string | null }>(
  db: Kysely<Esquema>,
  quien: Q,
): Promise<Q> {
  if (quien.terminalId === null || !(await hayDemostracion(db))) return quien;
  const { rows } = await sql<{ organizacionId: string; terminalId: string }>`
    select viva.organizacion_id as "organizacionId", viva.id as "terminalId"
      from demostracion d
      join terminales aqui on aqui.id = ${quien.terminalId} and aqui.organizacion_id = d.organizacion_id
      join terminales viva on viva.organizacion_id = d.pareja_id and viva.device_token_hash = aqui.device_token_hash and viva.activa
     where d.organizacion_id = ${quien.organizacionId} and not d.es_viva
  `.execute(db);
  return { ...quien, ...rows[0] };
}

/** El mismo aparato en la pareja: con su cookie de siempre, ahí también se le reconoce. */
export async function llevarAparato(
  tx: Transaccion,
  { terminalId, de, a, ahora }: { readonly terminalId: string; readonly de: string; readonly a: string; readonly ahora: Date },
): Promise<string> {
  const suyo = await tx
    .selectFrom('terminales')
    .select(['nombre', 'tipo', 'sistema', 'sucursal_id', 'device_token_hash'])
    .where('id', '=', terminalId)
    .where('organizacion_id', '=', de)
    .executeTakeFirstOrThrow();
  const { device_token_hash: tokenHash, sucursal_id: sucursalDeAca, nombre, tipo, sistema } = suyo;
  if (tokenHash === null) throw new Error('El aparato de una sesión siempre tiene su huella.');
  const ya = await tx
    .selectFrom('terminales')
    .select('id')
    .where('organizacion_id', '=', a)
    .where('device_token_hash', '=', tokenHash)
    .where('activa', '=', true)
    .where('enrolada_en', 'is not', null)
    .executeTakeFirst();
  if (ya !== undefined) {
    await tocarAparato(tx, ya.id, ahora, true);
    await enSuCaja(tx, terminalId, ya.id);
    return ya.id;
  }
  const sucursalId = hermanoEn(de, a)(sucursalDeAca);
  const nuevo = await tx
    .insertInto('terminales')
    .values({
      organizacion_id: a,
      sucursal_id: sucursalId,
      nombre,
      tipo,
      sistema,
      device_token_hash: tokenHash,
      enrolada_en: ahora,
      ultima_actividad: ahora,
    })
    .onConflict((choque) => choque.doNothing())
    .returning('id')
    .executeTakeFirst();
  // Otro aparato de allá ya se llama así: se queda con el nombre que siga.
  const id = nuevo?.id ?? (await crearAparato(tx, { organizacionId: a, sucursalId, tokenHash, ahora }));
  await enSuCaja(tx, terminalId, id);
  return id;
}

/** Atiende la misma caja que acá, si allá nadie más la tiene. */
async function enSuCaja(tx: Transaccion, deAca: string, deAlla: string): Promise<void> {
  await sql`
    update terminales t set lugar_de_caja = aca.lugar_de_caja from terminales aca
     where t.id = ${deAlla} and aca.id = ${deAca} and t.lugar_de_caja is distinct from aca.lugar_de_caja
       and not exists (select 1 from terminales otra where otra.sucursal_id = t.sucursal_id and otra.id <> t.id
                          and otra.lugar_de_caja = aca.lugar_de_caja)
  `.execute(tx);
}
