import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  alCorriente, ayerAlMediodia, cuentaAMano, demostracionDePrueba, marcha, pasear, type DemostracionDePrueba,
} from '../../pruebas/demostracion.ts';
import { reiniciarVentas, verPorReiniciar } from './reiniciar.ts';
import { vueltaDeDemostracion } from './vuelta.ts';

/** Reiniciar: qué dice antes, qué se va y qué se queda exactamente igual. */

const MINUTO = 60_000;
const CONFIRMA = { confirmo: true, lado: 'viva' } as const;
let d: DemostracionDePrueba;
let acaba: Date;
let organizacionId: string;

const SE_QUEDA = [
  'productos', 'categorias', 'modificadores', 'recetas', 'insumos', 'estaciones_preparacion',
  'configuracion', 'organizacion_modulos', 'empleos', 'zonas', 'almacenes', 'terminales', 'fidelidad_tarjetas',
] as const;
const SE_VA = ['ordenes', 'orden_lineas', 'comandas', 'comanda_items', 'pagos', 'sesiones_caja', 'movimientos_caja', 'eventos_mesa', 'demostracion_cuentas', 'fidelidad_movimientos'] as const;

/** Lo que no es de una venta: lo apartado, una mesa fuera de servicio y un cliente nuevo siguen diciendo quién lo hizo. */
const SE_QUEDA_ANOTADO = ['cuenta.cliente_nuevo', 'mesa.cancelar_reserva', 'mesa.reservar', 'mesa.sacar_de_servicio'];

/** La huella de una tabla sin renglones. */
const VACIA = 'd751713988987e9331980363e24189ce';

/** Las mesas se comparan sin lo del momento: quién está sentado. */
async function loQueSeQueda(): Promise<Readonly<Record<string, string>>> {
  const partes = await Promise.all(
    SE_QUEDA.map(async (tabla) => {
      const { rows } = await sql<{ todo: string }>`
        select md5(coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text), '[]')::text) as todo
          from ${sql.table(tabla)} t where organizacion_id = ${organizacionId}`.execute(obtenerDb());
      return [tabla, rows[0]?.todo ?? ''] as const;
    }),
  );
  const { rows } = await sql<{ todo: string }>`
    select md5(jsonb_agg(jsonb_build_array(id, numero, capacidad, forma, posicion_x, posicion_y, activa, zona_id) order by id)::text) as todo
      from mesas where organizacion_id = ${organizacionId}`.execute(obtenerDb());
  return { ...Object.fromEntries(partes), mesas: rows[0]?.todo ?? '' };
}
/** Una visita en su tarjeta de cliente frecuente, que pasó de otra al unir dos fichas, y su renglón en Registros. */
async function conTarjeta(cuentaId: string): Promise<void> {
  await sql`
    with t as (
      insert into fidelidad_tarjetas (organizacion_id, llave, nombre, telefono)
      values (${organizacionId}, ${'A'.repeat(26)}, 'Una', '5550000001'), (${organizacionId}, ${'B'.repeat(26)}, 'Otra', '5550000002')
      returning id, nombre)
    insert into fidelidad_movimientos (organizacion_id, sucursal_id, tarjeta_id, que, de, cuanto, grupo_id, cuenta_id, regla, dia, vino_de)
    select o.organizacion_id, o.sucursal_id, una.id, 'visita', 'visitas', 1, gen_random_uuid(), o.id, '{}', current_date, otra.id
      from ordenes o, t una, t otra where o.id = ${cuentaId} and una.nombre = 'Una' and otra.nombre = 'Otra'`.execute(obtenerDb());
  await sql`
    insert into auditoria (organizacion_id, accion, entidad) values (${organizacionId}, 'fidelidad.ticket', 'tarjeta_de_cliente'), (${organizacionId}, 'fidelidad.alta', 'tarjeta_de_cliente')`.execute(obtenerDb());
}
const cuantos = async (tabla: string): Promise<number> => {
  const { rows } = await sql<{ n: number }>`select count(*)::int as n from ${sql.table(tabla)} where organizacion_id = ${organizacionId}`.execute(obtenerDb());
  return rows[0]?.n ?? -1;
};

beforeAll(async () => {
  d = await demostracionDePrueba();
  ({ organizacionId } = d.viva);
  const ahora = ayerAlMediodia();
  await alCorriente(organizacionId, new Date(ahora.getTime() - 2 * 86_400_000));
  ({ acaba } = await pasear(d, { desde: ahora, hasta: new Date(ahora.getTime() + 6 * MINUTO) }));
  await conTarjeta(await cuentaAMano(d, { cobrar: true, ahora: acaba }));
}, 120_000);
afterAll(cerrarDb);

