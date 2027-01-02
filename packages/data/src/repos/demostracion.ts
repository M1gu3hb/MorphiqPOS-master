import type { Rol } from '@morphiqpos/contracts';
import { sql, type Kysely, type Updateable } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import type { Esquema } from '../esquema.ts';
import { hayDemostracion } from './hay-demostracion.ts';
import { faltaSuya, pendientes, type Donde } from './propinas.ts';

/**
 * El modo automático: la marca del negocio, de quién es el turno y las cuentas que se mueven solas.
 *
 * La marca sólo se lee: se pone a mano en la base, con `unir_demostracion()`.
 */

export interface Marca {
  readonly parejaId: string;
  /** Es el que se mueve solo. */
  readonly esViva: boolean;
}

export async function leerMarca(db: Kysely<Esquema>, organizacionId: string): Promise<Marca | null> {
  if (!(await hayDemostracion(db))) return null;
  const fila = await db
    .selectFrom('demostracion')
    .select(['pareja_id as parejaId', 'es_viva as esViva'])
    .where('organizacion_id', '=', organizacionId)
    .executeTakeFirst();
  return fila ?? null;
}

/**
 * ¿Alguno ya anotó desde cuándo vende de verdad? `apartar`: con sus ajustes apartados, así que si alguien lo está anotando, se
 * espera y se ve.
 */
export async function vendeDeVerdad(tx: Transaccion, organizaciones: readonly string[], apartar = false): Promise<boolean> {
  const { rows } = await sql<{ anotado: boolean }>`
    select valores ->> 'operacion_desde' is not null as anotado from configuracion
     where organizacion_id = any(${[...organizaciones]}::uuid[]) order by organizacion_id ${apartar ? sql`for update` : sql``}
  `.execute(tx);
  return rows.some(({ anotado }) => anotado);
}

export interface Marcha {
  readonly ritmo: string;
  /** De qué pantalla es el turno, y hasta cuándo. */
  readonly pantalla: string | null;
  readonly turnoHasta: Date | null;
  /** Cuándo toca la siguiente vuelta. */
  readonly siguienteEn: Date | null;
  /** Cuándo llega la siguiente mesa. */
  readonly llegaEn: Date | null;
  /** Hasta dónde ya hay ventas. Nulo: nunca se ha movido. */
  readonly hechoHasta: Date | null;
  /** El aparato con el que cobra. */
  readonly terminalId: string | null;
  readonly detenido: string | null;
}

/** `apartar`: va de una vuelta en una, aunque dos pantallas la manden a la vez. */
export async function leerMarcha(tx: Transaccion, organizacionId: string, apartar = false): Promise<Marcha | null> {
  const fila = await tx
    .selectFrom('demostracion_marcha')
    .select([
      'ritmo',
      'pantalla',
      'turno_hasta as turnoHasta',
      'siguiente_en as siguienteEn',
      'llega_en as llegaEn',
      'hecho_hasta as hechoHasta',
      'terminal_id as terminalId',
      'detenido',
    ])
    .where('organizacion_id', '=', organizacionId)
    .$if(apartar, (una) => una.forUpdate())
    .executeTakeFirst();
  return fila ?? null;
}

/**
 * Aparta la pareja entera: la marcha es una sola para los dos. Quitar la marca también la aparta, así que si alguien la estaba
 * quitando, aquí se espera y contesta nulo: desde ese momento es un negocio como cualquier otro, y nada de lo del otro lado le toca.
 */
export async function apartarPareja(tx: Transaccion, organizacionId: string): Promise<Marca | null> {
  const marca = await leerMarca(tx, organizacionId);
  if (marca === null) return null;
  return (await leerMarcha(tx, marca.esViva ? organizacionId : marca.parejaId, true)) && marca;
}

export async function escribirMarcha(
  tx: Transaccion,
  organizacionId: string,
  cambio: Updateable<Esquema['demostracion_marcha']>,
): Promise<void> {
  await tx.updateTable('demostracion_marcha').set(cambio).where('organizacion_id', '=', organizacionId).execute();
}

const NOMBRES_DEL_APARATO = ['Demostración', 'Demostración (sola)', 'Demostración (automática)'];

/** El aparato del modo automático. Sin darse de alta: no sale en la lista de aparatos ni abre sesión. */
export async function crearAparato(tx: Transaccion, organizacionId: string, sucursalId: string): Promise<string> {
  for (const nombre of NOMBRES_DEL_APARATO) {
    const fila = await tx
      .insertInto('terminales')
      .values({ organizacion_id: organizacionId, sucursal_id: sucursalId, nombre })
      .onConflict((choque) => choque.doNothing())
      .returning('id')
      .executeTakeFirst();
    if (fila !== undefined) return fila.id;
  }
  throw new Error('No se encontró un nombre libre para el aparato de la demostración.');
}

