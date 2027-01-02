import { randomUUID } from 'node:crypto';

import type { Ambito, Resultado, Rol } from '@morphiqpos/contracts';
import { conTransaccion, obtenerDb, type Transaccion } from '@morphiqpos/data';
import { sql } from 'kysely';
import type { ZodType } from 'zod';

import { crearComando } from '../comando.ts';
import type { DefinicionComando } from '../definicion.ts';
import { RESTAURANTE_DE_DEMOSTRACION } from '../demostracion/restaurante.ts';
import { vueltaDeDemostracion } from '../demostracion/viva/vuelta.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { repositorio } from '../produccion.ts';
import { cobrar } from '../venta/cobrar.ts';
import { comoDueno } from './dueno.ts';
import { negocioDePrueba, type NegocioDePrueba } from './negocio.ts';

/** La pareja de demostración, y su reloj: aquí las horas pasan cuando la prueba dice. */

type Accion<E extends ZodType, S> = DefinicionComando<Transaccion, E, S>;

export interface Senas {
  readonly ahora?: Date;
  readonly clave?: string;
  readonly organizacionId?: string;
  /** Sin decirlo, el de la gente. */
  readonly aparatoId?: string;
  readonly autoriza?: Rol;
  /** Corre cuando la acción ya hizo todo y sólo le falta guardarse. */
  readonly antesDeGuardar?: (tx: Transaccion) => Promise<void>;
}

export interface DemostracionDePrueba {
  readonly viva: NegocioDePrueba;
  readonly manoId: string;
  /** El aparato donde trabaja la gente. */
  readonly aparatoId: string;
  hace<E extends ZodType, S>(rol: Rol, accion: Accion<E, S>, entrada: E['_input'], senas?: Senas): Promise<S>;
  intenta<E extends ZodType, S>(rol: Rol, accion: Accion<E, S>, entrada: unknown, senas?: Senas): Promise<Resultado<S>>;
}

/** Una receta para cada platillo, y nada en el almacén: lo que haga falta se resurte solo. */
async function ponerRecetas(organizacionId: string): Promise<void> {
  await sql`
    with nuevos as (
      insert into insumos (organizacion_id, nombre, unidad_base, lleva_cuenta, costo_unitario_centavos)
      select ${organizacionId}::uuid, 'Insumo ' || n, 'g', true, 20 from generate_series(1, 12) n
      returning id, nombre)
    insert into recetas (organizacion_id, producto_id, insumo_id, cantidad, unidad)
    select ${organizacionId}::uuid, p.id, i.id, 40 + 5 * p.lugar, 'g'
      from (select id, row_number() over (order by nombre) as lugar from productos where organizacion_id = ${organizacionId}) p
      join (select id, row_number() over (order by nombre) as lugar from nuevos) i on i.lugar in (1 + p.lugar % 12, 1 + (p.lugar + 5) % 12)
  `.execute(obtenerDb());
}

export async function demostracionDePrueba({ recetas = true }: { readonly recetas?: boolean } = {}): Promise<DemostracionDePrueba> {
  const viva = await negocioDePrueba(RESTAURANTE_DE_DEMOSTRACION);
  const { organizacionId, sucursalId, slug } = viva;
  if (recetas) await ponerRecetas(organizacionId);
  const { id: aparatoId } = await obtenerDb()
    .insertInto('terminales')
    .values({ organizacion_id: organizacionId, sucursal_id: sucursalId, nombre: 'Mostrador', enrolada_en: new Date() })
    .returning('id')
    .executeTakeFirstOrThrow();
  const manoId = await comoDueno(async (tx) => {
    const { rows } = await sql<{ id: string }>`select unir_demostracion(${slug}, ${`${slug}-mano`}) as id`.execute(tx);
    return rows[0]?.id ?? '';
  });

  const intenta: DemostracionDePrueba['intenta'] = (rol, accion, entrada, senas = {}) => {
    const ambito: Ambito = viva.ambito(rol, {
      terminalId: senas.aparatoId ?? aparatoId,
      ...(senas.organizacionId !== undefined && { organizacionId: senas.organizacionId }),
    });
    const autoriza = senas.autoriza === undefined ? null : viva.ambito(senas.autoriza);
    const correr = crearComando<Transaccion>({
      repositorio,
      conTransaccion: (hacer) =>
        conTransaccion(async (tx) => {
          const hecho = await hacer(tx);
          await senas.antesDeGuardar?.(tx);
          return hecho;
        }),
      ahora: () => senas.ahora ?? new Date(),
    });
    return correr(accion, {
      entrada,
      ambito,
      autoriza,
      pimienta: 'p'.repeat(32),
      idempotencyKey: senas.clave ?? randomUUID(),
    });
  };
  return {
    viva,
    manoId,
    aparatoId,
    intenta,
    hace: async (rol, accion, entrada, senas) => {
      const resultado = await intenta(rol, accion, entrada, senas);
      if (resultado.ok) return resultado.datos;
      throw new Error(`${accion.nombre}: ${JSON.stringify(resultado.error)}`);
    },
  };
}

