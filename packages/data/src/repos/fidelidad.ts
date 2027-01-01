import { sql } from 'kysely';

import type { Transaccion } from '../cliente.ts';
import { empleoVigente } from './sesion.ts';

/** La tarjeta de cliente frecuente: sus reglas, de quién es y lo que ha pasado con ella. */

export interface ProgramaGuardado {
  readonly programa: unknown;
  readonly caducaDesde: Date | null;
  readonly guardaDesde: Date | null;
  readonly version: number;
}

export async function leerPrograma(tx: Transaccion, organizacionId: string): Promise<ProgramaGuardado | null> {
  const fila = await tx
    .selectFrom('fidelidad_programas')
    .select(['programa', 'caduca_desde as caducaDesde', 'guarda_desde as guardaDesde', 'version'])
    .where('organizacion_id', '=', organizacionId)
    .executeTakeFirst();
  return fila ?? null;
}

/** `version`: la que se tenía a la vista; cero, ninguna. Contesta la nueva, o nulo si ya era otra. */
export async function guardarPrograma(
  tx: Transaccion,
  organizacionId: string,
  { programa, caducaDesde, guardaDesde, version, empleadoId, ahora }: {
    readonly programa: object;
    readonly caducaDesde: Date | null;
    readonly guardaDesde: Date | null;
    readonly version: number;
    readonly empleadoId: string;
    readonly ahora: Date;
  },
): Promise<number | null> {
  const valores = {
    programa: JSON.stringify(programa),
    caduca_desde: caducaDesde,
    guarda_desde: guardaDesde,
    version: version + 1,
    empleado_id: empleadoId,
    updated_at: ahora,
  };
  const fila =
    version === 0
      ? await tx
          .insertInto('fidelidad_programas')
          .values({ organizacion_id: organizacionId, ...valores })
          .onConflict((ya) => ya.column('organizacion_id').doNothing())
          .returning('version')
          .executeTakeFirst()
      : await tx
          .updateTable('fidelidad_programas')
          .set(valores)
          .where('organizacion_id', '=', organizacionId)
          .where('version', '=', version)
          .returning('version')
          .executeTakeFirst();
  return fila?.version ?? null;
}

export async function leerCara(
  tx: Transaccion,
  organizacionId: string,
): Promise<{ readonly cara: unknown; readonly version: number } | null> {
  const fila = await tx
    .selectFrom('fidelidad_caras')
    .select(['cara', 'version'])
    .where('organizacion_id', '=', organizacionId)
    .executeTakeFirst();
  return fila ?? null;
}

/** Igual que las reglas: contesta la versión nueva, o nulo si ya era otra. */
export async function guardarCara(
  tx: Transaccion,
  organizacionId: string,
  { cara, version, empleadoId, ahora }: {
    readonly cara: object;
    readonly version: number;
    readonly empleadoId: string;
    readonly ahora: Date;
  },
): Promise<number | null> {
  const fila = await tx
    .insertInto('fidelidad_caras')
    .values({
      organizacion_id: organizacionId, cara: JSON.stringify(cara), version: 1, empleado_id: empleadoId, updated_at: ahora,
    })
    .onConflict((ya) =>
      ya
        .column('organizacion_id')
        .doUpdateSet({ cara: JSON.stringify(cara), version: version + 1, empleado_id: empleadoId, updated_at: ahora })
        .where('fidelidad_caras.version', '=', version),
    )
    .returning('version')
    .executeTakeFirst();
  return fila?.version ?? null;
}

export interface TarjetaGuardada {
  readonly id: string;
  readonly nombre: string;
  readonly telefono: string;
  readonly alta: Date;
  /** El último código que se leyó. */
  readonly paso: bigint | null;
}

const suTarjeta = (tx: Transaccion, organizacionId: string) =>
  tx
    .selectFrom('fidelidad_tarjetas')
    .select(['id', 'nombre', 'telefono', 'created_at as alta', 'paso'])
    .where('organizacion_id', '=', organizacionId)
    .where('borrada_en', 'is', null)
    .$narrowType<{ nombre: string; telefono: string }>();