export interface CuentaQueToca {
  readonly cuentaId: string;
  readonly sigue: string;
  readonly tocaEn: Date;
  readonly huella: string;
  readonly plan: unknown;
}

/** Las que ya les toca algo, la más atrasada primero. */
export async function porTocar(
  tx: Transaccion,
  organizacionId: string,
  hasta: Date,
  tope: number,
): Promise<readonly CuentaQueToca[]> {
  const { rows } = await sql<CuentaQueToca>`
    select orden_id as "cuentaId", sigue, toca_en as "tocaEn", huella, plan from demostracion_cuentas
     where organizacion_id = ${organizacionId} and sigue is not null and toca_en <= ${hasta}
     order by toca_en, orden_id limit ${tope}
  `.execute(tx);
  return rows;
}

export interface LoQueVa {
  /** Mesas con una cuenta suya. */
  readonly mesas: number;
  readonly proximaEn: Date | null;
}

export async function loQueVa(tx: Transaccion, organizacionId: string): Promise<LoQueVa> {
  const { rows } = await sql<LoQueVa>`
    select count(*) filter (where o.mesa_id is not null)::int as mesas, min(c.toca_en) as "proximaEn"
      from demostracion_cuentas c join ordenes o on o.id = c.orden_id
     where c.organizacion_id = ${organizacionId} and c.sigue is not null
  `.execute(tx);
  return rows[0] ?? { mesas: 0, proximaEn: null };
}

/** Cuántas de sus cuentas se abrieron desde esa hora. */
export async function cuantasDesde(tx: Transaccion, organizacionId: string, desde: Date): Promise<number> {
  const { rows } = await sql<{ cuantas: number }>`
    select count(*)::int as cuantas from ordenes o join demostracion_cuentas c on c.orden_id = o.id
     where o.organizacion_id = ${organizacionId} and o.created_at >= ${desde}
  `.execute(tx);
  return rows[0]?.cuantas ?? 0;
}

/** Deja anotado qué le toca y cómo quedó la cuenta. */
export async function anotarCuenta(
  tx: Transaccion,
  organizacionId: string,
  cuenta: { readonly cuentaId: string; readonly sigue: string | null; readonly tocaEn: Date | null; readonly plan: unknown },
): Promise<void> {
  const huella = (await huellasDe(tx, organizacionId, [cuenta.cuentaId])).get(cuenta.cuentaId) ?? '';
  const fila = { sigue: cuenta.sigue, toca_en: cuenta.tocaEn, huella, plan: JSON.stringify(cuenta.plan) };
  await tx
    .insertInto('demostracion_cuentas')
    .values({ orden_id: cuenta.cuentaId, organizacion_id: organizacionId, ...fila })
    .onConflict((choque) => choque.column('orden_id').doUpdateSet(fila))
    .execute();
}

/** Alguien la tocó, o ya no se puede seguir: es de quien trabaja aquí, y no se vuelve a mover sola. */
export async function soltarCuenta(tx: Transaccion, organizacionId: string, cuentaId: string): Promise<void> {
  await tx
    .deleteFrom('demostracion_cuentas')
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .execute();
}

/** Cómo está cada cuenta, en una palabra: si alguien le hace algo, cambia. */
export async function huellasDe(
  tx: Transaccion,
  organizacionId: string,
  cuentaIds: readonly string[],
): Promise<ReadonlyMap<string, string>> {
  if (cuentaIds.length === 0) return new Map();
  const { rows } = await sql<{ id: string; huella: string }>`
    select o.id, md5(jsonb_build_array(
             o.estado, o.version, o.mesa_id, o.union_id, o.empleado_atiende_id, o.cliente_id, o.cliente_nombre, o.nombre_pedido,
             o.personas, o.descuento_centavos, o.total_centavos,
             (select jsonb_agg(jsonb_build_array(l.id, l.cantidad, l.estado_preparacion, l.anulada_en is null) order by l.id)
                from orden_lineas l where l.orden_id = o.id),
             (select jsonb_agg(jsonb_build_array(i.id, i.estado) order by i.id)
                from comandas c join comanda_items i on i.comanda_id = c.id where c.orden_id = o.id),
             (select jsonb_agg(p.id order by p.id) from pagos p where p.orden_id = o.id),
             (select count(*) from portal_visitas v where v.orden_id = o.id)
           )::text) as huella
      from ordenes o where o.organizacion_id = ${organizacionId} and o.id = any(${cuentaIds}::uuid[])
  `.execute(tx);
  return new Map(rows.map(({ id, huella }) => [id, huella]));
}