export const marcha = async (organizacionId: string) =>
  obtenerDb().selectFrom('demostracion_marcha').selectAll().where('organizacion_id', '=', organizacionId).executeTakeFirstOrThrow();

export interface Paseo {
  readonly vueltas: number;
  readonly pasos: number;
  readonly rellenadas: number;
  readonly acaba: Date;
}

/** Una pantalla abierta de una hora a otra: da la vuelta cuando toca, como lo haría el pulso. */
export async function pasear(
  d: DemostracionDePrueba,
  { desde, hasta, pantalla = randomUUID() }: { readonly desde: Date; readonly hasta: Date; readonly pantalla?: string },
): Promise<Paseo> {
  let ahora = desde;
  let vueltas = 0;
  let pasos = 0;
  let rellenadas = 0;
  while (ahora <= hasta) {
    const hecho = await d.hace('gerente', vueltaDeDemostracion, { pantalla }, { ahora });
    if (hecho.detenida !== null) throw new Error(`Se detuvo: ${hecho.detenida}`);
    vueltas += 1;
    pasos += hecho.pasos;
    rellenadas += hecho.rellenadas;
    const { siguiente_en: toca } = await marcha(d.viva.organizacionId);
    // El pulso pregunta cada 4.5 segundos.
    ahora = new Date(Math.max((toca ?? ahora).getTime(), ahora.getTime() + 4_500));
  }
  return { vueltas, pasos, rellenadas, acaba: ahora };
}

/** Como si ya se hubiera movido hasta esa hora: la prueba no espera a que se escriban cinco semanas. */
export const alCorriente = async (organizacionId: string, hasta: Date): Promise<void> => {
  await obtenerDb()
    .updateTable('demostracion_marcha')
    .set({ hecho_hasta: hasta, siguiente_en: null, llega_en: null })
    .where('organizacion_id', '=', organizacionId)
    .execute();
};

/** Ayer a mediodía en el restaurante: así ninguna prueba cae en el cambio de día. */
export function ayerAlMediodia(): Date {
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(Date.now() - 86_400_000);
  return new Date(`${dia}T12:00:00-06:00`);
}

/** Todo lo que se sabe de esas cuentas, letra por letra. */
export async function retrato(cuentas: readonly string[]): Promise<string> {
  const { rows } = await sql<{ todo: string }>`
    select jsonb_build_array(
      (select jsonb_agg(to_jsonb(o) order by o.id) from ordenes o where o.id = any(${cuentas}::uuid[])),
      (select jsonb_agg(to_jsonb(l) order by l.id) from orden_lineas l where l.orden_id = any(${cuentas}::uuid[])),
      (select jsonb_agg(to_jsonb(p) order by p.id) from pagos p where p.orden_id = any(${cuentas}::uuid[])),
      (select jsonb_agg(to_jsonb(c) order by c.id) from comandas c where c.orden_id = any(${cuentas}::uuid[])),
      (select jsonb_agg(to_jsonb(i) order by i.id) from comanda_items i join comandas c on c.id = i.comanda_id where c.orden_id = any(${cuentas}::uuid[])),
      (select jsonb_agg(to_jsonb(m) order by m.id) from mesas m where m.orden_activa_id = any(${cuentas}::uuid[]))
    )::text as todo
  `.execute(obtenerDb());
  return rows[0]?.todo ?? '';
}

export interface CuentaAMano {
  readonly mesa?: number;
  readonly platillos?: number;
  readonly cobrar?: boolean;
  readonly ahora: Date;
}

/** Lo que haría una mesera de verdad, con las acciones de siempre. */
export async function cuentaAMano(d: DemostracionDePrueba, { mesa, platillos = 2, cobrar: seCobra = false, ahora }: CuentaAMano): Promise<string> {
  const { viva } = d;
  const senas = { ahora };
  const cuentaId =
    mesa === undefined
      ? (await d.hace('cajero', abrirParaLlevar, { nombre: 'Rocío' }, senas)).id
      : (await d.hace('mesero', abrirMesa, { mesaId: viva.mesas.get(mesa) ?? '', personas: 1 }, senas)).cuentaId;
  // Los que no preguntan nada: el término o el tamaño son asunto de otras pruebas.
  const { rows } = await sql<{ id: string }>`
    select p.id from productos p where p.organizacion_id = ${viva.organizacionId}
       and not exists (select 1 from producto_modificadores m where m.producto_id = p.id) order by p.nombre limit ${platillos}
  `.execute(obtenerDb());
  const agregar = rows.map(({ id }) => ({ productoId: id, cantidad: 1 }));
  const { cuenta } = await d.hace('mesero', guardarRenglones, { cuentaId, agregar }, senas);
  if (mesa !== undefined) await d.hace('mesero', enviarACocina, { cuentaId }, senas);
  if (seCobra) {
    const { totalCentavos } = cuenta;
    await d.hace('cajero', cobrar, { cuentaId, totalCentavos, pagos: [{ metodo: 'tarjeta', montoCentavos: totalCentavos }] }, senas);
  }
  return cuentaId;
}

