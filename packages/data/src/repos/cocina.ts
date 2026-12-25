import type { CocinaEnPantalla } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { prometidaDe } from './para-llevar.ts';
import { medidaDe, pesoDe, type Renglon } from './renglones.ts';

/** Las comandas y sus platillos. Se escriben con su cuenta ya apartada. */

export type EstadoGuardado = 'pendiente' | 'en_preparacion' | 'listo' | 'entregado' | 'cancelado';

export interface PlatilloEnCocina {
  readonly id: string;
  readonly comandaId: string;
  readonly renglonId: string | null;
  readonly estado: EstadoGuardado;
}

/** Los de todas las comandas de la cuenta. */
export async function platillosDeLaCuenta(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<readonly PlatilloEnCocina[]> {
  const filas = await tx
    .selectFrom('comanda_items as i')
    .innerJoin('comandas as c', 'c.id', 'i.comanda_id')
    .select([
      'i.id',
      'i.comanda_id as comandaId',
      'i.orden_linea_id as renglonId',
      'i.estado',
    ])
    .where('c.organizacion_id', '=', organizacionId)
    .where('c.orden_id', '=', cuentaId)
    .orderBy('i.id')
    .execute();
  return filas.map((fila) => ({ ...fila, estado: fila.estado as EstadoGuardado }));
}

/** La siguiente ronda de una cuenta: con ella apartada, dos envíos no toman la misma. */
export async function siguienteRonda(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<number> {
  const { ronda } = await tx
    .selectFrom('comandas')
    .select((eb) => eb.fn.coalesce(eb.fn.max('ronda'), eb.val(0)).as('ronda'))
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .executeTakeFirstOrThrow();
  return Number(ronda) + 1;
}

export interface ComandaNueva {
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly cuentaId: string;
  readonly mesaId: string | null;
  readonly area: 'cocina' | 'barra';
  readonly estacion: { readonly id: string; readonly nombre: string; readonly color: string };
  readonly ronda: number;
  /** Quien la mandó. Nulo: la mandó la mesa y nadie la atiende todavía. */
  readonly empleadoId: string | null;
  readonly origen: 'mesero' | 'portal_qr';
  readonly ahora: Date;
  readonly platillos: readonly PlatilloNuevo[];
}

export interface PlatilloNuevo
  extends Pick<Renglon, 'productoId' | 'nombre' | 'cantidad' | 'nota' | 'tipoVenta' | 'medida' | 'peso' | 'paraLlevar'> {
  readonly renglonId: string;
}

export async function crearComanda(tx: Transaccion, nueva: ComandaNueva): Promise<string> {
  const { id } = await tx
    .insertInto('comandas')
    .values({
      organizacion_id: nueva.organizacionId,
      sucursal_id: nueva.sucursalId,
      orden_id: nueva.cuentaId,
      mesa_id: nueva.mesaId,
      area: nueva.area,
      estacion_preparacion_id: nueva.estacion.id,
      estacion_nombre: nueva.estacion.nombre,
      estacion_color: nueva.estacion.color,
      ronda: nueva.ronda,
      empleado_responsable_id: nueva.empleadoId,
      origen: nueva.origen,
      created_at: nueva.ahora,
      updated_at: nueva.ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  await tx
    .insertInto('comanda_items')
    .values(
      nueva.platillos.map((platillo, i) => ({
        organizacion_id: nueva.organizacionId,
        comanda_id: id,
        orden_linea_id: platillo.renglonId,
        producto_id: platillo.productoId,
        producto_nombre: platillo.nombre,
        cantidad: platillo.cantidad,
        notas: platillo.nota,
        tipo_venta: platillo.tipoVenta,
        nombre_porcion: platillo.medida?.nombre ?? null,
        cantidad_variable: platillo.peso === null ? null : String(platillo.peso.cuanto),
        unidad_variable: platillo.peso?.unidad ?? null,
        para_llevar: platillo.paraLlevar,
        orden_visual: i,
        created_at: nueva.ahora,
        updated_at: nueva.ahora,
      })),
    )
    .execute();
  return id;
}

/** Pone unos platillos en un estado, con su hora. Al regresar uno, deja de estar listo. */
export async function escribirPlatillos(
  tx: Transaccion,
  organizacionId: string,
  ids: readonly string[],
  estado: EstadoGuardado,
  ahora: Date,
): Promise<void> {
  if (ids.length === 0) return;
  const terminado = estado === 'listo' || estado === 'entregado';
  await tx
    .updateTable('comanda_items')
    .set({
      estado,
      updated_at: ahora,
      ...(estado === 'cancelado'
        ? {}
        : { iniciado_en: sql<Date>`coalesce(iniciado_en, ${ahora})` }),
      ...(terminado
        ? { listo_en: sql<Date>`coalesce(listo_en, greatest(iniciado_en, ${ahora}))` }
        : estado === 'en_preparacion'
          ? { listo_en: null }
          : {}),
    })
    .where('organizacion_id', '=', organizacionId)
    .where('id', 'in', [...ids])
    .execute();
}

/** Cómo va una comanda según sus platillos; sus horas salen de ellos. */
export async function escribirComanda(
  tx: Transaccion,
  organizacionId: string,
  comandaId: string,
  estado: EstadoGuardado,
  ahora: Date,
): Promise<void> {
  await sql`
    update comandas c
       set estado = ${estado === 'pendiente' ? 'nuevo' : estado},
           iniciada_en = t.iniciada,
           lista_en = case when ${estado} in ('listo', 'entregado') then t.lista end,
           entregada_en = case when ${estado} = 'entregado'
                               then coalesce(c.entregada_en, greatest(t.lista, ${ahora}::timestamptz)) end,
           updated_at = ${ahora}
      from (select min(iniciado_en) as iniciada, max(listo_en) as lista
              from comanda_items where comanda_id = ${comandaId} and estado <> 'cancelado') t
     where c.id = ${comandaId} and c.organizacion_id = ${organizacionId}
       and (c.estado <> ${estado === 'pendiente' ? 'nuevo' : estado}
            or c.iniciada_en is distinct from t.iniciada)
  `.execute(tx);
}

/** Cómo va cada renglón en la cocina. */
export async function escribirRenglones(
  tx: Transaccion,
  organizacionId: string,
  renglones: readonly { readonly id: string; readonly estado: EstadoGuardado }[],
  ahora: Date,
): Promise<void> {
  if (renglones.length === 0) return;
  await sql`
    update orden_lineas l set estado_preparacion = n.estado, updated_at = ${ahora}
      from unnest(${renglones.map((r) => r.id)}::uuid[],
                  ${renglones.map((r) => r.estado)}::text[]) as n(id, estado)
     where l.id = n.id and l.organizacion_id = ${organizacionId} and l.estado_preparacion <> n.estado
  `.execute(tx);
}

/** Las comandas siguen a su cuenta cuando cambia de mesa. */
export async function cambiarDeMesa(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  mesaId: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('comandas')
    .set({ mesa_id: mesaId, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .execute();
}

/** Lo que falta por servir le toca ahora a otra persona. */
export async function cambiarDeResponsable(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
  empleadoId: string,
  ahora: Date,
): Promise<void> {
  await tx
    .updateTable('comandas')
    .set({ empleado_responsable_id: empleadoId, updated_at: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('orden_id', '=', cuentaId)
    .where('estado', 'in', ['nuevo', 'en_preparacion', 'listo'])
    .execute();
}

/** Lo que la cocina de una sucursal tiene en curso, y lo servido desde `desde`. */
export async function cocinaEnCurso(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  empleadoId: string,
  desde: Date,
  zona: string,
): Promise<CocinaEnPantalla> {
  const { rows } = await sql<CocinaEnPantalla>`
    select coalesce(json_agg(json_build_object(
             'id', c.id, 'cuentaId', c.orden_id, 'mesa', m.numero, 'ronda', c.ronda,
             'paraLlevar', case when o.canal = 'llevar' and c.mesa_id is null and o.numero_pedido is not null
               then json_build_object('numero', o.numero_pedido, 'nombre', o.nombre_pedido,
                                      'prometida', ${prometidaDe(zona)}) end,
             'estacion', json_build_object('id', c.estacion_preparacion_id,
                                           'nombre', coalesce(c.estacion_nombre, 'Cocina'),
                                           'color', coalesce(c.estacion_color, '#4A5568')),
             'atiende', p.nombre, 'esMia', coalesce(o.empleado_atiende_id = ${empleadoId}, false),
             'estado', case c.estado when 'nuevo' then 'pendiente' else c.estado end,
             'cobrada', o.estado in ('pagada', 'reembolsada'),
             'entro', to_char(c.created_at at time zone 'UTC', ${UTC}),
             'empezo', to_char(c.iniciada_en at time zone 'UTC', ${UTC}),
             'salio', to_char(c.lista_en at time zone 'UTC', ${UTC}),
             'servida', to_char(c.entregada_en at time zone 'UTC', ${UTC}),
             'platillos', (select json_agg(json_build_object(
                                    'id', i.id, 'renglonId', i.orden_linea_id, 'nombre', i.producto_nombre,
                                    'cantidad', i.cantidad, 'opciones', coalesce(l.opciones, '[]'::jsonb),
                                    'medida', ${medidaDe('i', 'l.medida_id')}, 'peso', ${pesoDe('i')},
                                    'paraLlevar', i.para_llevar,
                                    'nota', i.notas, 'estado', i.estado) order by i.orden_visual, i.id)
                             from comanda_items i left join orden_lineas l on l.id = i.orden_linea_id
                            where i.comanda_id = c.id)
           ) order by c.created_at, c.id), '[]') as comandas
      from comandas c
      join ordenes o on o.id = c.orden_id and o.organizacion_id = c.organizacion_id
      left join mesas m on m.id = c.mesa_id
      left join empleos e on e.id = o.empleado_atiende_id
      left join personas p on p.id = e.persona_id
     where c.organizacion_id = ${organizacionId} and c.sucursal_id = ${sucursalId}
       and (c.estado in ('nuevo', 'en_preparacion', 'listo')
            or (c.estado = 'entregado' and c.entregada_en >= ${desde}))
  `.execute(tx);
  return rows[0] ?? { comandas: [] };
}

const UTC = sql.raw(`'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'`);
