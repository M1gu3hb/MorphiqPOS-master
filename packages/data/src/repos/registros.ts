import { sql, type RawBuilder } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { nombreDelLugar } from './cajas-del-negocio.ts';
import { notaDe } from './renglones.ts';

/** Lo que quedó anotado en la auditoría, y cómo se llama cada cosa que nombra. Sólo lee. */

/** Un día muy movido no llega a la mitad. Más que esto no se lee de un jalón. */
const RASTROS_COMO_MUCHO = 20_000;

export interface RastroLeido {
  readonly id: string;
  readonly cuando: Date;
  readonly accion: string;
  readonly entidadId: string | null;
  readonly identidadId: string | null;
  readonly aparatoId: string | null;
  readonly payload: Readonly<Record<string, unknown>>;
}

export interface DondeRastros {
  readonly organizacionId: string;
  readonly sucursalId: string;
  /** Las que se saben contar. Lo demás no se lee. */
  readonly acciones: readonly string[];
}

export interface UnDia {
  readonly dia: string;
  readonly zona: string;
  readonly horaCambio: string;
}

const COLUMNAS = sql`a.id::text as id, a.created_at as cuando, a.accion, a.entidad_id as "entidadId",
  a.identidad_id as "identidadId", a.terminal_id as "aparatoId", a.payload`;

/** La terminal cobró y esa venta no entró. Si al repetir ese mismo cobro sí entró, ya no falta. */
const COBRO_SIN_VENTA = sql`(a.payload ? 'cobradoSinAplicar' and not exists (
    select 1 from comandos_ejecutados c
     where c.organizacion_id = a.organizacion_id and c.comando = a.accion
       and c.idempotency_key::text = a.payload ->> 'intento' and c.completado_en is not null))`;

/**
 * De esta sucursal. Lo que no dice de cuál es sale por su aparato; si tampoco, es de todo el negocio. Lo negado
 * no se hizo y no sale, menos lo que la terminal sí cobró.
 */
const deAqui = ({ organizacionId, sucursalId, acciones }: DondeRastros) => sql`
  a.organizacion_id = ${organizacionId}
  and a.accion = any(${[...acciones]}::text[])
  and (coalesce(a.payload ->> 'resultado', 'ok') = 'ok' or ${COBRO_SIN_VENTA})
  and coalesce(a.payload ->> 'sucursalId', (select t.sucursal_id::text from terminales t where t.id = a.terminal_id),
               ${sucursalId}) = ${sucursalId}`;

const empieza = ({ zona, horaCambio }: UnDia, fecha: RawBuilder<unknown>) =>
  sql`((${fecha} + ${horaCambio}::time) at time zone ${zona})`;

/** Lo de un día de trabajo, lo más nuevo primero. */
export async function delDia(
  tx: Transaccion,
  donde: DondeRastros,
  dia: UnDia,
): Promise<readonly RastroLeido[]> {
  const { rows } = await sql<RastroLeido>`
    select ${COLUMNAS} from auditoria a
     where ${deAqui(donde)}
       and a.created_at >= ${empieza(dia, sql`${dia.dia}::date`)}
       and a.created_at < ${empieza(dia, sql`(${dia.dia}::date + 1)`)}
     order by a.created_at desc, a.id desc limit ${RASTROS_COMO_MUCHO}`.execute(tx);
  return rows;
}

/** Cuándo empieza ese día de trabajo. */
export async function inicioDelDia(tx: Transaccion, dia: UnDia): Promise<Date> {
  const { rows } = await sql<{ inicia: Date }>`select ${empieza(dia, sql`${dia.dia}::date`)} as inicia`.execute(tx);
  const [fila] = rows;
  if (fila === undefined) throw new Error('No se pudo saber cuándo empieza el día.');
  return fila.inicia;
}

export interface LoDeUnHilo {
  /** Con qué nombre de entidad se anota. */
  readonly entidades: readonly string[];
  /** Con qué clave la nombran los hechos que son de otra cosa: abrir la mesa dice su cuenta. */
  readonly clave: string | null;
  readonly id: string;
  /** Mientras vivió. Fuera de ahí, sólo lo que se anotó como suyo. */
  readonly vida: { readonly desde: Date; readonly hasta: Date } | null;
}

