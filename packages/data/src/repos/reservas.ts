import type { Transaccion } from '../cliente.ts';

/** Las reservas y las mesas fuera de servicio. Se escriben con la mesa ya apartada. */

export async function crear(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly mesaId: string;
    readonly dia: string;
    readonly hora: string;
    readonly nombre: string;
    readonly personas: number;
    readonly empleadoId: string;
    readonly ahora: Date;
  },
): Promise<string> {
  const { id } = await tx
    .insertInto('reservas_mesa')
    .values({
      organizacion_id: datos.organizacionId,
      sucursal_id: datos.sucursalId,
      mesa_id: datos.mesaId,
      dia: datos.dia,
      hora: datos.hora,
      nombre: datos.nombre,
      personas: datos.personas,
      empleado_id: datos.empleadoId,
      creada_en: datos.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** `sentada`: llegaron. `cancelada`: ya no vienen. */
export async function cerrar(
  tx: Transaccion,
  organizacionId: string,
  reservaId: string,
  como: 'sentada' | 'cancelada',
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('reservas_mesa')
    .set({ estado: como, cerrada_en: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', reservaId)
    .where('estado', '=', 'apartada')
    .execute();
}

export async function mover(
  tx: Transaccion,
  organizacionId: string,
  reservaId: string,
  mesaId: string,
): Promise<void> {
  await tx
    .updateTable('reservas_mesa')
    .set({ mesa_id: mesaId })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', reservaId)
    .where('estado', '=', 'apartada')
    .execute();
}

export async function sacarDeServicio(
  tx: Transaccion,
  datos: {
    readonly organizacionId: string;
    readonly sucursalId: string;
    readonly mesaId: string;
    readonly motivo: string;
    readonly empleadoId: string;
    readonly ahora: Date;
  },
): Promise<void> {
  await tx
    .insertInto('mesas_fuera_de_servicio')
    .values({
      organizacion_id: datos.organizacionId,
      sucursal_id: datos.sucursalId,
      mesa_id: datos.mesaId,
      motivo: datos.motivo,
      empleado_id: datos.empleadoId,
      desde: datos.ahora,
    })
    .execute();
}

export async function regresarAServicio(
  tx: Transaccion,
  organizacionId: string,
  fueraId: string,
  empleadoId: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('mesas_fuera_de_servicio')
    .set({ hasta: ahora, empleado_regresa_id: empleadoId })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', fueraId)
    .where('hasta', 'is', null)
    .execute();
}
