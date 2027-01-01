import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { yaCobrada } from './cajas.ts';

/** Los clientes del negocio. Lo que han dejado se suma de sus cuentas pagadas: ningún contador se guarda aparte. */

const EN_ISO = sql.raw(`'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'`);
/** Sin acentos ni mayúsculas. */
const llano = (texto: RawBuilder<unknown>) => sql`translate(lower(${texto}), 'áéíóúüñÁÉÍÓÚÜÑ', 'aeiouunaeiouun')`;
/** Las diez cifras de siempre, aunque se haya guardado con espacios o con +52. */
const cifras = (telefono: RawBuilder<unknown>) => sql`right(regexp_replace(${telefono}, '\\D', '', 'g'), 10)`;

export interface DeQuienes {
  readonly organizacionId: string;
  /** Sólo lo que dejaron en ésa. Nulo: en todas. */
  readonly sucursalId: string | null;
}

export interface DondeMira extends DeQuienes {
  /** La sucursal de este aparato: en qué mesa están se dice sólo de ésta. */
  readonly aqui: string;
}

/** Las cuentas que alguien pagó a su nombre, y lo que suman por cliente. */
const LO_QUE_PAGARON = ({ organizacionId, sucursalId }: DeQuienes) => sql`
  pagadas as materialized (
    select o.id, o.cliente_id, o.cerrada_en, o.serie, o.folio,
           o.total_centavos - coalesce((select sum(d.monto_centavos - d.propina_centavos)
                                          from devoluciones d where d.orden_id = o.id and ${yaCobrada}), 0)::bigint as gastado
      from ordenes o
     where o.organizacion_id = ${organizacionId} and o.cliente_id is not null
       and o.estado in ('pagada', 'parcialmente_reembolsada')
       and (${sucursalId}::uuid is null or o.sucursal_id = ${sucursalId})
  ),
  suyas as materialized (
    select p.cliente_id, count(*)::int as visitas, sum(p.gastado)::bigint as gastado, max(p.cerrada_en) as ultima
      from pagadas p group by p.cliente_id
  )`;

const platillosDe = (cuenta: RawBuilder<unknown>) => sql`(
  select coalesce(json_agg(json_build_object('nombre', l.producto_nombre, 'cantidad', l.cantidad)
                           order by l.orden_visual, l.created_at, l.id), '[]')
    from orden_lineas l where l.orden_id = ${cuenta} and l.anulada_en is null)`;

type Platillos = readonly { readonly nombre: string; readonly cantidad: number }[];

export interface ClienteLeido {
  readonly id: string;
  readonly nombre: string;
  readonly telefono: string | null;
  readonly nota: string | null;
  readonly visitas: number;
  readonly gastado: bigint;
  readonly ultima: Date | null;
  readonly platillos: Platillos;
  readonly mesa: number | null;
  readonly alta: Date;
  /** Cuándo vino, o cuándo se le dio de alta: con `id`, dónde va en la lista. */
  readonly lugar: string;
}

/** De un cliente `h` ya hallado: qué llevaba la última vez y en qué mesa está. */
const comoCliente = ({ aqui }: DondeMira) => sql`
  h.id, h.nombre, h.telefono, h.nota, h.visitas, h.gastado, h.ultima, h.alta,
  to_char(h.lugar at time zone 'UTC', ${EN_ISO}) as lugar,
  coalesce((select ${platillosDe(sql`p.id`)} from pagadas p where p.cliente_id = h.id
             order by p.cerrada_en desc, p.id limit 1), '[]') as platillos,
  (select m.numero::int from ordenes a join mesas m on m.orden_activa_id = a.id
    where a.organizacion_id = h.organizacion_id and a.cliente_id = h.id and a.sucursal_id = ${aqui}
    order by a.created_at desc, a.id limit 1) as mesa`;

const hallados = (organizacionId: string, coincide: RawBuilder<unknown>) => sql`
  hallados as materialized (
    select c.id, c.organizacion_id, c.nombre, c.telefono, c.notas as nota, c.created_at as alta,
           coalesce(s.visitas, 0) as visitas, coalesce(s.gastado, 0)::bigint as gastado, s.ultima,
           greatest(c.created_at, s.ultima) as lugar
      from clientes c left join suyas s on s.cliente_id = c.id
     where c.organizacion_id = ${organizacionId} and c.activo and ${coincide}
  )`;

/** Por qué se busca. Las cifras ya vienen solas; `termina`: sólo si acaba así. */
export type BuscaCliente =
  | { readonly id: string }
  | { readonly nombre: string }
  | { readonly telefono: string }
  | { readonly termina: string }
  | { readonly contiene: string }
  | null;