/** Todo lo de una misma cosa, aunque sea de varios días. */
export async function delHilo(
  tx: Transaccion,
  donde: DondeRastros,
  { entidades, clave, id, vida }: LoDeUnHilo,
): Promise<readonly RastroLeido[]> {
  const porNombre =
    clave === null || vida === null
      ? sql`false`
      : sql`(a.created_at between ${vida.desde} and ${vida.hasta} and (a.payload ->> ${clave} = ${id}
                or a.payload -> 'pagos' @> ${JSON.stringify([{ [clave]: id }])}::jsonb))`;
  const { rows } = await sql<RastroLeido>`
    select ${COLUMNAS} from auditoria a
     where ${deAqui(donde)}
       and (a.entidad = any(${[...entidades]}::text[]) and a.entidad_id = ${id}::uuid or ${porNombre})
     order by a.created_at desc, a.id desc limit ${RASTROS_COMO_MUCHO}`.execute(tx);
  return rows;
}

/** Desde que se abrió una cuenta o una caja hasta que se cerró. Nula: no es de este negocio o de esta sucursal. */
export async function vidaDe(
  tx: Transaccion,
  { organizacionId, sucursalId }: Pick<DondeRastros, 'organizacionId' | 'sucursalId'>,
  tipo: 'cuenta' | 'caja',
  id: string,
  ahora: Date,
): Promise<{ readonly desde: Date; readonly hasta: Date } | null> {
  const de = tipo === 'cuenta' ? sql`ordenes` : sql`sesiones_caja`;
  const abre = tipo === 'cuenta' ? sql`created_at` : sql`abierta_en`;
  // Un minuto de cada lado: el rastro se anota en la misma transacción, no en el mismo instante.
  const { rows } = await sql<{ desde: Date; hasta: Date }>`
    select ${abre} - interval '1 minute' as desde, coalesce(cerrada_en, ${ahora}) + interval '1 minute' as hasta
      from ${de} where organizacion_id = ${organizacionId} and sucursal_id = ${sucursalId} and id = ${id}`.execute(tx);
  return rows[0] ?? null;
}

/** En una sucursal sin nada habría que leer todo el negocio para saberlo. */
const HASTA_DONDE_SE_BUSCA = sql`60`;

/** El momento del hecho más cercano antes de ese día, o desde el siguiente. Nulo si no hay ninguno en dos meses. */
export async function elMasCercano(
  tx: Transaccion,
  donde: DondeRastros,
  dia: UnDia,
  hacia: 'antes' | 'despues',
): Promise<Date | null> {
  const antes = hacia === 'antes';
  const [desde, hasta] = antes
    ? [sql`(${dia.dia}::date - ${HASTA_DONDE_SE_BUSCA})`, sql`${dia.dia}::date`]
    : [sql`(${dia.dia}::date + 1)`, sql`(${dia.dia}::date + 1 + ${HASTA_DONDE_SE_BUSCA})`];
  const { rows } = await sql<{ cuando: Date }>`
    select a.created_at as cuando from auditoria a
     where ${deAqui(donde)}
       and a.created_at >= ${empieza(dia, desde)} and a.created_at < ${empieza(dia, hasta)}
     order by a.created_at ${antes ? sql`desc` : sql`asc`} limit 1`.execute(tx);
  return rows[0]?.cuando ?? null;
}

/** A qué cuentas de éstas ya se les había impreso la cuenta, y la primera vez que se hizo. */
export async function primeraImpresion(
  tx: Transaccion,
  organizacionId: string,
  cuentas: readonly string[],
): Promise<ReadonlyMap<string, Date>> {
  if (cuentas.length === 0) return new Map();
  const { rows } = await sql<{ id: string; cuando: Date }>`
    select a.entidad_id as id, min(a.created_at) as cuando from auditoria a
     where a.organizacion_id = ${organizacionId} and a.entidad = 'orden' and a.accion = 'cuenta.llevar'
       and a.entidad_id = any(${[...cuentas]}::uuid[]) and a.payload ->> 'resultado' = 'ok'
     group by a.entidad_id`.execute(tx);
  return new Map(rows.map(({ id, cuando }) => [id, cuando]));
}

