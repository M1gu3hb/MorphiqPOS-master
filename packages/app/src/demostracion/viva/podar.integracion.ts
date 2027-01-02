import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, expect, it } from 'vitest';

import { cerrarCaja } from '../../caja/cerrar.ts';
import { moverCaja } from '../../caja/mover.ts';
import { traerCaja } from '../../caja/traer.ts';
import { verCaja } from '../../caja/ver.ts';
import { alCorriente, ayerAlMediodia, demostracionDePrueba, marcha, pasear, type DemostracionDePrueba } from '../../pruebas/demostracion.ts';

/** Al quitar lo de hace semanas, la cuenta donde alguien hizo algo se queda, con lo que se anotó de ella y con su caja completa. */

afterAll(cerrarDb);

it('la cuenta con una visita de cliente frecuente se queda completa, con su caja y sus renglones de Registros', async () => {
  const d = await demostracionDePrueba({ recetas: false });
  const { organizacionId } = d.viva;
  const ahora = ayerAlMediodia();
  await alCorriente(organizacionId, new Date(ahora.getTime() - 86_400_000));
  const { acaba } = await pasear(d, { desde: ahora, hasta: ahora });
  const pagadas = async () =>
    (
      await sql<{ id: string; caja: string; anotado: number }>`
        select o.id, (select min(p.sesion_caja_id::text) from pagos p where p.orden_id = o.id) as caja,
               (select count(*)::int from auditoria a where a.organizacion_id = o.organizacion_id and a.entidad_id = o.id) as anotado
          from ordenes o join demostracion_cuentas c on c.orden_id = o.id and c.sigue is null
         where o.organizacion_id = ${organizacionId} and o.estado = 'pagada' order by o.created_at, o.id`.execute(obtenerDb())
    ).rows;
  const antes = await pagadas();
  const [suya] = antes;
  const deSuCaja = antes.filter(({ caja }) => caja === suya?.caja);
  expect(antes.length).toBeGreaterThan(deSuCaja.length);
  expect(suya?.anotado).toBeGreaterThan(0);
  await sql`
    with t as (
      insert into fidelidad_tarjetas (organizacion_id, llave, nombre, telefono) values (${organizacionId}, ${'P'.repeat(26)}, 'Una', '5550000003') returning id)
    insert into fidelidad_movimientos (organizacion_id, sucursal_id, tarjeta_id, que, de, cuanto, grupo_id, cuenta_id, regla, dia)
    select o.organizacion_id, o.sucursal_id, t.id, 'visita', 'visitas', 1, gen_random_uuid(), o.id, '{}', current_date
      from ordenes o, t where o.id = ${suya?.id}`.execute(obtenerDb());

  await sql`select podar_demostracion(${organizacionId}, ${new Date(acaba.getTime() + 60_000)}, 300)`.execute(obtenerDb());
  expect(await pagadas()).toEqual(deSuCaja);
}, 90_000);

type EnSuCaja = (d: DemostracionDePrueba, cajaId: string, ahora: Date) => Promise<unknown>;
const TOCARLA: readonly (readonly [string, EnSuCaja])[] = [
  ['pagó algo con ella', (d, cajaId, ahora) =>
    d.hace('gerente', moverCaja, { cajaId, tipo: 'gasto', montoCentavos: 20_000, motivo: 'Hielo' }, { ahora, autoriza: 'gerente' })],
  ['se la llevó a su aparato', async (d, cajaId, ahora) =>
    d.hace('cajero', traerCaja, { cajaId, aparatoId: (await marcha(d.viva.organizacionId)).terminal_id ?? '' }, { ahora, autoriza: 'gerente' })],
];

it.each(TOCARLA)('la caja del modo donde alguien sólo %s se queda con todas sus cuentas', async (_, tocarla) => {
  const d = await demostracionDePrueba({ recetas: false });
  const { organizacionId } = d.viva;
  const desde = ayerAlMediodia();
  await alCorriente(organizacionId, desde);
  const { acaba } = await pasear(d, { desde, hasta: new Date(desde.getTime() + 8 * 60_000) });
  const { rows } = await sql<{ id: string }>`select id from sesiones_caja where organizacion_id = ${organizacionId}`.execute(obtenerDb());
  const cajaId = rows[0]?.id ?? '';
  await tocarla(d, cajaId, acaba);
  const alOtroDia = new Date(desde.getTime() + 86_400_000);
  await d.hace('gerente', cerrarCaja, { cajaId, contadoCentavos: 0, fondoDeMananaCentavos: 0, motivo: 'De prueba' }, { ahora: alOtroDia, autoriza: 'gerente' });
  const suCorte = async () => (await d.hace('dueno', verCaja, { cajaId }, { ahora: alOtroDia })).caja?.corte;
  const antes = await suCorte();
  expect(antes?.cuentasCobradas).toBeGreaterThan(0);

  // Ya terminadas todas: la que va a medias detiene a su caja por otra razón.
  await sql`update demostracion_cuentas set sigue = null, toca_en = null where organizacion_id = ${organizacionId}`.execute(obtenerDb());
  await sql`select podar_demostracion(${organizacionId}, ${new Date(alOtroDia.getTime() + 60_000)}, 300)`.execute(obtenerDb());
  expect(await suCorte()).toEqual(antes);
}, 90_000);