/** Una mesa sin nadie. La suya la elige al azar: ninguna fija está libre siempre. */
export async function mesaLibre({ viva: { organizacionId } }: DemostracionDePrueba): Promise<number> {
  const { rows } = await sql<{ numero: number }>`
    select numero from mesas where organizacion_id = ${organizacionId} and orden_activa_id is null order by numero limit 1`.execute(obtenerDb());
  if (rows[0] === undefined) throw new Error('No hay una mesa libre.');
  return rows[0].numero;
}

/** Lo que nunca puede pasar, se haya escrito paso por paso o de una vez. */
export async function loQueNoCuadra(organizacionId: string): Promise<readonly unknown[]> {
  const { rows } = await sql`
    select 'la cuenta y sus renglones' as que, o.id::text as cual from ordenes o join orden_lineas l on l.orden_id = o.id and l.anulada_en is null
     where o.organizacion_id = ${organizacionId} group by o.id having sum(l.total_centavos) <> o.total_centavos
    union all
    select 'la cuenta y sus pagos', o.id::text from ordenes o left join pagos p on p.orden_id = o.id
     where o.organizacion_id = ${organizacionId} and o.estado = 'pagada' group by o.id having coalesce(sum(p.monto_centavos), 0) <> o.total_centavos
    union all
    select 'el cambio', p.id::text from pagos p
     where p.organizacion_id = ${organizacionId} and p.metodo = 'efectivo' and p.recibido_centavos <> p.monto_centavos + p.propina_centavos + p.cambio_centavos
    union all
    select 'el corte', s.id::text from sesiones_caja s
     where s.organizacion_id = ${organizacionId} and s.estado = 'cerrada' and s.diferencia_centavos <> 0
    union all
    select 'una caja de otro día sin corte', s.id::text from sesiones_caja s
     where s.organizacion_id = ${organizacionId} and s.estado = 'abierta' and s.abierta_en < (select max(abierta_en) from sesiones_caja x where x.organizacion_id = s.organizacion_id)
    union all
    select 'el pago fuera de su turno', p.id::text from pagos p join sesiones_caja s on s.id = p.sesion_caja_id
     where p.organizacion_id = ${organizacionId} and (p.created_at < s.abierta_en or p.created_at > s.cerrada_en)
    union all
    select 'más propina entregada que cobrada', p.id::text from pagos p join propinas_entregadas e on e.pago_id = p.id
     where p.organizacion_id = ${organizacionId} group by p.id having sum(e.monto_centavos) > p.propina_centavos
    union all
    select 'el folio', serie || folio::text from ordenes where organizacion_id = ${organizacionId} and folio is not null group by serie, folio having count(*) > 1
    union all
    select 'el folio que sigue', f.serie from folios f where f.organizacion_id = ${organizacionId} and f.serie = 'A'
       and f.siguiente <> (select max(folio) + 1 from ordenes o where o.organizacion_id = f.organizacion_id)
    union all
    select 'dos grupos en una mesa', a.id::text from ordenes a join ordenes b on b.mesa_id = a.mesa_id and b.id > a.id
       and tstzrange(a.created_at, a.cerrada_en) && tstzrange(b.created_at, b.cerrada_en)
     where a.organizacion_id = ${organizacionId} and exists (select 1 from demostracion_cuentas c where c.orden_id in (a.id, b.id))
    union all
    select 'la existencia', e.insumo_id::text from existencias e left join movimientos_stock m on m.insumo_id = e.insumo_id and m.almacen_id = e.almacen_id
     where e.organizacion_id = ${organizacionId} group by e.insumo_id, e.cantidad having e.cantidad is distinct from sum(m.cantidad)
    union all
    select 'se acabó', e.insumo_id::text from existencias e where e.organizacion_id = ${organizacionId} and e.cantidad < 0
    union all
    select 'un cobro sin su renglón en Registros', o.id::text from ordenes o
     where o.organizacion_id = ${organizacionId} and o.estado = 'pagada'
       and not exists (select 1 from auditoria a where a.organizacion_id = o.organizacion_id and a.entidad_id = o.id and a.accion = 'cuenta.cobrar')
    union all
    select 'algo del futuro', a.id::text from auditoria a where a.organizacion_id = ${organizacionId} and a.created_at > now() + interval '1 minute'
     limit 20
  `.execute(obtenerDb());
  return rows;
}