function coincideCon(busca: BuscaCliente): RawBuilder<unknown> {
  if (busca === null) return sql`true`;
  if ('id' in busca) return sql`c.id = ${busca.id}`;
  if ('nombre' in busca) return sql`position(${llano(sql`${busca.nombre}::text`)} in ${llano(sql`c.nombre`)}) > 0`;
  if ('telefono' in busca) return sql`${cifras(sql`c.telefono`)} = ${busca.telefono}`;
  if ('termina' in busca) return sql`right(${cifras(sql`c.telefono`)}, ${busca.termina.length}::int) = ${busca.termina}`;
  return sql`position(${busca.contiene} in ${cifras(sql`c.telefono`)}) > 0`;
}

export async function leerClientes(
  tx: Transaccion,
  de: DondeMira,
  que: {
    readonly busca: BuscaCliente;
    readonly despuesDe: { readonly lugar: string; readonly id: string } | null;
    readonly cuantos: number;
  },
): Promise<readonly ClienteLeido[]> {
  const { despuesDe } = que;
  const { rows } = await sql<ClienteLeido>`
    with ${LO_QUE_PAGARON(de)}, ${hallados(de.organizacionId, coincideCon(que.busca))}
    select ${comoCliente(de)} from hallados h
     where ${despuesDe === null ? sql`true` : sql`(h.lugar, h.id) < (${despuesDe.lugar}::timestamptz, ${despuesDe.id}::uuid)`}
     order by h.lugar desc, h.id desc limit ${que.cuantos}
  `.execute(tx);
  return rows;
}

export interface ClienteSinTarjeta {
  readonly id: string;
  readonly nombre: string;
  /** Diez cifras. */
  readonly telefono: string;
}

/** Los que coinciden y tienen teléfono, pero todavía no una tarjeta de cliente frecuente. */
export async function sinTarjeta(
  tx: Transaccion,
  organizacionId: string,
  busca: NonNullable<BuscaCliente>,
  cuantos: number,
): Promise<readonly ClienteSinTarjeta[]> {
  const suyo = cifras(sql`c.telefono`);
  const { rows } = await sql<ClienteSinTarjeta>`
    select c.id, c.nombre, ${suyo} as telefono
      from clientes c
     where c.organizacion_id = ${organizacionId} and c.activo and ${suyo} ~ '^[2-9][0-9]{9}$' and ${coincideCon(busca)}
       and not exists (select 1 from fidelidad_tarjetas t
                        where t.organizacion_id = c.organizacion_id and t.telefono = ${suyo})
     order by c.nombre, c.id limit ${cuantos}`.execute(tx);
  return rows;
}

export interface LoDeTodos {
  readonly clientes: number;
  readonly visitas: number;
  readonly gastadoCentavos: bigint;
  readonly mejores: readonly ClienteLeido[];
}

/** Cuántos son, lo que han dejado entre todos y los que más. */
export async function sumarClientes(tx: Transaccion, de: DondeMira, cuantos: number): Promise<LoDeTodos> {
  const con = sql`with ${LO_QUE_PAGARON(de)}, ${hallados(de.organizacionId, sql`true`)}`;
  const { rows } = await sql<Omit<LoDeTodos, 'mejores'>>`${con}
    select count(*)::int as clientes, coalesce(sum(visitas), 0)::int as visitas, coalesce(sum(gastado), 0)::bigint as "gastadoCentavos"
      from hallados`.execute(tx);
  const { rows: mejores } = await sql<ClienteLeido>`${con}
    select ${comoCliente(de)} from hallados h where h.gastado > 0
     order by h.gastado desc, h.lugar desc, h.id limit ${cuantos}`.execute(tx);
  const [suma] = rows;
  if (suma === undefined) throw new Error('No se pudo sumar lo de los clientes.');
  return { ...suma, mejores };
}

export interface FichaLeida extends ClienteLeido {
  readonly pide: readonly { readonly nombre: string; readonly piezas: number }[];
  readonly ultimasVisitas: readonly {
    readonly cuentaId: string;
    readonly cuando: string;
    readonly serie: string;
    readonly folio: number | null;
    readonly gastado: number;
    readonly platillos: Platillos;
  }[];
  readonly mismoTelefono: readonly { readonly id: string; readonly nombre: string; readonly visitas: number }[];
}

