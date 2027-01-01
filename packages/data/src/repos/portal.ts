import type { LoQueCambio, OpcionesElegidas } from '@morphiqpos/contracts';
import { sql, type Kysely, type Updateable } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Esquema } from '../esquema.ts';

/** La gente de una mesa en el portal: su visita, sus lugares y lo que juntan. Lo pedido vive en la comanda. */

export const SILLAS_DEL_GRUPO = sql.raw(
  '(select sum(x.capacidad)::int from mesas x where x.activa and coalesce(x.unida_a_mesa_id, x.id) = m.id)',
);

/** Desde cuándo vale lo de un teléfono. Lo de antes ya no cuenta. */
export interface Vigencia {
  /** En una mesa sin abrir: lo último que tocó, y lo que pidió y nadie ha confirmado. */
  readonly toco: Date;
  /** En una mesa sin abrir: cuándo se sentó. */
  readonly seSento: Date;
  /** Cuándo se cobró su cuenta. */
  readonly seCobro: Date;
}

/** ¿El lugar `l` sigue ahí? Con `v` su visita y `o` su cuenta, o nada. Al que sacaron ya no. */
export const sigueAhi = ({ toco, seSento, seCobro }: Vigencia) => sql`
  l.salio_en is null
  and (v.orden_id is not null or (l.toco_en >= ${toco} and l.created_at >= ${seSento}))
  and (o.estado is distinct from 'pagada' or o.cerrada_en >= ${seCobro})`;

export interface MesaDelCodigo {
  /** La que manda en su grupo: ahí está la cuenta. */
  readonly mesaId: string;
  readonly nombre: string;
  readonly estado: string;
  readonly sucursalId: string;
  readonly cuentaId: string | null;
  /** Las de todo su grupo. */
  readonly sillas: number;
}

/** «Mesa 5», o como le digan. */
export const COMO_SE_LLAMA = sql.raw("coalesce(nullif(btrim(m.nombre), ''), 'Mesa ' || m.numero)");

/**
 * La mesa de un código. Nula si no existe, si se dio de baja o si ese código se apagó. La aparta compartida: muchos
 * teléfonos pueden leer su código a la vez, y quien la abre o la mueve espera a que terminen de sentarse.
 */
export async function mesaDelCodigo(
  tx: Transaccion,
  organizacionId: string,
  llave: string,
): Promise<MesaDelCodigo | null> {
  // Se aparta primero y se lee después: en una sola sentencia se vería como estaba antes de esperar.
  await sql`
    select 1 from mesas p
     where p.id in (select coalesce(m.unida_a_mesa_id, m.id) from mesas m
                     where m.organizacion_id = ${organizacionId} and m.qr_token = ${llave})
     for share
  `.execute(tx);
  const { rows } = await sql<MesaDelCodigo>`
    select m.id as "mesaId", ${COMO_SE_LLAMA} as nombre, m.estado, m.sucursal_id as "sucursalId",
           m.orden_activa_id as "cuentaId", ${SILLAS_DEL_GRUPO} as sillas
      from mesas suya join mesas m on m.id = coalesce(suya.unida_a_mesa_id, suya.id)
     where suya.organizacion_id = ${organizacionId} and suya.qr_token = ${llave}
       and suya.activa and suya.qr_activa
  `.execute(tx);
  return rows[0] ?? null;
}

