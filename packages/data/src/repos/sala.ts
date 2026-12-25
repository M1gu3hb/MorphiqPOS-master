import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Las mesas al cambiarlas: apartarlas, escribirlas y anotar lo que les pasó. Para verlas, `salon.ts`. */

export interface ReservaDeMesa {
  readonly id: string;
  /** El día de trabajo, `AAAA-MM-DD`. */
  readonly dia: string;
  readonly hora: string;
  readonly nombre: string;
  readonly personas: number;
}

export interface MesaApartada {
  readonly id: string;
  readonly sucursalId: string;
  readonly numero: number;
  readonly capacidad: number;
  readonly estado: string;
  /** La cuenta abierta. En un grupo sólo la tiene la principal. */
  readonly cuentaId: string | null;
  readonly personas: number;
  readonly ocupadaDesde: Date | null;
  readonly atiendeId: string | null;
  /** La principal de su grupo, o nulo si es ella o si no está unida. */
  readonly unidaA: string | null;
  /** La de ese día de trabajo. */
  readonly reserva: ReservaDeMesa | null;
  readonly fuera: { readonly id: string; readonly motivo: string } | null;
  /** A quien se la pusieron de fijo, sin ver si todavía atiende aquí. */
  readonly deFijoId: string | null;
  /** Cómo se llama su sección, si está cerrada. */
  readonly cerrada: string | null;
}

/**
 * Las mesas pedidas y las de sus grupos, sin apartarlas. Una dada de baja o de otro negocio no sale.
 */
export async function leerMesas(
  tx: Transaccion,
  organizacionId: string,
  mesaIds: readonly string[],
  dia: string,
): Promise<readonly MesaApartada[]> {
  if (mesaIds.length === 0) return [];
  const { rows } = await sql<MesaApartada>`
    with principales as (
      select coalesce(m.unida_a_mesa_id, m.id) as id
        from mesas m
       where m.organizacion_id = ${organizacionId} and m.activa and m.id = any(${mesaIds}::uuid[])
    )
    select m.id, m.sucursal_id as "sucursalId", m.numero, m.capacidad, m.estado,
           m.orden_activa_id as "cuentaId", m.personas_actuales as personas,
           m.ocupada_desde as "ocupadaDesde", m.empleado_atiende_id as "atiendeId",
           m.unida_a_mesa_id as "unidaA",
           (select json_build_object('id', r.id, 'dia', r.dia, 'hora', r.hora, 'nombre', r.nombre,
                                     'personas', r.personas)
              from reservas_mesa r
             where r.mesa_id = m.id and r.estado = 'apartada' and r.dia = ${dia}::date) as reserva,
           (select json_build_object('id', f.id, 'motivo', f.motivo)
              from mesas_fuera_de_servicio f where f.mesa_id = m.id and f.hasta is null) as fuera,
           m.empleado_asignado_id as "deFijoId",
           (select z.nombre from secciones_cerradas c join zonas z on z.id = c.zona_id
             where c.zona_id = m.zona_id and c.sucursal_id = m.sucursal_id and c.hasta is null) as cerrada
      from mesas m
     where m.organizacion_id = ${organizacionId} and m.activa
       and coalesce(m.unida_a_mesa_id, m.id) in (select id from principales)
     order by m.numero
  `.execute(tx);
  return rows;
}

/** El candado de las mesas, siempre por id y DESPUÉS del de sus cuentas. */
export async function bloquearMesas(
  tx: Transaccion,
  organizacionId: string,
  mesaIds: readonly string[],
): Promise<void> {
  await tx
    .selectFrom('mesas')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...mesaIds])
    .orderBy('id')
    .forUpdate()
    .execute();
}