export async function leerTarjeta(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
): Promise<TarjetaGuardada | null> {
  return (await suTarjeta(tx, organizacionId).where('id', '=', tarjetaId).executeTakeFirst()) ?? null;
}

/** Con su llave: sólo para hacer o comprobar su enlace. */
export async function leerConLlave(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
): Promise<(TarjetaGuardada & { readonly llave: string }) | null> {
  const fila = await suTarjeta(tx, organizacionId)
    .select('llave')
    .$narrowType<{ llave: string }>()
    .where('id', '=', tarjetaId)
    .executeTakeFirst();
  return fila ?? null;
}

/** La de ese teléfono. Sólo para quien ya comprobó que es suyo. */
export async function leerDelTelefono(
  tx: Transaccion,
  organizacionId: string,
  telefono: string,
): Promise<(TarjetaGuardada & { readonly llave: string }) | null> {
  const fila = await suTarjeta(tx, organizacionId)
    .select('llave')
    .$narrowType<{ llave: string }>()
    .where('telefono', '=', telefono)
    .executeTakeFirst();
  return fila ?? null;
}

/** Contesta su id, o nulo si ese teléfono ya tiene. `aviso` nulo: la hizo el negocio desde su ficha. */
export async function crearTarjeta(
  tx: Transaccion,
  organizacionId: string,
  { llave, nombre, telefono, aviso, ahora }: {
    readonly llave: string;
    readonly nombre: string;
    readonly telefono: string;
    readonly aviso: string | null;
    readonly ahora: Date;
  },
): Promise<string | null> {
  const fila = await tx
    .insertInto('fidelidad_tarjetas')
    .values({ organizacion_id: organizacionId, llave, nombre, telefono, aviso, created_at: ahora })
    .onConflict((ya) => ya.columns(['organizacion_id', 'telefono']).doNothing())
    .returning('id')
    .executeTakeFirst();
  return fila?.id ?? null;
}

/** La aparta: su saldo, sus premios y sus topes se revisan con ella apartada. Va después de la cuenta. */
export async function apartarTarjeta(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
): Promise<TarjetaGuardada | null> {
  return (await suTarjeta(tx, organizacionId).where('id', '=', tarjetaId).forUpdate().executeTakeFirst()) ?? null;
}

/** Le cambia la llave: su enlace y el código fijo de antes ya no dicen de quién es. Lo juntado no se toca. */
export async function ponerLlave(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
  llave: string,
): Promise<void> {
  await tx
    .updateTable('fidelidad_tarjetas')
    .set({ llave })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', tarjetaId)
    .where('borrada_en', 'is', null)
    .execute();
}

export async function apartarPorLlave(
  tx: Transaccion,
  organizacionId: string,
  llave: string,
): Promise<TarjetaGuardada | null> {
  return (await suTarjeta(tx, organizacionId).where('llave', '=', llave).forUpdate().executeTakeFirst()) ?? null;
}

/** También una borrada: cancelar o deshacer no depende de que siga. */
export async function apartarAunqueNoEste(tx: Transaccion, organizacionId: string, tarjetaId: string): Promise<void> {
  await tx
    .selectFrom('fidelidad_tarjetas')
    .select('id')
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', tarjetaId)
    .forUpdate()
    .execute();
}

/** Las de ese teléfono, las que terminan en esas cuatro cifras o las que llevan esas letras en el nombre. */
export async function buscarTarjetas(
  tx: Transaccion,
  organizacionId: string,
  busca: { readonly telefono: string } | { readonly termina: string } | { readonly nombre: string },
  cuantas: number,
): Promise<readonly TarjetaGuardada[]> {
  const es =
    'telefono' in busca
      ? sql<boolean>`telefono = ${busca.telefono}`
      : 'termina' in busca
        ? sql<boolean>`right(telefono, 4) = ${busca.termina}`
        : sql<boolean>`position(clave_texto(${busca.nombre}) in clave_texto(nombre)) > 0`;
  return suTarjeta(tx, organizacionId).where(es).orderBy('nombre').orderBy('id').limit(cuantas).execute();
}