export async function leerFicha(
  tx: Transaccion,
  de: DondeMira,
  clienteId: string,
  { platillos, visitas }: { readonly platillos: number; readonly visitas: number },
): Promise<FichaLeida | null> {
  const { rows } = await sql<FichaLeida>`
    with ${LO_QUE_PAGARON(de)}, ${hallados(de.organizacionId, sql`c.id = ${clienteId}`)}
    select ${comoCliente(de)},
           (select coalesce(json_agg(json_build_object('nombre', x.nombre, 'piezas', x.piezas) order by x.lugar), '[]')
              from (select l.producto_nombre as nombre, sum(l.cantidad) as piezas,
                           row_number() over (order by sum(l.cantidad) desc, max(p.cerrada_en) desc, l.producto_nombre) as lugar
                      from pagadas p join orden_lineas l on l.orden_id = p.id and l.anulada_en is null
                     where p.cliente_id = h.id group by l.producto_nombre) x
             where x.lugar <= ${platillos}) as pide,
           (select coalesce(json_agg(json_build_object(
                      'cuentaId', v.id, 'cuando', to_char(v.cerrada_en at time zone 'UTC', ${EN_ISO}),
                      'serie', v.serie, 'folio', v.folio, 'gastado', v.gastado, 'platillos', ${platillosDe(sql`v.id`)})
                      order by v.cerrada_en desc, v.id), '[]')
              from (select * from pagadas p where p.cliente_id = h.id
                     order by p.cerrada_en desc, p.id limit ${visitas}) v) as "ultimasVisitas",
           (select coalesce(json_agg(json_build_object('id', c.id, 'nombre', c.nombre, 'visitas', coalesce(s.visitas, 0))
                                     order by c.created_at, c.id), '[]')
              from clientes c left join suyas s on s.cliente_id = c.id
             where c.organizacion_id = h.organizacion_id and c.activo and c.id <> h.id
               and ${cifras(sql`c.telefono`)} = ${cifras(sql`h.telefono`)}) as "mismoTelefono"
      from hallados h`.execute(tx);
  return rows[0] ?? null;
}

export interface ClienteParaSacar {
  readonly nombre: string;
  readonly telefono: string | null;
  readonly correo: string | null;
  readonly visitas: number;
  readonly gastadoCentavos: bigint;
}

/** Los que se descargan, con los mismos números que dice su ficha. */
export async function clientesParaSacar(
  tx: Transaccion,
  organizacionId: string,
  cuantos: number,
): Promise<readonly ClienteParaSacar[]> {
  const { rows } = await sql<ClienteParaSacar>`
    with ${LO_QUE_PAGARON({ organizacionId, sucursalId: null })}
    select c.nombre, c.telefono, c.correo, coalesce(s.visitas, 0) as visitas,
           coalesce(s.gastado, 0)::bigint as "gastadoCentavos"
      from clientes c left join suyas s on s.cliente_id = c.id
     where c.organizacion_id = ${organizacionId} and c.activo
     order by c.nombre, c.id limit ${cuantos}`.execute(tx);
  return rows;
}

// ─── Cambiarlos ─────────────────────────────────────────────────────────────

export interface DatosDeCliente {
  readonly nombre: string;
  readonly telefono: string | null;
  readonly notas: string | null;
}

/** Dos altas del mismo teléfono a la vez: la segunda espera, y ya encuentra a la primera. */
export async function apartarTelefono(tx: Transaccion, organizacionId: string, telefono: string): Promise<void> {
  await sql`select pg_advisory_xact_lock(hashtext('morphiqpos.clientes.telefono'),
                                         hashtext(${`${organizacionId}:${telefono}`}))`.execute(tx);
}

/** De quién más es: el primero que se dio de alta. Nulo: de nadie. */
export async function quienMasLoTiene(
  tx: Transaccion,
  organizacionId: string,
  telefono: string,
  menos: string,
): Promise<{ readonly id: string; readonly nombre: string } | null> {
  const { rows } = await sql<{ id: string; nombre: string }>`
    select c.id, c.nombre from clientes c
     where c.organizacion_id = ${organizacionId} and c.activo and ${cifras(sql`c.telefono`)} = ${telefono} and c.id <> ${menos}
     order by c.created_at, c.id limit 1`.execute(tx);
  return rows[0] ?? null;
}

/** ¿Lo tiene otro cliente? */
export async function esDeOtro(
  tx: Transaccion,
  organizacionId: string,
  telefono: string,
  menos: string | null,
): Promise<boolean> {
  const { rows } = await sql`
    select 1 from clientes c
     where c.organizacion_id = ${organizacionId} and c.activo and ${cifras(sql`c.telefono`)} = ${telefono}
       and c.id is distinct from ${menos}::uuid limit 1`.execute(tx);
  return rows.length > 0;
}

