import type { PendienteAlCerrar } from '@morphiqpos/contracts';
import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';

/** Cómo quedó cada corte y cada día al firmarlo. Se guardan y se leen; no se cambian. */

interface Importes {
  readonly cajas: number;
  readonly ventaCentavos: number;
  readonly efectivoCentavos: number;
  readonly tarjetaCentavos: number;
  readonly transferenciaCentavos: number;
  readonly anticipoCentavos: number;
  readonly propinaCentavos: number;
  readonly diferenciaCentavos: number;
}

export interface ResumenNuevo extends Importes {
  /** Nula: es el del día. */
  readonly cajaId: string | null;
  readonly motivo: string | null;
}

type EnCentavos = Exclude<keyof Importes, 'cajas'>;

export interface ResumenGuardado extends Omit<ResumenNuevo, EnCentavos>, Readonly<Record<EnCentavos, bigint>> {
  /** Crece con cada uno que se guarda. */
  readonly id: bigint;
  readonly pendiente: PendienteAlCerrar;
  readonly firmo: string;
  readonly hora: Date;
  readonly corrige: boolean;
}

interface Donde {
  readonly organizacionId: string;
  readonly sucursalId: string;
}

export async function guardarResumenes(
  tx: Transaccion,
  { organizacionId, sucursalId }: Donde,
  comun: {
    readonly fecha: string;
    readonly pendiente: PendienteAlCerrar;
    readonly empleadoId: string;
    readonly ahora: Date;
  },
  resumenes: readonly ResumenNuevo[],
): Promise<void> {
  await tx
    .insertInto('resumenes_de_corte')
    .values(
      resumenes.map((uno) => ({
        organizacion_id: organizacionId,
        sucursal_id: sucursalId,
        dia: comun.fecha,
        sesion_caja_id: uno.cajaId,
        cajas: uno.cajas,
        venta_centavos: BigInt(uno.ventaCentavos),
        efectivo_centavos: BigInt(uno.efectivoCentavos),
        tarjeta_centavos: BigInt(uno.tarjetaCentavos),
        transferencia_centavos: BigInt(uno.transferenciaCentavos),
        anticipo_centavos: BigInt(uno.anticipoCentavos),
        propina_centavos: BigInt(uno.propinaCentavos),
        diferencia_centavos: BigInt(uno.diferenciaCentavos),
        motivo: uno.motivo,
        pendiente: JSON.stringify(comun.pendiente),
        empleado_id: comun.empleadoId,
        creado_en: comun.ahora,
      })),
    )
    .execute();
}

/** El último día que tiene alguno. */
export async function ultimoDiaConResumen(
  tx: Transaccion,
  { organizacionId, sucursalId }: Donde,
): Promise<string | null> {
  const fila = await tx
    .selectFrom('resumenes_de_corte')
    .select('dia')
    .where('organizacion_id', '=', organizacionId)
    .where('sucursal_id', '=', sucursalId)
    .orderBy('dia', 'desc')
    .limit(1)
    .executeTakeFirst();
  return fila?.dia ?? null;
}

/** De cada caja de ese día, el último; y el último del día. En el orden en que se guardaron. */
export async function resumenesDelDia(
  tx: Transaccion,
  { organizacionId, sucursalId }: Donde,
  fecha: string,
): Promise<readonly ResumenGuardado[]> {
  const { rows } = await sql<ResumenGuardado>`
    select * from (
      select distinct on (r.sesion_caja_id) r.id, r.sesion_caja_id as "cajaId", r.cajas,
             r.venta_centavos as "ventaCentavos", r.efectivo_centavos as "efectivoCentavos",
             r.tarjeta_centavos as "tarjetaCentavos", r.transferencia_centavos as "transferenciaCentavos",
             r.anticipo_centavos as "anticipoCentavos", r.propina_centavos as "propinaCentavos",
             r.diferencia_centavos as "diferenciaCentavos", r.motivo, r.pendiente, n.nombre as firmo,
             r.creado_en as hora, count(*) over (partition by r.sesion_caja_id) > 1 as corrige
        from resumenes_de_corte r
        join empleos e on e.id = r.empleado_id
        join personas n on n.id = e.persona_id
       where r.organizacion_id = ${organizacionId} and r.sucursal_id = ${sucursalId} and r.dia = ${fecha}::date
       order by r.sesion_caja_id, r.id desc) v
     order by v.id
  `.execute(tx);
  return rows;
}