/** ¿Es la tarjeta de alguna de esas personas del equipo? Porque se le anotó, o porque es su teléfono. Nulo: de cualquiera que siga trabajando aquí. */
export async function esDelEquipo(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
  empleoIds: readonly string[] | null,
): Promise<boolean> {
  const { rows } = await sql`
    select 1
      from fidelidad_tarjetas t
      left join empleos suyo on suyo.id = t.empleado_id
      join empleos e on e.organizacion_id = t.organizacion_id
       and case when ${empleoIds}::uuid[] is null then e.activo else e.id = any(${empleoIds}::uuid[]) end
      join personas p on p.id = e.persona_id
     where t.id = ${tarjetaId} and t.organizacion_id = ${organizacionId}
       and (suyo.persona_id = p.id or right(regexp_replace(p.telefono, '\\D', '', 'g'), 10) = t.telefono)
     limit 1
  `.execute(tx);
  return rows.length > 0;
}

/** ¿No trabaja aquí nadie más con uno de esos puestos? Cuenta a quien puede entrar, en cualquier sucursal. */
export async function esLaUnica(
  tx: Transaccion,
  organizacionId: string,
  { empleoId, puestos, ahora }: { readonly empleoId: string; readonly puestos: readonly string[]; readonly ahora: Date },
): Promise<boolean> {
  const { rows } = await sql`
    select 1
      from empleos e
      join organizaciones o on o.id = e.organizacion_id
      join identidades i on i.persona_id = e.persona_id
     where e.organizacion_id = ${organizacionId} and e.rol = any(${puestos}::text[]) and ${empleoVigente(ahora)}
       and e.persona_id is distinct from (select suyo.persona_id from empleos suyo where suyo.id = ${empleoId})
     limit 1
  `.execute(tx);
  return rows.length === 0;
}

/** Contesta si seguía ahí. */
export async function ponerDelEquipo(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
  empleadoId: string | null,
): Promise<boolean> {
  const { numUpdatedRows } = await tx
    .updateTable('fidelidad_tarjetas')
    .set({ empleado_id: empleadoId })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', tarjetaId)
    .where('borrada_en', 'is', null)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
}

/** Cambia de quién dice que es. */
export async function ponerDatosDeTarjeta(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
  datos: { readonly nombre?: string; readonly telefono?: string },
): Promise<void> {
  await tx
    .updateTable('fidelidad_tarjetas')
    .set(datos)
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', tarjetaId)
    .where('borrada_en', 'is', null)
    .execute();
}

/** Si una era de alguien del equipo, la que se queda también: si no, dejaría de pedir a gerencia. */
export async function heredarDelEquipo(
  tx: Transaccion,
  organizacionId: string,
  { de, a }: { readonly de: string; readonly a: string },
): Promise<void> {
  await sql`
    update fidelidad_tarjetas queda set empleado_id = se_va.empleado_id
      from fidelidad_tarjetas se_va
     where queda.organizacion_id = ${organizacionId} and queda.id = ${a} and queda.empleado_id is null
       and se_va.organizacion_id = ${organizacionId} and se_va.id = ${de}`.execute(tx);
}

/**
 * Todo lo que pasó en una tarjeta es ahora de otra, con sus mismos ids: lo que ya sumó o se canjeó sigue contando una vez.
 * Las lecturas con que se canjeó van con su canje, en el mismo paso.
 */
export async function pasarMovimientos(
  tx: Transaccion,
  organizacionId: string,
  { de, a }: { readonly de: string; readonly a: string },
): Promise<void> {
  await sql`
    with leidas as (
      update fidelidad_lecturas set tarjeta_id = ${a}, paso = null
       where organizacion_id = ${organizacionId} and tarjeta_id = ${de} and canje_id is not null)
    update fidelidad_movimientos set tarjeta_id = ${a}, vino_de = coalesce(vino_de, tarjeta_id)
     where organizacion_id = ${organizacionId} and tarjeta_id = ${de}`.execute(tx);
}