/** Las cajas de hoy que alguien abrió, o que tiene en su aparato. */
export async function cajasSuyas(
  tx: Transaccion,
  { organizacionId, sucursalId }: Pick<DondeRastros, 'organizacionId' | 'sucursalId'>,
  { empleoId, aparatoId }: { readonly empleoId: string; readonly aparatoId: string | null },
  dia: UnDia,
): Promise<readonly string[]> {
  const { rows } = await sql<{ id: string }>`
    select c.id from sesiones_caja c
     where c.organizacion_id = ${organizacionId} and c.sucursal_id = ${sucursalId}
       and (c.empleado_abre_id = ${empleoId} and (c.cerrada_en is null or c.abierta_en >= ${empieza(dia, sql`${dia.dia}::date`)})
            or c.cerrada_en is null and c.terminal_id = ${aparatoId})`.execute(tx);
  return rows.map(({ id }) => id);
}

export const COSAS = [
  'cuenta',
  'caja',
  'mesa',
  'empleo',
  'identidad',
  'aparato',
  'insumo',
  'producto',
  /** De un grupo de la carta: «Queso». */
  'opcion',
  /** Una parte de la carta: «Bebidas». */
  'seccion',
  'preparacion',
  'proveedor',
  'compra',
  'gasto',
  'estacion',
  'renglon',
  /** Lo que llevaba ese renglón: «Extras: queso · «Sin chile»». El que no llevaba nada no tiene. */
  'como_se_pidio',
  /** Por qué se tiró algo. No es un id: es su clave. */
  'motivo',
] as const;
export type Cosa = (typeof COSAS)[number];

export interface CosaConNombre {
  readonly id: string;
  /** «Mesa 7», «Caja 1», «Ana». */
  readonly nombre: string;
  /** Lo que la acompaña: el folio de una cuenta, cuántos lleva un renglón, el empleo de una identidad. */
  readonly extra: string | null;
}