/** Las mesas donde está una cuenta: la suya y las unidas a ella. */
export async function mesasDeLaCuenta(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<readonly string[]> {
  const { rows } = await sql<{ id: string }>`
    select m.id from mesas m
     where m.organizacion_id = ${organizacionId} and m.activa
       and coalesce(m.unida_a_mesa_id, m.id) in (
         select p.id from mesas p
          where p.organizacion_id = ${organizacionId} and p.orden_activa_id = ${cuentaId}
       )
  `.execute(tx);
  return rows.map((fila) => fila.id);
}

export interface CambioDeMesa {
  readonly estado?: string;
  readonly cuentaId?: string | null;
  readonly personas?: number;
  readonly ocupadaDesde?: Date | null;
  readonly atiendeId?: string | null;
  readonly unidaA?: string | null;
}

/** Como `QuienYCuando`, y además lo que la mesa hizo desde su teléfono: ahí no hay empleado. */
export interface AlguienYCuando extends Omit<QuienYCuando, 'empleadoId'> {
  readonly empleadoId: string | null;
}

export interface QuienYCuando {
  readonly organizacionId: string;
  readonly empleadoId: string;
  readonly ahora: Date;
}

/** Cambia una mesa ya apartada y, si cambió de estado, lo anota en `eventos_mesa`. */
export async function escribirMesa(
  tx: Transaccion,
  mesa: MesaApartada,
  cambio: CambioDeMesa,
  { organizacionId, empleadoId, ahora }: AlguienYCuando,
): Promise<void> {
  const queda = { ...mesa, ...cambio };
  await tx
    .updateTable('mesas')
    .set({
      estado: queda.estado,
      orden_activa_id: queda.cuentaId,
      personas_actuales: queda.personas,
      ocupada_desde: queda.ocupadaDesde,
      empleado_atiende_id: queda.atiendeId,
      unida_a_mesa_id: queda.unidaA,
      updated_at: ahora,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', mesa.id)
    .execute();
  if (queda.estado === mesa.estado) return;
  await tx
    .insertInto('eventos_mesa')
    .values({
      organizacion_id: organizacionId,
      sucursal_id: mesa.sucursalId,
      mesa_id: mesa.id,
      orden_id: queda.cuentaId ?? mesa.cuentaId,
      estado_anterior: mesa.estado,
      estado_nuevo: queda.estado,
      personas: queda.personas,
      empleado_id: empleadoId,
      ocurrido_en: ahora,
    })
    .execute();
}

/** La unión abierta de una mesa principal. */
export async function unionAbierta(
  tx: Transaccion,
  organizacionId: string,
  principalId: string,
): Promise<string | null> {
  const fila = await tx
    .selectFrom('uniones_mesa')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('mesa_principal_id', '=', principalId)
    .where('cerrada_en', 'is', null)
    .executeTakeFirst();
  return fila?.id ?? null;
}

export async function abrirUnion(
  tx: Transaccion,
  principal: Pick<MesaApartada, 'id' | 'sucursalId'>,
  cuentaId: string | null,
  { organizacionId, empleadoId, ahora }: QuienYCuando,
): Promise<string> {
  const { id } = await tx
    .insertInto('uniones_mesa')
    .values({
      organizacion_id: organizacionId,
      sucursal_id: principal.sucursalId,
      mesa_principal_id: principal.id,
      orden_id: cuentaId,
      abierta_en: ahora,
      empleado_id: empleadoId,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** `absorbida`: la cuenta que traía esa mesa y que pasó a la de la principal. */
export async function sumarALaUnion(
  tx: Transaccion,
  unionId: string,
  mesaId: string,
  absorbida: string | null,
): Promise<void> {
  await tx
    .insertInto('union_mesa_miembros')
    .values({ union_id: unionId, mesa_id: mesaId, orden_absorbida_id: absorbida })
    .execute();
}

/** Una mesa deja el grupo y las demás siguen. Que estuvo queda en los movimientos de la cuenta. */
export async function sacarDeLaUnion(tx: Transaccion, unionId: string, mesaId: string): Promise<void> {
  await tx
    .deleteFrom('union_mesa_miembros')
    .where('union_id', '=', unionId)
    .where('mesa_id', '=', mesaId)
    .execute();
}

export async function ponerCuentaALaUnion(
  tx: Transaccion,
  organizacionId: string,
  unionId: string,
  cuentaId: string,
): Promise<void> {
  await tx
    .updateTable('uniones_mesa')
    .set({ orden_id: cuentaId })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', unionId)
    .execute();
}

/** Cierra la unión. Un disparador de la base cierra también a sus miembros. */
export async function cerrarUnion(
  tx: Transaccion,
  principalId: string,
  { organizacionId, empleadoId, ahora }: QuienYCuando,
): Promise<void> {
  await tx
    .updateTable('uniones_mesa')
    .set({ cerrada_en: ahora, empleado_cierra_id: empleadoId })
    .where('organizacion_id', '=', organizacionId)
    .where('mesa_principal_id', '=', principalId)
    .where('cerrada_en', 'is', null)
    .execute();
}

/** Lo que le pasó a una cuenta con sus mesas: unión, separación, cambio de mesa… */
export async function anotarMovimiento(
  tx: Transaccion,
  datos: {
    readonly sucursalId: string;
    readonly tipo: 'union' | 'separacion' | 'cambio_mesa' | 'anulacion_linea' | 'division';
    readonly cuentaId: string;
    readonly mesaOrigenId?: string | null;
    readonly mesaDestinoId?: string | null;
    readonly motivo?: string;
    /** Nunca vacío: la base no acepta un movimiento de nada. */
    readonly lineas: readonly Readonly<Record<string, unknown>>[];
  },
  { organizacionId, empleadoId, ahora }: QuienYCuando,
): Promise<void> {
  await tx
    .insertInto('movimientos_cuenta')
    .values({
      organizacion_id: organizacionId,
      sucursal_id: datos.sucursalId,
      tipo: datos.tipo,
      orden_origen_id: datos.cuentaId,
      mesa_origen_id: datos.mesaOrigenId ?? null,
      mesa_destino_id: datos.mesaDestinoId ?? null,
      motivo: datos.motivo ?? null,
      lineas: JSON.stringify(datos.lineas),
      empleado_id: empleadoId,
      created_at: ahora,
    })
    .execute();
}

/** Pasa la atención de una cuenta de una persona a otra y deja escrito cuánto llevaba cada quien. */
export async function relevar(
  tx: Transaccion,
  cuenta: { readonly id: string; readonly sucursalId: string; readonly totalCentavos: bigint },
  sale: string,
  entra: string,
  { organizacionId, ahora }: QuienYCuando,
): Promise<void> {
  const cerrado = await tx
    .updateTable('relevos_atencion')
    .set({
      hasta: ahora,
      // Si se canceló algo, la cuenta puede llevar menos que cuando la recibió.
      consumo_fin_centavos: sql<bigint>`greatest(consumo_inicio_centavos, ${cuenta.totalCentavos})`,
      empleado_releva_id: entra,
    })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuenta.id)
    .where('hasta', 'is', null)
    .executeTakeFirst();
  const tramo = { organizacion_id: organizacionId, sucursal_id: cuenta.sucursalId, orden_id: cuenta.id };
  if (cerrado.numUpdatedRows === 0n) {
    // El primer relevo: el tramo de quien la abrió todavía no estaba escrito.
    await tx
      .insertInto('relevos_atencion')
      .values({
        ...tramo,
        empleado_id: sale,
        desde: ahora,
        hasta: ahora,
        consumo_inicio_centavos: 0n,
        consumo_fin_centavos: cuenta.totalCentavos,
        empleado_releva_id: entra,
      })
      .execute();
  }
  await tx
    .insertInto('relevos_atencion')
    .values({
      ...tramo,
      empleado_id: entra,
      desde: ahora,
      consumo_inicio_centavos: cuenta.totalCentavos,
    })
    .execute();
}

/** Quien sigue trabajando en el negocio y en qué sucursal (nula: en todas). */
export async function empleoActivo(
  tx: Transaccion,
  organizacionId: string,
  empleoId: string,
): Promise<{ readonly rol: string; readonly sucursalId: string | null } | null> {
  const fila = await tx
    .selectFrom('empleos')
    .select(['rol', 'sucursal_id as sucursalId'])
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', empleoId)
    .where('activo', '=', true)
    .executeTakeFirst();
  return fila ?? null;
}

/** Cómo se llama quien tiene ese empleo, aunque ya no trabaje aquí. */
export async function nombreDelEmpleo(
  tx: Transaccion,
  organizacionId: string,
  empleoId: string,
): Promise<string | null> {
  const fila = await tx
    .selectFrom('empleos as e')
    .innerJoin('personas as p', 'p.id', 'e.persona_id')
    .select('p.nombre')
    .where('e.organizacion_id', '=', organizacionId)
    .where('e.id', '=', empleoId)
    .executeTakeFirst();
  return fila?.nombre ?? null;
}

/** De dónde a dónde fue el último cambio de mesa de una cuenta. */
export async function ultimoCambioDeMesa(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<{ readonly de: string | null; readonly a: string | null } | null> {
  const fila = await tx
    .selectFrom('movimientos_cuenta')
    .select(['mesa_origen_id as de', 'mesa_destino_id as a'])
    .where('organizacion_id', '=', organizacionId)
    .where('orden_origen_id', '=', cuentaId)
    .where('tipo', '=', 'cambio_mesa')
    .orderBy('created_at', 'desc')
    .limit(1)
    .executeTakeFirst();
  return fila ?? null;
}

/** Quienes atienden el piso en una sucursal, para pasarles una mesa. */
export async function equipoDelPiso(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  roles: readonly string[],
): Promise<readonly { readonly id: string; readonly nombre: string; readonly rol: string }[]> {
  return tx
    .selectFrom('empleos as e')
    .innerJoin('personas as p', 'p.id', 'e.persona_id')
    .select(['e.id', 'p.nombre', 'e.rol'])
    .where('e.organizacion_id', '=', organizacionId)
    .where('e.activo', '=', true)
    .where('e.rol', 'in', [...roles])
    .where((eb) => eb.or([eb('e.sucursal_id', '=', sucursalId), eb('e.sucursal_id', 'is', null)]))
    .orderBy('p.nombre')
    .execute();
}