const SIN_DATOS = { llave: null, nombre: null, telefono: null, empleado_id: null, paso: null };

/** Quita quién era y apaga su código. Sus movimientos se quedan. Contesta si seguía ahí. */
export async function borrarTarjeta(
  tx: Transaccion,
  organizacionId: string,
  tarjetaId: string,
  ahora: Date,
): Promise<boolean> {
  const { numUpdatedRows } = await tx
    .updateTable('fidelidad_tarjetas')
    .set({ ...SIN_DATOS, borrada_en: ahora })
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', tarjetaId)
    .where('borrada_en', 'is', null)
    .executeTakeFirst();
  return numUpdatedRows > 0n;
}

/**
 * Borra los datos de quien no ha venido desde `sinVenir`, unas cuantas cada vez. Con saldo o premios que le valgan, sólo
 * si tampoco vino desde `vencido` (nulo: a nadie le ha vencido). Contesta de cuáles.
 */
export async function olvidarTarjetas(
  tx: Transaccion,
  organizacionId: string,
  { sinVenir, vencido, de, menos, ahora, cuantas }: {
    readonly sinVenir: Date;
    readonly vencido: Date | null;
    /** Lo que se junta hoy: visitas o puntos. */
    readonly de: string;
    /** La de quien acaba de volver. */
    readonly menos: string;
    readonly ahora: Date;
    readonly cuantas: number;
  },
): Promise<readonly string[]> {
  const vinoDesde = (cuando: Date) => sql`exists (
    select 1 from fidelidad_movimientos m
     where m.tarjeta_id = t.id and m.que in ('visita', 'puntos', 'mano', 'canje') and m.created_at >= ${cuando})`;
  const { rows } = await sql<{ id: string }>`
    update fidelidad_tarjetas
       set llave = null, nombre = null, telefono = null, empleado_id = null, paso = null, borrada_en = ${ahora}
     where id in (
       select t.id from fidelidad_tarjetas t
        where t.organizacion_id = ${organizacionId} and t.borrada_en is null and t.created_at < ${sinVenir} and t.id <> ${menos}
          and not ${vinoDesde(sinVenir)}
          and (${vencido === null ? sql`false` : sql`not ${vinoDesde(vencido)}`} or not (
            coalesce((select sum(m.cuanto) from fidelidad_movimientos m where m.tarjeta_id = t.id and m.de = ${de}), 0) > 0
            or exists (
              select 1 from fidelidad_movimientos g
               where g.tarjeta_id = t.id and g.que = 'gana'
                 and not exists (select 1 from fidelidad_usados u where u.cosa_id = g.id)
                 and not exists (select 1 from fidelidad_movimientos x
                                  where x.sobre_id = g.id and x.que in ('regresa', 'deshace'))
                 and not exists (select 1 from fidelidad_movimientos c
                                  where c.tarjeta_id = t.id and c.que = 'caduca' and c.orden > g.orden))))
        order by t.created_at limit ${cuantas} for update skip locked)
    returning id
  `.execute(tx);
  return rows.map(({ id }) => id);
}

export interface MovimientoGuardado {
  readonly id: string;
  readonly tarjetaId: string;
  readonly cuando: Date;
  readonly dia: string;
  readonly que: string;
  readonly de: string;
  readonly cuanto: number;
  readonly grupo: string;
  readonly sobre: string | null;
  readonly cuentaId: string | null;
  readonly consumo: bigint | null;
  readonly cobrado: bigint | null;
  readonly regla: unknown;
  readonly premio: unknown;
  readonly empleadoId: string | null;
}