export async function crear(
  tx: Transaccion,
  organizacionId: string,
  datos: DatosDeCliente,
  ahora: Date,
): Promise<string> {
  const { id } = await tx
    .insertInto('clientes')
    .values({ organizacion_id: organizacionId, ...datos, created_at: ahora, updated_at: ahora })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

export type ClienteApartado = DatosDeCliente & { readonly id: string };

/** Los aparta, siempre por id. Los borrados no salen. */
export async function apartar(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
): Promise<readonly ClienteApartado[]> {
  return tx
    .selectFrom('clientes')
    .select(['id', 'nombre', 'telefono', 'notas'])
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .where('activo', '=', true)
    .orderBy('id')
    .forUpdate()
    .execute();
}

/** El de una cuenta. Mientras dure esto, nadie lo borra ni lo une. */
export async function elDeLaCuenta(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<ClienteApartado | null> {
  const fila = await tx
    .selectFrom('ordenes')
    .innerJoin('clientes', 'clientes.id', 'ordenes.cliente_id')
    .select(['clientes.id', 'clientes.nombre', 'clientes.telefono', 'clientes.notas'])
    .where('ordenes.organizacion_id', '=', organizacionId)
    .where('ordenes.id', '=', cuentaId)
    .where('clientes.activo', '=', true)
    .forShare('clientes')
    .executeTakeFirst();
  return fila ?? null;
}

/** ¿Sigue ahí? Mientras dure esto, nadie lo borra ni lo une. */
export async function sigue(tx: Transaccion, organizacionId: string, clienteId: string): Promise<boolean> {
  const fila = await tx
    .selectFrom('clientes')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', clienteId)
    .where('activo', '=', true)
    .forShare()
    .executeTakeFirst();
  return fila !== undefined;
}

export async function corregir(
  tx: Transaccion,
  organizacionId: string,
  clienteId: string,
  cambio: Partial<DatosDeCliente>,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('clientes')
    .set({ ...cambio, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', clienteId)
    .execute();
}

/** Las cuentas de uno pasan a otro. Devuelve cuántas. */
export async function pasarCuentas(tx: Transaccion, organizacionId: string, de: string, a: string): Promise<number> {
  const { numUpdatedRows } = await tx
    .updateTable('ordenes')
    .set({ cliente_id: a })
    .where('organizacion_id', '=', organizacionId)
    .where('cliente_id', '=', de)
    .executeTakeFirst();
  return Number(numUpdatedRows);
}

/** Lo demás que diga la ficha que se va y a la que queda le falte. Está desde que se dio de alta la primera. */
export async function heredar(
  tx: Transaccion,
  organizacionId: string,
  { queda, seVa }: { readonly queda: string; readonly seVa: string },
): Promise<void> {
  await sql`
    update clientes q
       set telefono = coalesce(q.telefono, v.telefono), correo = coalesce(q.correo, v.correo),
           whatsapp = coalesce(q.whatsapp, v.whatsapp), direccion = coalesce(q.direccion, v.direccion),
           rfc = coalesce(q.rfc, v.rfc), regimen_fiscal = coalesce(q.regimen_fiscal, v.regimen_fiscal),
           uso_cfdi = coalesce(q.uso_cfdi, v.uso_cfdi), codigo_postal = coalesce(q.codigo_postal, v.codigo_postal),
           created_at = least(q.created_at, v.created_at)
      from clientes v
     where q.organizacion_id = ${organizacionId} and v.organizacion_id = ${organizacionId}
       and q.id = ${queda} and v.id = ${seVa}`.execute(tx);
}

/** Sus cuentas se quedan como estaban, sin él y sin el nombre que alguien les haya escrito. Devuelve cuántas. */
export async function soltarCuentas(tx: Transaccion, organizacionId: string, clienteId: string): Promise<number> {
  const { numUpdatedRows } = await tx
    .updateTable('ordenes')
    .set({ cliente_id: null, cliente_nombre: null, nombre_pedido: null, telefono_pedido: null })
    .where('organizacion_id', '=', organizacionId)
    .where('cliente_id', '=', clienteId)
    .executeTakeFirst();
  return Number(numUpdatedRows);
}

const NADIE = 'Cliente borrado';

/** De quién era se va por completo. La fila se queda vacía: otras tablas la señalan, y así ninguna impide borrarlo. */
export async function vaciar(tx: Transaccion, organizacionId: string, clienteId: string, ahora: Date): Promise<void> {
  await tx
    .updateTable('clientes')
    .set({
      nombre: NADIE,
      activo: false,
      persona_id: null,
      telefono: null,
      correo: null,
      whatsapp: null,
      notas: null,
      notas_cobranza: null,
      como_se_llama: null,
      genero: null,
      direccion: null,
      rfc: null,
      regimen_fiscal: null,
      uso_cfdi: null,
      codigo_postal: null,
      motivo_bloqueo: null,
      primera_visita: null,
      ultima_visita: null,
      total_visitas: 0,
      total_consumido_centavos: 0n,
      acepta_recordatorios: false,
      updated_at: ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', clienteId)
    .execute();
}