/** ¿Ese código es de una mesa? Sin apartar nada: sólo dice en qué cuenta va el intento. */
export async function esDeUnaMesa(
  db: Kysely<Esquema>,
  organizacionId: string,
  llave: string,
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from mesas where organizacion_id = ${organizacionId} and qr_token = ${llave} and activa and qr_activa
  `.execute(db);
  return rows.length > 0;
}

/** En qué visita está ese teléfono, para contar lo que hace. Nula si su llave no es de ningún lugar. */
export async function visitaDelTelefono(
  db: Kysely<Esquema>,
  organizacionId: string,
  huella: string,
): Promise<string | null> {
  const fila = await db
    .selectFrom('portal_lugares')
    .select('visita_id')
    .where('organizacion_id', '=', organizacionId)
    .where('llave_huella', '=', huella)
    .where('salio_en', 'is', null)
    .executeTakeFirst();
  return fila?.visita_id ?? null;
}

/** Las sillas de la mesa y de las que tiene unidas. */
export async function sillasDe(tx: Transaccion, mesaId: string): Promise<number> {
  const { rows } = await sql<{ sillas: number }>`
    select ${SILLAS_DEL_GRUPO} as sillas from mesas m where m.id = ${mesaId}
  `.execute(tx);
  return rows[0]?.sillas ?? 0;
}

export interface Visita {
  readonly id: string;
  readonly sucursalId: string;
  readonly mesaId: string;
  /** Nula mientras la mesa no se abre. */
  readonly cuentaId: string | null;
  readonly llamaEn: Date | null;
  /** Hasta dónde ya vio quien atiende. */
  readonly atendidaEn: Date | null;
  readonly cerradaEn: Date | null;
  /** Cuándo llegó el primero. */
  readonly llegoEn: Date;
}

const DE_LA_VISITA = sql.raw(
  'v.id, v.sucursal_id as "sucursalId", v.mesa_id as "mesaId", v.orden_id as "cuentaId", ' +
    'v.llama_en as "llamaEn", v.atendida_en as "atendidaEn", v.cerrada_en as "cerradaEn", v.created_at as "llegoEn"',
);

export interface LugarConSuVisita {
  readonly lugarId: string;
  readonly visita: Visita;
  /** Nulo si su mesa no se ha abierto. */
  readonly estadoDeLaCuenta: string | null;
}

/** De quién es ese teléfono. Nulo si no está sentado en ninguna. */
export async function lugarDe(
  tx: Transaccion,
  organizacionId: string,
  huella: string,
  valen: Vigencia,
): Promise<LugarConSuVisita | null> {
  const { rows } = await sql<Visita & { lugarId: string; estadoDeLaCuenta: string | null }>`
    select l.id as "lugarId", o.estado as "estadoDeLaCuenta", ${DE_LA_VISITA}
      from portal_lugares l
      join portal_visitas v on v.id = l.visita_id
      left join ordenes o on o.id = v.orden_id
     where l.organizacion_id = ${organizacionId} and l.llave_huella = ${huella} and ${sigueAhi(valen)}
  `.execute(tx);
  const [fila] = rows;
  if (fila === undefined) return null;
  const { lugarId, estadoDeLaCuenta, ...visita } = fila;
  return { lugarId, visita, estadoDeLaCuenta };
}

/** Aparta una visita. Va después de la cuenta, sus mesas y la caja. */
export async function apartarVisita(tx: Transaccion, id: string): Promise<Visita | null> {
  const { rows } = await sql<Visita>`
    select ${DE_LA_VISITA} from portal_visitas v where v.id = ${id} for update
  `.execute(tx);
  return rows[0] ?? null;
}

/** Aparta las visitas de unas cuentas y las que esperan, sin cuenta, en unas mesas. */
export async function apartarVisitasDe(
  tx: Transaccion,
  organizacionId: string,
  { cuentas, mesas }: { readonly cuentas: readonly string[]; readonly mesas: readonly string[] },
): Promise<readonly Visita[]> {
  const { rows } = await sql<Visita>`
    select ${DE_LA_VISITA} from portal_visitas v
     where v.organizacion_id = ${organizacionId}
       and (v.orden_id = any(${cuentas}::uuid[])
            or (v.orden_id is null and v.cerrada_en is null and v.mesa_id = any(${mesas}::uuid[])))
     order by v.id for update
  `.execute(tx);
  return rows;
}

/** Abre una visita. Si otro teléfono la abrió en este instante, no hace nada: se vuelve a leer. */
export async function abrirVisita(
  tx: Transaccion,
  organizacionId: string,
  { mesaId, sucursalId, cuentaId }: Pick<MesaDelCodigo, 'mesaId' | 'sucursalId' | 'cuentaId'>,
  ahora: Date,
): Promise<void> {
  await tx
    .insertInto('portal_visitas')
    .values({
      organizacion_id: organizacionId,
      sucursal_id: sucursalId,
      mesa_id: mesaId,
      orden_id: cuentaId,
      created_at: ahora,
    })
    .onConflict((ya) => ya.doNothing())
    .execute();
}

export async function escribirVisita(
  tx: Transaccion,
  id: string,
  cambio: Updateable<Esquema['portal_visitas']>,
): Promise<void> {
  if (Object.keys(cambio).length === 0) return;
  await tx.updateTable('portal_visitas').set(cambio).where('id', '=', id).execute();
}

export interface Lugar {
  readonly id: string;
  readonly numero: number;
  readonly silla: number;
  readonly alergia: string | null;
  /** Lo sacaron: sólo se sabe de quién es lo que pidió. */
  readonly salio: boolean;
  /** Cuántas cosas ha hecho. */
  readonly gestos: number;
}

/** Cuántos siguen ahí, en una mesa sin abrir. */
export async function cuantosEsperan(
  tx: Transaccion,
  visitaId: string,
  { toco, seSento }: Vigencia,
): Promise<number> {
  const { cuantos } = await tx
    .selectFrom('portal_lugares')
    .select((es) => es.fn.countAll<string>().as('cuantos'))
    .where('visita_id', '=', visitaId)
    .where('salio_en', 'is', null)
    .where('toco_en', '>=', toco)
    .where('created_at', '>=', seSento)
    .executeTakeFirstOrThrow();
  return Number(cuantos);
}

/** Todos los que han pasado por ella, también los que sacaron. */
export async function leerLugares(tx: Transaccion, visitaId: string): Promise<readonly Lugar[]> {
  return tx
    .selectFrom('portal_lugares')
    .select(['id', 'numero', 'silla', 'alergia', 'gestos', sql<boolean>`salio_en is not null`.as('salio')])
    .where('visita_id', '=', visitaId)
    .orderBy('numero')
    .execute();
}

export async function sentar(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly visitaId: string;
    readonly huella: string;
    readonly numero: number;
    readonly silla: number;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('portal_lugares')
    .values({
      organizacion_id: datos.organizacionId,
      visita_id: datos.visitaId,
      llave_huella: datos.huella,
      numero: datos.numero,
      silla: datos.silla,
      toco_en: datos.ahora,
      created_at: datos.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export async function escribirLugar(
  tx: Transaccion,
  id: string,
  cambio: Updateable<Esquema['portal_lugares']>,
): Promise<void> {
  await tx.updateTable('portal_lugares').set(cambio).where('id', '=', id).execute();
}

/**
 * En una mesa sin abrir: saca, con lo suyo, a quien no ha tocado su teléfono o lleva ahí demasiado, y borra lo pedido que
 * nadie confirmó. Si no queda nadie, la visita empieza de nuevo. Devuelve cuántas personas quedan.
 */
export async function vencer(
  tx: Transaccion,
  visitaId: string,
  { toco, seSento }: Vigencia,
  ahora: Date,
): Promise<number> {
  await tx
    .deleteFrom('portal_lugares')
    .where('visita_id', '=', visitaId)
    .where((es) => es.or([es('toco_en', '<', toco), es('created_at', '<', seSento)]))
    .execute();
  const tarde = await tx
    .deleteFrom('portal_rondas')
    .where('visita_id', '=', visitaId)
    .where('pidio_en', '<', toco)
    .returning('id')
    .execute();
  // Las que se quedaron sin nada: todo era de quien ya no está.
  await sql`
    delete from portal_rondas d
     where d.visita_id = ${visitaId} and not exists (select 1 from portal_renglones r where r.ronda_id = d.id)
  `.execute(tx);
  const { quedan } = await tx
    .selectFrom('portal_lugares')
    .select(sql<number>`count(*)::int`.as('quedan'))
    .where('visita_id', '=', visitaId)
    .executeTakeFirstOrThrow();
  if (quedan === 0) await escribirVisita(tx, visitaId, COMO_NUEVA);
  else if (tarde.length > 0) await decirle(tx, visitaId, 'sin-confirmar', ahora);
  return quedan;
}

const COMO_NUEVA = {
  llama_en: null,
  cuenta_en: null,
  propina_modo: null,
  propina_valor: null,
  atendida_en: null,
  empleado_atendio_id: null,
  dice_que: null,
  dice_platillos: null,
  dice_en: null,
};

/** Le deja dicho a la mesa lo último que cambió. Nulo: ya no hay nada que decir. */
export async function decirle(
  tx: Transaccion,
  visitaId: string,
  que: LoQueCambio['que'] | null,
  ahora: Date,
  platillos: readonly string[] | null = null,
): Promise<void> {
  await escribirVisita(tx, visitaId, {
    dice_que: que,
    dice_en: que === null ? null : ahora,
    dice_platillos: platillos === null ? null : JSON.stringify(platillos),
  });
}

/** Pasa a la gente de una visita, con todo lo que juntó y pidió, a otra. La que se vacía se cierra. */
export async function pasarVisita(
  tx: Transaccion,
  de: string,
  a: string,
  lugares: readonly Pick<Lugar, 'id' | 'numero' | 'silla'>[],
  ahora: Date,
): Promise<void> {
  for (const { id, numero, silla } of lugares) {
    await escribirLugar(tx, id, { visita_id: a, numero, silla });
  }
  await tx.updateTable('portal_rondas').set({ visita_id: a }).where('visita_id', '=', de).execute();
  await tx.updateTable('portal_renglones').set({ visita_id: a }).where('visita_id', '=', de).execute();
  await escribirVisita(tx, de, { orden_id: null, cerrada_en: ahora });
}

/** Ese toque ya se había hecho. */
export async function yaLoHizo(tx: Transaccion, lugarId: string, intento: string): Promise<boolean> {
  const fila = await tx
    .selectFrom('portal_intentos')
    .select('intento')
    .where('lugar_id', '=', lugarId)
    .where('intento', '=', intento)
    .executeTakeFirst();
  return fila !== undefined;
}

/** Anota un toque. `repetido`: ya se había contado. `otro`: con esa clave se hizo otra cosa. */
export async function anotarIntento(
  tx: Transaccion,
  lugarId: string,
  { intento, huella }: { readonly intento: string; readonly huella: string },
): Promise<'nuevo' | 'repetido' | 'otro'> {
  const fila = await tx
    .insertInto('portal_intentos')
    .values({ lugar_id: lugarId, intento, huella })
    .onConflict((ya) => ya.doNothing())
    .returning('intento')
    .executeTakeFirst();
  if (fila !== undefined) return 'nuevo';
  const ya = await tx
    .selectFrom('portal_intentos')
    .select('huella')
    .where('lugar_id', '=', lugarId)
    .where('intento', '=', intento)
    .executeTakeFirst();
  return ya === undefined || ya.huella === null || ya.huella === huella ? 'repetido' : 'otro';
}

export interface RenglonDelPortal {
  readonly id: string;
  readonly lugarId: string;
  readonly rondaId: string | null;
  readonly productoId: string;
  readonly cantidad: number;
  readonly opciones: readonly OpcionesElegidas[];
  readonly nota: string | null;
  readonly precioCentavos: bigint;
}

export async function leerRenglonesDelPortal(
  tx: Transaccion,
  visitaId: string,
): Promise<readonly RenglonDelPortal[]> {
  const { rows } = await sql<RenglonDelPortal>`
    select id, lugar_id as "lugarId", ronda_id as "rondaId", producto_id as "productoId", cantidad,
           opciones, nota, precio_centavos as "precioCentavos"
      from portal_renglones where visita_id = ${visitaId} order by created_at, id
  `.execute(tx);
  return rows;
}

export async function juntarRenglon(
  tx: Transaccion,
  organizacionId: string,
  visitaId: string,
  renglon: Omit<RenglonDelPortal, 'id' | 'rondaId'>,
  ahora: Date,
): Promise<void> {
  await tx
    .insertInto('portal_renglones')
    .values({
      organizacion_id: organizacionId,
      visita_id: visitaId,
      lugar_id: renglon.lugarId,
      producto_id: renglon.productoId,
      cantidad: renglon.cantidad,
      opciones: JSON.stringify(renglon.opciones),
      nota: renglon.nota,
      precio_centavos: renglon.precioCentavos,
      created_at: ahora,
    })
    .execute();
}

export async function escribirRenglonDelPortal(
  tx: Transaccion,
  id: string,
  cambio: Updateable<Esquema['portal_renglones']>,
): Promise<void> {
  await tx.updateTable('portal_renglones').set(cambio).where('id', '=', id).execute();
}

export async function soltarRenglon(tx: Transaccion, id: string): Promise<void> {
  await tx.deleteFrom('portal_renglones').where('id', '=', id).execute();
}

/** Un pedido. `enCuenta`: ya va a la comanda; si no, espera a que abran la mesa o a que el mesero lo acepte. */
export async function abrirRonda(
  tx: Transaccion,
  organizacionId: string,
  { visitaId, lugarId, enCuenta }: {
    readonly visitaId: string;
    readonly lugarId: string;
    readonly enCuenta: boolean;
  },
  ahora: Date,
): Promise<string> {
  const { id } = await tx
    .insertInto('portal_rondas')
    .values({
      organizacion_id: organizacionId,
      visita_id: visitaId,
      lugar_id: lugarId,
      pidio_en: ahora,
      en_cuenta_en: enCuenta ? ahora : null,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** ¿Hay pedidos esperando en esas mesas sin abrir? Sin apartar nada: sólo dice si hará falta la caja. */
export async function hayEsperando(
  tx: Transaccion,
  organizacionId: string,
  mesas: readonly string[],
  valen: Vigencia,
): Promise<boolean> {
  const { rows } = await sql<{ hay: boolean }>`
    select exists (
      select 1 from portal_visitas v join portal_rondas r on r.visita_id = v.id
       where v.organizacion_id = ${organizacionId} and v.mesa_id = any(${mesas}::uuid[])
         and v.orden_id is null and v.cerrada_en is null and r.pidio_en >= ${valen.toco}) as hay
  `.execute(tx);
  return rows[0]?.hay ?? false;
}

/** Los pedidos que todavía no entran a la comanda, en orden. */
export async function rondasEsperando(tx: Transaccion, visitaId: string): Promise<readonly string[]> {
  const filas = await tx
    .selectFrom('portal_rondas')
    .select('id')
    .where('visita_id', '=', visitaId)
    .where('en_cuenta_en', 'is', null)
    .orderBy('pidio_en')
    .execute();
  return filas.map(({ id }) => id);
}

export async function rondasEnCuenta(
  tx: Transaccion,
  ids: readonly string[],
  ahora: Date,
): Promise<void> {
  if (ids.length === 0) return;
  await tx
    .updateTable('portal_rondas')
    .set({ en_cuenta_en: ahora })
    .where('id', 'in', [...ids])
    .execute();
}

/** De un pedido que espera, deja esperando esos renglones aunque los demás entren. */
export async function partirRonda(
  tx: Transaccion,
  rondaId: string,
  seQuedan: readonly string[],
): Promise<void> {
  if (seQuedan.length === 0) return;
  await sql`
    with otra as (
      insert into portal_rondas (organizacion_id, visita_id, lugar_id, pidio_en)
      select organizacion_id, visita_id, lugar_id, pidio_en from portal_rondas where id = ${rondaId}
      returning id
    )
    update portal_renglones set ronda_id = (select id from otra) where id = any(${seQuedan}::uuid[])
  `.execute(tx);
}

/** Cuánto han metido los teléfonos a esa cuenta desde la última vez que el restaurante le mandó algo a la cocina. */
export async function desdeElMesero(
  tx: Transaccion,
  cuentaId: string,
): Promise<{ readonly piezas: number; readonly centavos: bigint }> {
  const { rows } = await sql<{ piezas: number; centavos: string }>`
    select coalesce(sum(l.cantidad), 0)::int as piezas, coalesce(sum(l.subtotal_centavos), 0)::text as centavos
      from orden_lineas l
     where l.orden_id = ${cuentaId} and l.portal_renglon_id is not null and l.anulada_en is null
       and l.created_at > coalesce(
             (select max(c.created_at) from comandas c where c.orden_id = ${cuentaId} and c.origen = 'mesero'),
             '-infinity')
  `.execute(tx);
  const [fila] = rows;
  return { piezas: fila?.piezas ?? 0, centavos: BigInt(fila?.centavos ?? 0) };
}

/** Saca a todos de una visita. Lo que ya está en la comanda ahí se queda; lo demás, no. Devuelve cuántos salieron. */
export async function sacarATodos(tx: Transaccion, visitaId: string, ahora: Date): Promise<number> {
  const salen = await tx
    .updateTable('portal_lugares')
    .set({ salio_en: ahora, alergia: null })
    .where('visita_id', '=', visitaId)
    .where('salio_en', 'is', null)
    .returning('id')
    .execute();
  await quitarLoQueNoEntro(tx, [visitaId]);
  await escribirVisita(tx, visitaId, {
    llama_en: null,
    cuenta_en: null,
    propina_modo: null,
    propina_valor: null,
    dice_que: null,
    dice_platillos: null,
    dice_en: null,
  });
  return salen.length;
}

/** Lo que se estaba juntando, y lo pedido que nadie aceptó. */
async function quitarLoQueNoEntro(tx: Transaccion, visitas: readonly string[]): Promise<void> {
  await tx
    .deleteFrom('portal_renglones')
    .where('visita_id', 'in', [...visitas])
    .where('ronda_id', 'is', null)
    .execute();
  await tx
    .deleteFrom('portal_rondas')
    .where('visita_id', 'in', [...visitas])
    .where('en_cuenta_en', 'is', null)
    .execute();
}

/** Se acabó la visita: se borra lo que ya no hace falta, y la alergia de cada quien, que es de su salud. */
export async function olvidar(tx: Transaccion, visitas: readonly string[]): Promise<void> {
  if (visitas.length === 0) return;
  await quitarLoQueNoEntro(tx, visitas);
  await tx
    .updateTable('portal_lugares')
    .set({ alergia: null })
    .where('visita_id', 'in', [...visitas])
    .where('alergia', 'is not', null)
    .execute();
  await tx
    .deleteFrom('portal_intentos')
    .where('lugar_id', 'in', (de) =>
      de.selectFrom('portal_lugares').select('id').where('visita_id', 'in', [...visitas]),
    )
    .execute();
}

/**
 * Lo que se quedó de visitas que ya se acabaron sin que nadie las cerrara, y lo que alguien escribió antes de `guarda`: cómo
 * se llama, su comentario y sus notas. De esa visita quedan lo que se pidió y las estrellas.
 */
export async function olvidarLoViejo(
  tx: Transaccion,
  organizacionId: string,
  valen: Vigencia,
  guarda: Date,
): Promise<void> {
  const yaSeFue = sql`
    exists (select 1 from portal_visitas v left join ordenes o on o.id = v.orden_id
             where v.id = l.visita_id
               and (v.cerrada_en is not null or o.estado in ('pagada', 'cancelada', 'reembolsada')
                    or not (${sigueAhi(valen)})))`;
  await sql`
    update portal_lugares l set alergia = null
     where l.organizacion_id = ${organizacionId} and l.alergia is not null and ${yaSeFue}
  `.execute(tx);
  await sql`
    delete from portal_intentos i using portal_lugares l
     where l.id = i.lugar_id and l.organizacion_id = ${organizacionId} and ${yaSeFue}
  `.execute(tx);
  await sql`
    update portal_lugares set nombre = null, comentario = null
     where organizacion_id = ${organizacionId} and created_at < ${guarda}
       and (nombre is not null or comentario is not null)
  `.execute(tx);
  await sql`
    update portal_renglones set nota = null
     where organizacion_id = ${organizacionId} and created_at < ${guarda} and nota is not null
  `.execute(tx);
}

/** ¿Algo suyo ya está en la comanda? */
export async function yaPidio(tx: Transaccion, lugarId: string): Promise<boolean> {
  const fila = await tx
    .selectFrom('orden_lineas as l')
    .innerJoin('portal_renglones as r', 'r.id', 'l.portal_renglon_id')
    .select('l.id')
    .where('r.lugar_id', '=', lugarId)
    .limit(1)
    .executeTakeFirst();
  return fila !== undefined;
}

/** Guarda cómo estuvo. Falso si ya lo había dicho: se dice una vez. */
export async function calificar(
  tx: Transaccion,
  lugarId: string,
  calificacion: number,
  comentario: string | null,
  ahora: Date,
): Promise<boolean> {
  const fila = await tx
    .updateTable('portal_lugares')
    .set({ calificacion, comentario, calificada_en: ahora })
    .where('id', '=', lugarId)
    .where('calificada_en', 'is', null)
    .returning('id')
    .executeTakeFirst();
  return fila !== undefined;
}