const COMO_SE_LLAMA: Readonly<Record<Cosa, (organizacionId: string, ids: RawBuilder<unknown>) => RawBuilder<unknown>>> = {
  motivo: (_org, ids) => sql`
    select m.clave as id, m.etiqueta as nombre, null as extra from motivos_merma m where m.clave = any(${ids})`,
  cuenta: (org, ids) => sql`
    select o.id, case when m.id is not null then 'Mesa ' || m.numero
                      when o.numero_pedido is not null then 'Pedido ' || o.numero_pedido else 'Cuenta' end as nombre,
           case when o.folio is not null then o.serie || '-' || o.folio end as extra
      from ordenes o left join mesas m on m.id = o.mesa_id where o.organizacion_id = ${org} and o.id = any(${ids})`,
  caja: (org, ids) => sql`
    select c.id, coalesce(c.nombre_de_caja, ${nombreDelLugar(sql`c.lugar`)}, 'la caja') as nombre, null as extra
      from sesiones_caja c
      left join cajas k on k.organizacion_id = c.organizacion_id and k.sucursal_id = c.sucursal_id and k.lugar = c.lugar
      left join configuracion cf on cf.organizacion_id = c.organizacion_id
     where c.organizacion_id = ${org} and c.id = any(${ids})`,
  mesa: (org, ids) => sql`
    select m.id, 'Mesa ' || m.numero as nombre, null as extra from mesas m where m.organizacion_id = ${org} and m.id = any(${ids})`,
  empleo: (org, ids) => sql`
    select e.id, p.nombre, null as extra from empleos e join personas p on p.id = e.persona_id
     where e.organizacion_id = ${org} and e.id = any(${ids})`,
  identidad: (org, ids) => sql`
    select distinct on (i.id) i.id, p.nombre, e.id::text as extra from identidades i
      join personas p on p.id = i.persona_id join empleos e on e.persona_id = p.id
     where e.organizacion_id = ${org} and i.id = any(${ids}) order by i.id, e.activo desc, e.created_at desc`,
  aparato: (org, ids) => sql`
    select t.id, t.nombre, null as extra from terminales t where t.organizacion_id = ${org} and t.id = any(${ids})`,
  insumo: (org, ids) => sql`
    select i.id, i.nombre, null as extra from insumos i where i.organizacion_id = ${org} and i.id = any(${ids})`,
  producto: (org, ids) => sql`
    select p.id, p.nombre, null as extra from productos p where p.organizacion_id = ${org} and p.id = any(${ids})`,
  opcion: (org, ids) => sql`
    select o.id, o.nombre, null as extra from modificador_opciones o join modificadores g on g.id = o.modificador_id
     where g.organizacion_id = ${org} and o.id = any(${ids})`,
  seccion: (org, ids) => sql`
    select c.id, coalesce(c.quitada ->> 'nombre', c.nombre) as nombre, null as extra from categorias c where c.organizacion_id = ${org} and c.id = any(${ids})`,
  preparacion: (org, ids) => sql`
    select p.id, p.nombre, null as extra from preparaciones p where p.organizacion_id = ${org} and p.id = any(${ids})`,
  proveedor: (org, ids) => sql`
    select p.id, p.nombre, null as extra from proveedores p where p.organizacion_id = ${org} and p.id = any(${ids})`,
  compra: (org, ids) => sql`
    select c.id, c.proveedor_nombre as nombre, null as extra from compras c where c.organizacion_id = ${org} and c.id = any(${ids})`,
  gasto: (org, ids) => sql`
    select g.id, g.descripcion as nombre, null as extra from gastos g where g.organizacion_id = ${org} and g.id = any(${ids})`,
  estacion: (org, ids) => sql`
    select e.id, e.nombre, null as extra from estaciones_preparacion e where e.organizacion_id = ${org} and e.id = any(${ids})`,
  renglon: (org, ids) => sql`
    select l.id, l.producto_nombre as nombre, l.cantidad::text as extra from orden_lineas l
     where l.organizacion_id = ${org} and l.id = any(${ids})`,
  como_se_pidio: (org, ids) => sql`
    select l.id, x.dicho as nombre, null as extra
      from orden_lineas l join ordenes o on o.id = l.orden_id
     cross join lateral (select concat_ws(' · ',
       lower(l.nombre_porcion),
       (select string_agg(g.uno ->> 'grupo' || case when g.uno ->> 'grupo' ~ '[?:]$' then ' ' else ': ' end || suyas.dichas, ' · ' order by g.n)
          from jsonb_array_elements(case when jsonb_typeof(l.opciones) = 'array' then l.opciones end) with ordinality g(uno, n)
         cross join lateral (
           select string_agg(lower(e.una ->> 'nombre'), ', ' order by e.n) as dichas
             from jsonb_array_elements(case when jsonb_typeof(g.uno -> 'opciones') = 'array' then g.uno -> 'opciones' end)
                  with ordinality e(una, n)) suyas),
       '«' || nullif(${notaDe('l')}, '') || '»') as dicho) x
     where l.organizacion_id = ${org} and l.id = any(${ids}) and x.dicho <> ''`,
};

/** Cómo se llaman, de un jalón por cada clase de cosa. La que ya no está, o no es de este negocio, no sale. */
export async function nombresDe(
  tx: Transaccion,
  organizacionId: string,
  ids: ReadonlyMap<Cosa, ReadonlySet<string>>,
): Promise<ReadonlyMap<string, CosaConNombre>> {
  const partes = [...ids].flatMap(([cosa, suyos]) =>
    suyos.size === 0
      ? []
      : [
          sql`select ${cosa}::text || ':' || x.id as llave, x.id::text as id, x.nombre, x.extra
                from (${COMO_SE_LLAMA[cosa](organizacionId, sql`${[...suyos]}::${sql.raw(cosa === 'motivo' ? 'text[]' : 'uuid[]')}`)}) x`,
        ],
  );
  if (partes.length === 0) return new Map();
  const { rows } = await sql<CosaConNombre & { readonly llave: string }>`${sql.join(partes, sql` union all `)}`.execute(tx);
  return new Map(rows.map(({ llave, ...cosa }) => [llave, cosa]));
}