/** Todo lo de esas tarjetas, de lo primero a lo último. */
export async function leerMovimientos(
  tx: Transaccion,
  organizacionId: string,
  tarjetaIds: readonly string[],
): Promise<readonly MovimientoGuardado[]> {
  if (tarjetaIds.length === 0) return [];
  return tx
    .selectFrom('fidelidad_movimientos')
    .select([
      'id', 'tarjeta_id as tarjetaId', 'created_at as cuando', 'dia', 'que', 'de', 'cuanto', 'grupo_id as grupo',
      'sobre_id as sobre', 'cuenta_id as cuentaId', 'consumo_centavos as consumo', 'cobrado_centavos as cobrado',
      'regla', 'premio', 'empleado_id as empleadoId',
    ])
    .where('organizacion_id', '=', organizacionId)
    .where('tarjeta_id', 'in', [...tarjetaIds])
    .orderBy('orden')
    .execute();
}

/** Cuántas veces ha sumado a mano esa persona ese día, también lo que se deshizo. */
export async function vecesAMano(
  tx: Transaccion,
  organizacionId: string,
  empleadoId: string,
  dia: string,
): Promise<number> {
  const { cuantas } = await tx
    .selectFrom('fidelidad_movimientos')
    .select(sql<number>`count(*)::int`.as('cuantas'))
    .where('organizacion_id', '=', organizacionId)
    .where('empleado_id', '=', empleadoId)
    .where('dia', '=', dia)
    .where('que', '=', 'mano')
    .executeTakeFirstOrThrow();
  return cuantas;
}

/** De qué tarjeta y de qué cuenta es un movimiento, para apartarlas en su orden. */
export async function dondeEsta(
  tx: Transaccion,
  organizacionId: string,
  movimientoId: string,
): Promise<{ readonly tarjetaId: string; readonly cuentaId: string | null; readonly sucursalId: string } | null> {
  const fila = await tx
    .selectFrom('fidelidad_movimientos')
    .select(['tarjeta_id as tarjetaId', 'cuenta_id as cuentaId', 'sucursal_id as sucursalId'])
    .where('organizacion_id', '=', organizacionId)
    .where('id', '=', movimientoId)
    .executeTakeFirst();
  return fila ?? null;
}

/** A qué tarjeta sumó esa cuenta la última vez, aunque ya se le haya quitado. */
export async function dondeSumo(
  tx: Transaccion,
  organizacionId: string,
  cuentaId: string,
): Promise<{ readonly tarjetaId: string; readonly sucursalId: string } | null> {
  const fila = await tx
    .selectFrom('fidelidad_movimientos')
    .select(['tarjeta_id as tarjetaId', 'sucursal_id as sucursalId'])
    .where('organizacion_id', '=', organizacionId)
    .where('cuenta_id', '=', cuentaId)
    .where('que', 'in', ['visita', 'puntos'])
    .orderBy('orden', 'desc')
    .limit(1)
    .executeTakeFirst();
  return fila ?? null;
}

export interface MovimientoNuevo extends Omit<MovimientoGuardado, 'tarjetaId' | 'cuando' | 'dia' | 'consumo' | 'cobrado' | 'empleadoId'> {
  readonly consumo: number | null;
  readonly cobrado: number | null;
}

export interface DondeSeAnota {
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly tarjetaId: string;
  readonly empleadoId: string | null;
  readonly autorizaId: string | null;
  readonly como: 'codigo' | 'fijo' | 'telefono' | 'ticket' | null;
  readonly motivo: string | null;
  readonly dia: string;
  readonly ahora: Date;
}

const enJson = (valor: unknown) => (valor === null ? null : JSON.stringify(valor));