describe('reiniciar ventas', () => {
  it('antes dice cuántas ventas y cuánto dinero se van, y qué se queda', async () => {
    const { rows } = await sql<{ ventas: number; dinero: number }>`
      select count(*)::int as ventas, sum(total_centavos)::float8 as dinero from ordenes where organizacion_id = ${organizacionId} and estado = 'pagada'`.execute(obtenerDb());
    const por = await d.hace('dueno', verPorReiniciar, {}, { ahora: acaba });
    expect(por.lado).toBe('viva');
    expect(por.ventas).toBe(rows[0]?.ventas);
    expect(por.dineroCentavos).toBe(rows[0]?.dinero);
    expect(por.ventas).toBeGreaterThan(30);
    expect(por.seQueda).toMatchObject({ mesas: 14, equipo: 6 });
    expect(por.seQueda.carta).toBeGreaterThan(10);
  });

  it('sin confirmar, sin el PIN de gerencia o sin ser administración, no borra nada', async () => {
    const antes = await cuantos('ordenes');
    const conPin = { ahora: acaba, autoriza: 'gerente' } as const;
    expect((await d.intenta('dueno', reiniciarVentas, { lado: 'viva' }, conPin)).ok).toBe(false);
    expect((await d.intenta('dueno', reiniciarVentas, { confirmo: true }, conPin)).ok).toBe(false);
    expect((await d.intenta('cajero', reiniciarVentas, CONFIRMA, conPin)).ok).toBe(false);
    expect(await d.intenta('dueno', reiniciarVentas, CONFIRMA, { ahora: acaba })).toMatchObject({
      ok: false,
      error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } },
    });
    expect(await cuantos('ordenes')).toBe(antes);
  });

  it('si se contó lo de un negocio y el aparato ya está en el otro, no borra: pide volver a ver', async () => {
    const antes = await cuantos('ordenes');
    const respuesta = await d.intenta('dueno', reiniciarVentas, { confirmo: true, lado: 'mano' }, { ahora: acaba, autoriza: 'dueno' });
    expect(respuesta).toMatchObject({ ok: false, error: { mensaje: expect.stringContaining('ya está en el otro negocio') } });
    expect(await cuantos('ordenes')).toBe(antes);
  });

  it('si alguien anotó desde cuándo vende de verdad, ya no se borra aunque siga marcado', async () => {
    const antes = await cuantos('ordenes');
    await sql`insert into configuracion (organizacion_id, valores) values (${organizacionId}, '{"operacion_desde": "2026-12-01T12:00:00Z"}')
              on conflict (organizacion_id) do update set valores = configuracion.valores || excluded.valores`.execute(obtenerDb());
    const respuesta = await d.intenta('dueno', reiniciarVentas, CONFIRMA, { ahora: acaba, autoriza: 'dueno' });
    await sql`update configuracion set valores = valores - 'operacion_desde' where organizacion_id = ${organizacionId}`.execute(obtenerDb());
    expect(respuesta).toMatchObject({ ok: false, error: { mensaje: expect.stringContaining('ya vende de verdad') } });
    expect(await cuantos('ordenes')).toBe(antes);
  });

  it('deja todo en ceros y conserva carta, configuración, personas, mesas y apariencia', async () => {
    await sql`insert into auditoria (organizacion_id, accion, entidad) select ${organizacionId}, accion, 'mesa' from unnest(${SE_QUEDA_ANOTADO}::text[]) accion`.execute(obtenerDb());
    const antes = await loQueSeQueda();
    const por = await d.hace('dueno', verPorReiniciar, {}, { ahora: acaba });
    const hecho = await d.hace('dueno', reiniciarVentas, CONFIRMA, { ahora: acaba, autoriza: 'gerente' });
    expect(hecho).toEqual({ ventas: por.ventas, dineroCentavos: por.dineroCentavos });
    expect(antes['fidelidad_tarjetas']).not.toBe(VACIA);
    for (const tabla of SE_VA) expect([tabla, await cuantos(tabla)]).toEqual([tabla, 0]);
    expect(await loQueSeQueda()).toEqual(antes);
    const { rows } = await sql`
      select 'una mesa ocupada' as que from mesas where organizacion_id = ${organizacionId} and (estado <> 'libre' or orden_activa_id is not null)
      union all select 'un renglón de venta' from auditoria where organizacion_id = ${organizacionId} and accion in ('cuenta.cobrar', 'mesa.abrir', 'caja.cerrar', 'fidelidad.ticket')
      union all select 'la existencia' from existencias where organizacion_id = ${organizacionId} and cantidad <> 0
      union all select 'el folio' from folios where organizacion_id = ${organizacionId} and siguiente <> 1`.execute(obtenerDb());
    expect(rows).toEqual([]);
    const { rows: anotado } = await sql<{ accion: string }>`
      select accion from auditoria where organizacion_id = ${organizacionId} and accion = any(${SE_QUEDA_ANOTADO}::text[]) order by accion`.execute(obtenerDb());
    expect(anotado.map(({ accion }) => accion)).toEqual([...SE_QUEDA_ANOTADO]);
  });

  it('después sigue desde cero: no vuelve a rellenar lo que se borró', async () => {
    const { hecho_hasta: hasta } = await marcha(organizacionId);
    expect(hasta?.getTime()).toBe(acaba.getTime());
    const hecho = await d.hace('gerente', vueltaDeDemostracion, { pantalla: crypto.randomUUID() }, { ahora: new Date(acaba.getTime() + MINUTO) });
    expect(hecho).toMatchObject({ rellenadas: 0, detenida: null, pasos: 1 });
    expect(await cuantos('ordenes')).toBe(1);
  });
});