/** ¿La mesa sigue por limpiar desde esa cuenta, sin que nadie la haya tocado? */
export async function siguePorLimpiar(tx: Transaccion, organizacionId: string, mesaId: string, cuentaId: string): Promise<boolean> {
  const { rows } = await sql<{ sigue: boolean }>`
    select m.estado = 'limpieza' and m.orden_activa_id is null and e.orden_id = ${cuentaId} as sigue
      from mesas m
      cross join lateral (select v.orden_id from eventos_mesa v where v.mesa_id = m.id order by v.ocurrido_en desc, v.id desc limit 1) e
     where m.organizacion_id = ${organizacionId} and m.id = ${mesaId} and m.activa and m.unida_a_mesa_id is null
  `.execute(tx);
  return rows[0]?.sigue ?? false;
}

export interface MesaDelSalon {
  readonly id: string;
  readonly numero: number;
  readonly capacidad: number;
  readonly zona: string | null;
  /** Nadie la usa ni la espera: ni gente, ni reserva, ni un teléfono con su código abierto. */
  readonly sePuede: boolean;
  /** De quién es siempre. */
  readonly deFijoId: string | null;
}

/** Las mesas donde se podría sentar gente, con sus reservas de ese día. */
export async function mesasDelSalon(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  dia: string,
): Promise<readonly MesaDelSalon[]> {
  const { rows } = await sql<MesaDelSalon>`
    select m.id, m.numero, m.capacidad, z.nombre as zona, m.empleado_asignado_id as "deFijoId",
           m.estado = 'libre' and m.orden_activa_id is null and m.unida_a_mesa_id is null
           and not exists (select 1 from mesas u where u.unida_a_mesa_id = m.id and u.activa)
           and not exists (select 1 from uniones_mesa u where u.mesa_principal_id = m.id and u.cerrada_en is null)
           and not exists (select 1 from reservas_mesa r where r.mesa_id = m.id and r.estado = 'apartada' and r.dia = ${dia}::date)
           and not exists (select 1 from portal_visitas v where v.mesa_id = m.id and v.cerrada_en is null) as "sePuede"
      from mesas m left join zonas z on z.id = m.zona_id
     where m.organizacion_id = ${organizacionId} and m.sucursal_id = ${sucursalId} and m.activa
       and not exists (select 1 from mesas_fuera_de_servicio f where f.mesa_id = m.id and f.hasta is null)
       and not exists (select 1 from secciones_cerradas c
                        where c.zona_id = m.zona_id and c.sucursal_id = m.sucursal_id and c.hasta is null)
     order by m.numero, m.id
  `.execute(tx);
  return rows;
}

export interface DelEquipo {
  readonly empleoId: string;
  readonly identidadId: string;
  readonly nombre: string;
  readonly rol: Rol;
  /** Alguien está usando su sesión en este momento. */
  readonly dentro: boolean;
}

/** Quienes trabajan hoy en la sucursal. */
export async function equipo(tx: Transaccion, organizacionId: string, sucursalId: string, ahora: Date): Promise<readonly DelEquipo[]> {
  const { rows } = await sql<DelEquipo>`
    select e.id as "empleoId", i.id as "identidadId", p.nombre, e.rol,
           exists (select 1 from sesiones s where s.empleo_id = e.id and s.organizacion_id = e.organizacion_id
                      and s.revocada_en is null and s.expira_en > ${ahora}) as dentro
      from empleos e
      join identidades i on i.persona_id = e.persona_id and i.activa
      join personas p on p.id = e.persona_id
      join organizaciones o on o.id = e.organizacion_id
     where e.organizacion_id = ${organizacionId} and e.activo and (e.sucursal_id is null or e.sucursal_id = ${sucursalId})
       and (e.vigente_hasta is null or e.vigente_hasta >= (${ahora}::timestamptz at time zone o.zona_horaria)::date)
     order by e.created_at, e.id
  `.execute(tx);
  return rows;
}