export async function escribirMovimientos(
  tx: Transaccion,
  donde: DondeSeAnota,
  nuevos: readonly MovimientoNuevo[],
): Promise<void> {
  await tx
    .insertInto('fidelidad_movimientos')
    .values(
      nuevos.map((uno) => ({
        id: uno.id,
        organizacion_id: donde.organizacionId,
        sucursal_id: donde.sucursalId,
        tarjeta_id: donde.tarjetaId,
        que: uno.que,
        de: uno.de,
        cuanto: uno.cuanto,
        grupo_id: uno.grupo,
        sobre_id: uno.sobre,
        cuenta_id: uno.cuentaId,
        consumo_centavos: uno.consumo === null ? null : BigInt(uno.consumo),
        cobrado_centavos: uno.cobrado === null ? null : BigInt(uno.cobrado),
        regla: enJson(uno.regla),
        premio: enJson(uno.premio),
        motivo: donde.motivo,
        como: donde.como,
        empleado_id: donde.empleadoId,
        autoriza_id: donde.autorizaId,
        dia: donde.dia,
        created_at: donde.ahora,
      })),
    )
    .execute();
}

/** Una cuenta suma una vez y un premio se canjea una vez, también si dos aparatos lo piden en el mismo instante. */
export async function usar(
  tx: Transaccion,
  organizacionId: string,
  cosaId: string,
  movimientoId: string,
): Promise<void> {
  await tx
    .insertInto('fidelidad_usados')
    .values({ cosa_id: cosaId, organizacion_id: organizacionId, movimiento_id: movimientoId })
    .execute();
}

/** Lo que usaron esos movimientos se puede volver a usar. */
export async function soltar(
  tx: Transaccion,
  organizacionId: string,
  movimientoIds: readonly string[],
): Promise<void> {
  await tx
    .deleteFrom('fidelidad_usados')
    .where('organizacion_id', '=', organizacionId)
    .where('movimiento_id', 'in', [...movimientoIds])
    .execute();
}

/** Con qué movimiento sumó esa cuenta. */
export async function quienUso(tx: Transaccion, organizacionId: string, cosaId: string): Promise<string | null> {
  const fila = await tx
    .selectFrom('fidelidad_usados')
    .select('movimiento_id as id')
    .where('organizacion_id', '=', organizacionId)
    .where('cosa_id', '=', cosaId)
    .executeTakeFirst();
  return fila?.id ?? null;
}

export interface PremioEnUnaCuenta {
  /** El renglón que salió gratis. */
  readonly renglonId: string;
  readonly cuentaId: string;
  readonly canjeId: string;
  readonly tarjetaId: string;
  readonly sucursalId: string;
}

/** Los premios que se usaron en una cuenta, o el de un renglón. Salen de sus renglones: al unir mesas se van con ellos. */
export async function premiosEnCuenta(
  tx: Transaccion,
  organizacionId: string,
  cual: { readonly cuentaId: string } | { readonly renglonId: string } | { readonly canjeId: string },
): Promise<readonly PremioEnUnaCuenta[]> {
  const es =
    'cuentaId' in cual
      ? sql`l.orden_id = ${cual.cuentaId}`
      : 'renglonId' in cual
        ? sql`l.id = ${cual.renglonId}`
        : sql`u.movimiento_id = ${cual.canjeId}`;
  const { rows } = await sql<PremioEnUnaCuenta>`
    select l.id as "renglonId", l.orden_id as "cuentaId", m.id as "canjeId", m.tarjeta_id as "tarjetaId",
           m.sucursal_id as "sucursalId"
      from orden_lineas l
      join fidelidad_usados u on u.cosa_id = l.id and u.organizacion_id = l.organizacion_id
      join fidelidad_movimientos m on m.id = u.movimiento_id and m.que = 'canje'
     where l.organizacion_id = ${organizacionId} and ${es}
     order by m.tarjeta_id, m.orden
  `.execute(tx);
  return rows;
}

/** Los premios de una tarjeta que se usaron en una cuenta que ya se devolvió completa, y no han vuelto. */
export async function premiosPorRegresar(
  tx: Transaccion,
  organizacionId: string,
  { tarjetaId, sucursalId, desde }: { readonly tarjetaId: string; readonly sucursalId: string | null; readonly desde: Date },
): Promise<readonly { readonly movimiento: string; readonly nombre: string }[]> {
  const { rows } = await sql<{ readonly movimiento: string; readonly nombre: string }>`
    select m.id as movimiento, coalesce(m.premio->>'nombre', '') as nombre
      from fidelidad_movimientos m
      join fidelidad_usados u on u.movimiento_id = m.id and u.organizacion_id = m.organizacion_id
      join orden_lineas l on l.id = u.cosa_id and l.organizacion_id = u.organizacion_id
      join ordenes o on o.id = l.orden_id and o.estado = 'reembolsada'
     where m.organizacion_id = ${organizacionId} and m.tarjeta_id = ${tarjetaId} and m.que = 'canje'
       and m.created_at >= ${desde} and (${sucursalId}::uuid is null or m.sucursal_id = ${sucursalId})
     order by m.orden
  `.execute(tx);
  return rows;
}

/** ¿En esa cuenta hay algo gratis por un premio que ya volvió a su tarjeta? Sin mirar la hora: dos aparatos no traen la misma. */
export async function yaVolvioSuPremio(tx: Transaccion, organizacionId: string, cuentaId: string): Promise<boolean> {
  const { rows } = await sql`
    select 1 from orden_lineas l
     where l.organizacion_id = ${organizacionId} and l.orden_id = ${cuentaId} and l.anulada_en is null
       and l.cortesia_motivo like 'Premio: %'
       and not exists (select 1 from fidelidad_usados u where u.cosa_id = l.id)
       and exists (select 1 from fidelidad_movimientos m join fidelidad_movimientos c on c.id = m.sobre_id and c.que = 'canje'
                    where m.organizacion_id = l.organizacion_id and m.cuenta_id = l.orden_id and m.que = 'deshace')
     limit 1
  `.execute(tx);
  return rows.length > 0;
}

export interface CuentaCobrada {
  readonly cuentaId: string;
  readonly sucursalId: string;
  readonly serie: string;
  readonly folio: bigint | null;
  readonly mesa: number | null;
  readonly cuando: Date;
  readonly consumo: bigint;
  readonly rebaja: bigint;
  readonly llevar: boolean;
  /** Centavos por sección de la carta, antes de la rebaja y sin las cortesías. */
  readonly por: Readonly<Record<string, number>>;
  readonly usada: boolean;
}

/** Cuentas pagadas, la última primero: una, o las de una sucursal desde ese momento que no han sumado. */
export async function cuentasPagadas(
  tx: Transaccion,
  organizacionId: string,
  cuales: { readonly cuentaId: string } | { readonly sucursalId: string; readonly desde: Date; readonly cuantas: number },
): Promise<readonly CuentaCobrada[]> {
  const una = 'cuentaId' in cuales;
  const { rows } = await sql<CuentaCobrada>`
    select o.id as "cuentaId", o.sucursal_id as "sucursalId", o.serie, o.folio, m.numero as mesa, o.cerrada_en as cuando, p.consumo,
           case when o.descuento_tipo is null then 0::bigint else o.descuento_centavos end as rebaja,
           o.canal = 'llevar' as llevar, l.por, u.cosa_id is not null as usada
      from ordenes o
      left join mesas m on m.id = o.mesa_id
      left join fidelidad_usados u on u.cosa_id = o.id
      cross join lateral (
        -- Lo que sigue cobrado: sin propina y sin lo que se devolvió.
        select coalesce(sum(g.monto_centavos - coalesce((
                 select sum(d.monto_centavos - d.propina_centavos) from devoluciones d where d.de_pago_id = g.id), 0)), 0)::bigint as consumo
          from pagos g
         where g.orden_id = o.id and g.estado = 'confirmado'
           and not exists (select 1 from devoluciones d where d.pago_id = g.id)) p
      cross join lateral (
        select coalesce(jsonb_object_agg(s.seccion, s.centavos), '{}') as por from (
          select coalesce(pr.categoria_id::text, '') as seccion, sum(r.subtotal_centavos) as centavos
            from orden_lineas r left join productos pr on pr.id = r.producto_id
           where r.orden_id = o.id and r.anulada_en is null and r.cortesia_motivo is null
           group by 1) s) l
     where o.organizacion_id = ${organizacionId} and o.estado = 'pagada'
       and ${
         una
           ? sql`o.id = ${cuales.cuentaId}`
           : sql`o.sucursal_id = ${cuales.sucursalId} and o.cerrada_en >= ${cuales.desde} and u.cosa_id is null`
       }
     order by o.cerrada_en desc, o.id
     limit ${una ? 1 : cuales.cuantas}
  `.execute(tx);
  return rows;
}