/** Todo lo que se vende. Qué se puede pedir hoy lo dice `leerPlatillos`. */
export async function loQueSeVende(tx: Transaccion, organizacionId: string): Promise<readonly string[]> {
  const filas = await tx
    .selectFrom('productos')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('activo', '=', true)
    .where('destino', '=', 'venta')
    .orderBy('id')
    .execute();
  return filas.map(({ id }) => id);
}

export interface LoVendido {
  readonly ventas: number;
  readonly dineroCentavos: bigint;
  readonly abiertas: number;
  readonly cortes: number;
  readonly carta: number;
  readonly mesas: number;
  readonly equipo: number;
}

const PAGADAS = sql.raw(`('pagada', 'parcialmente_reembolsada', 'reembolsada')`);

/** Cuánto se iría al reiniciar. El dinero es el de las cuentas cobradas, sin su propina. */
export async function loVendido(tx: Transaccion, organizacionId: string): Promise<LoVendido> {
  const { rows } = await sql<LoVendido>`
    select count(*) filter (where o.estado in ${PAGADAS})::int as ventas,
           coalesce(sum(o.total_centavos) filter (where o.estado in ${PAGADAS}), 0)::bigint as "dineroCentavos",
           count(*) filter (where o.estado not in ${PAGADAS} and o.estado <> 'cancelada')::int as abiertas,
           (select count(*) from sesiones_caja s where s.organizacion_id = ${organizacionId} and s.cerrada_en is not null)::int as cortes,
           (select count(*) from productos p where p.organizacion_id = ${organizacionId} and p.activo and p.destino = 'venta')::int as carta,
           (select count(*) from mesas m where m.organizacion_id = ${organizacionId} and m.activa)::int as mesas,
           (select count(*) from empleos e where e.organizacion_id = ${organizacionId} and e.activo)::int as equipo
      from ordenes o where o.organizacion_id = ${organizacionId}
  `.execute(tx);
  const [cuanto] = rows;
  if (cuanto === undefined) throw new Error('No se pudo contar lo vendido.');
  return cuanto;
}

/** Quita lo vendido y deja lo demás. La base comprueba por su cuenta que sea de demostración. */
export async function reiniciar(
  tx: Transaccion,
  organizacionId: string,
  { ahora, primeraCuenta, primerCorte }: { readonly ahora: Date; readonly primeraCuenta: number; readonly primerCorte: number },
): Promise<void> {
  await sql`select public.reiniciar_demostracion(${organizacionId}, ${ahora}, ${primeraCuenta}, ${primerCorte})`.execute(tx);
}

/** Quita hasta `tope` cuentas de las que se movieron solas antes de esa fecha. Devuelve cuántas. */
export async function podar(tx: Transaccion, organizacionId: string, antes: Date, tope: number): Promise<number> {
  const { rows } = await sql<{ cuantas: number }>`
    select public.podar_demostracion(${organizacionId}, ${antes}, ${tope}) as cuantas
  `.execute(tx);
  return rows[0]?.cuantas ?? 0;
}

/** Lo que dejó cada vuelta para no repetirse y para saber quién la mandó: a los días ya no dice nada. */
export async function olvidarVueltas(tx: Transaccion, organizacionId: string, accion: string, antes: Date): Promise<void> {
  await tx
    .deleteFrom('comandos_ejecutados')
    .where('organizacion_id', '=', organizacionId)
    .where('comando', '=', accion)
    .where('created_at', '<', antes)
    .execute();
  await tx
    .deleteFrom('auditoria')
    .where('organizacion_id', '=', organizacionId)
    .where('accion', '=', accion)
    .where('created_at', '<', antes)
    .execute();
}

export interface Anotado {
  readonly identidadId: string;
  readonly terminalId: string;
  readonly accion: string;
  readonly entidad: string;
  readonly entidadId: string | null;
  readonly correlationId: string;
  readonly payload: unknown;
  readonly en: Date;
}

/** Los renglones de Registros de lo que se movió solo, con la hora en que pasó y no la de cuando se escribió. */
export async function anotar(tx: Transaccion, organizacionId: string, anotados: readonly Anotado[]): Promise<void> {
  if (anotados.length === 0) return;
  await sql`
    insert into auditoria (organizacion_id, identidad_id, terminal_id, accion, entidad, entidad_id, payload, correlation_id, created_at)
    select ${organizacionId}, x."identidadId", x."terminalId", x.accion, x.entidad, x."entidadId", x.payload, x."correlationId", x.en
      from jsonb_to_recordset(${JSON.stringify(anotados)}::jsonb)
           as x ("identidadId" uuid, "terminalId" uuid, accion text, entidad text, "entidadId" uuid, payload jsonb, "correlationId" uuid, en timestamptz)
  `.execute(tx);
}

export interface GastoDeUnDia {
  readonly insumoId: string;
  readonly unidad: string;
  /** Lo que se gasta en un día vendiendo. */
  readonly alDia: string;
  readonly hay: string;
}

/** De los insumos que se vienen gastando, cuánto al día y cuánto hay. */
export async function gastoAlDia(
  tx: Transaccion,
  organizacionId: string,
  almacenId: string,
  desde: Date,
  dias: number,
): Promise<readonly GastoDeUnDia[]> {
  const { rows } = await sql<GastoDeUnDia>`
    select g.insumo_id as "insumoId", i.unidad_base as unidad, (g.salio / ${dias})::text as "alDia", coalesce(e.cantidad, 0)::text as hay
      from (select m.insumo_id, -sum(m.cantidad) as salio from movimientos_stock m
             where m.organizacion_id = ${organizacionId} and m.almacen_id = ${almacenId}
               and m.tipo = 'salida_venta' and m.created_at >= ${desde}
             group by m.insumo_id having sum(m.cantidad) < 0) g
      join insumos i on i.id = g.insumo_id and i.lleva_cuenta
      left join existencias e on e.organizacion_id = ${organizacionId} and e.almacen_id = ${almacenId} and e.insumo_id = g.insumo_id
     order by g.insumo_id
  `.execute(tx);
  return rows;
}

/** Corre algo que puede no poderse, sin perder lo de antes: si falla, sólo se deshace eso. */
export async function aparte<T>(tx: Transaccion, fn: () => Promise<T>): Promise<T> {
  await sql`savepoint aparte`.execute(tx);
  try {
    const salida = await fn();
    await sql`release savepoint aparte`.execute(tx);
    return salida;
  } catch (error) {
    await sql`rollback to savepoint aparte`.execute(tx);
    await sql`release savepoint aparte`.execute(tx);
    throw error;
  }
}

export interface FinDeCaja {
  /** Lo último que entró o salió de ella. */
  readonly ultimoEn: Date;
  /** La hora de cerrar de su día, y cuando ese día se acaba. */
  readonly cierreEn: Date;
  readonly seAcabaEn: Date;
}

/** Cuándo se cortaría la caja de un día que ya pasó. */
export async function finDeCaja(
  tx: Transaccion,
  organizacionId: string,
  cajaId: string,
  { zona, horaCambio, cierre }: { readonly zona: string; readonly horaCambio: string; readonly cierre: string },
): Promise<FinDeCaja | null> {
  const { rows } = await sql<FinDeCaja>`
    select greatest(s.abierta_en,
                    (select max(p.created_at) from pagos p where p.sesion_caja_id = s.id),
                    (select max(m.created_at) from movimientos_caja m where m.sesion_caja_id = s.id)) as "ultimoEn",
           (d.dia + ${cierre}::time) at time zone ${zona} as "cierreEn",
           (d.dia + 1 + ${horaCambio}::time) at time zone ${zona} as "seAcabaEn"
      from sesiones_caja s
      cross join lateral (select coalesce(s.dia_de_trabajo, ((s.abierta_en at time zone ${zona}) - ${horaCambio}::time)::date) as dia) d
     where s.organizacion_id = ${organizacionId} and s.id = ${cajaId}
  `.execute(tx);
  return rows[0] ?? null;
}

export interface PropinaEntregable {
  /** La persona, o «cocina»: su parte es de todos los que cocinan. */
  readonly a: string;
  readonly centavos: bigint;
  /** De qué cuentas es. */
  readonly cuentas: readonly string[];
}

/**
 * La propina que cobró el modo automático y todavía se debe, también la de otros días. La de una cuenta que alguien atendió a mano
 * no: ésa la entrega la gente.
 */
export async function propinasEntregables(tx: Transaccion, donde: Donde): Promise<readonly PropinaEntregable[]> {
  const { rows } = await sql<PropinaEntregable>`
    select q.a, sum(q.centavos)::bigint as centavos, array_agg(distinct v.orden_id) as cuentas
      from (${pendientes(donde)}) v
      cross join lateral (values (v.atiende::text, ${faltaSuya}), ('cocina', v.falta - ${faltaSuya})) as q(a, centavos)
     where q.a is not null and q.centavos > 0 and exists (select 1 from demostracion_cuentas c where c.orden_id = v.orden_id)
     group by q.a order by q.a = 'cocina', 2 desc, 1
  `.execute(tx);
  return rows;
}