export interface LecturaGuardada {
  readonly id: string;
  readonly venceEn: Date;
  /** Se leyó el código que no cambia. */
  readonly fijo: boolean;
}

/** Lo que esa persona leyó de esa tarjeta y todavía vale. Con `paso`, ese código; con `id`, esa lectura. */
export async function lecturaVigente(
  tx: Transaccion,
  { tarjetaId, empleadoId, ahora }: { readonly tarjetaId: string; readonly empleadoId: string; readonly ahora: Date },
  cual: { readonly id: string } | { readonly paso: bigint },
): Promise<LecturaGuardada | null> {
  const fila = await tx
    .selectFrom('fidelidad_lecturas')
    .select(['id', 'vence_en as venceEn', 'paso'])
    .where('tarjeta_id', '=', tarjetaId)
    .where('empleado_id', '=', empleadoId)
    .where('vence_en', '>', ahora)
    .where('canje_id', 'is', null)
    .where('id' in cual ? 'id' : 'paso', '=', 'id' in cual ? cual.id : cual.paso)
    .executeTakeFirst();
  return fila === undefined ? null : { id: fila.id, venceEn: fila.venceEn, fijo: fila.paso === null };
}

/** Con el que cambia (`paso`), además lo gasta: ése y los de antes ya no se leen. */
export async function anotarLectura(
  tx: Transaccion,
  { organizacionId, tarjetaId, empleadoId, paso, venceEn, ahora }: {
    readonly organizacionId: string;
    readonly tarjetaId: string;
    readonly empleadoId: string;
    readonly paso: bigint | null;
    readonly venceEn: Date;
    readonly ahora: Date;
  },
): Promise<string> {
  if (paso !== null) {
    await tx.updateTable('fidelidad_tarjetas').set({ paso }).where('id', '=', tarjetaId).execute();
  }
  const { id } = await tx
    .insertInto('fidelidad_lecturas')
    .values({
      organizacion_id: organizacionId,
      tarjeta_id: tarjetaId,
      empleado_id: empleadoId,
      paso,
      vence_en: venceEn,
      created_at: ahora,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return id;
}

/** Quién sacó el código de ese ticket. Repetirlo no lo anota otra vez. */
export async function anotarPase(
  tx: Transaccion,
  { organizacionId, cuentaId, empleadoId, ahora }: {
    readonly organizacionId: string;
    readonly cuentaId: string;
    readonly empleadoId: string;
    readonly ahora: Date;
  },
): Promise<void> {
  await tx
    .insertInto('fidelidad_pases')
    .values({ organizacion_id: organizacionId, cuenta_id: cuentaId, empleado_id: empleadoId, created_at: ahora })
    .onConflict((ya) => ya.columns(['cuenta_id', 'empleado_id']).doNothing())
    .execute();
}

/** Lo que se leyó de esa tarjeta y no se ha usado ya no vale. */
export async function vencerLecturas(tx: Transaccion, tarjetaId: string, ahora: Date): Promise<void> {
  await tx
    .updateTable('fidelidad_lecturas')
    .set({ vence_en: ahora })
    .where('tarjeta_id', '=', tarjetaId)
    .where('vence_en', '>', ahora)
    .execute();
}

export async function gastarLectura(tx: Transaccion, lecturaId: string, canjeId: string): Promise<void> {
  await tx.updateTable('fidelidad_lecturas').set({ canje_id: canjeId }).where('id', '=', lecturaId).execute();
}
