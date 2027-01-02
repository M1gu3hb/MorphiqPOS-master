import { cerrarDb, conTransaccion, obtenerDb, repoCuentas } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { leerAjustes } from '../../ajustes.ts';
import type { Contexto } from '../../mesas/apartar.ts';
import {
  ayerAlMediodia, cuentaAMano, demostracionDePrueba, loQueNoCuadra, marcha, pasear, retrato, type DemostracionDePrueba,
} from '../../pruebas/demostracion.ts';
import { recalcularCuenta } from '../../venta/recalcular.ts';
import { verReporte } from '../../ventas/reporte.ts';
import { vueltaDeDemostracion } from './vuelta.ts';

/** Las primeras cinco semanas, lo que falta al volver después de días, y lo viejo que se quita. */

const DIA = 86_400_000;
const pantalla = crypto.randomUUID();
let d: DemostracionDePrueba;
let organizacionId: string;
let empieza: Date;
let lista: Date;
let aMano: readonly string[];
let antes: string;

const enMexico = (cuando: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(cuando);

/** Vueltas seguidas hasta que ya no falte nada. */
async function ponerAlDia(ahora: Date): Promise<{ readonly vueltas: number; readonly rellenadas: number; readonly acaba: Date }> {
  let rellenadas = 0;
  let cuando = ahora;
  for (let vueltas = 1; vueltas <= 80; vueltas += 1) {
    const hecho = await d.hace('gerente', vueltaDeDemostracion, { pantalla }, { ahora: cuando });
    if (hecho.detenida !== null) throw new Error(`Se detuvo: ${hecho.detenida}`);
    rellenadas += hecho.rellenadas;
    cuando = new Date(cuando.getTime() + 1_000);
    if (!hecho.sigue) return { vueltas, rellenadas, acaba: cuando };
  }
  throw new Error('No acabó de ponerse al día.');
}

const contar = async () => {
  const { rows } = await sql<{ ventas: number; dinero: number; dias: number; primero: Date }>`
    select count(*)::int as ventas, sum(total_centavos)::float8 as dinero,
           count(distinct (created_at at time zone 'America/Mexico_City')::date)::int as dias, min(created_at) as primero
      from ordenes where organizacion_id = ${organizacionId} and estado = 'pagada'`.execute(obtenerDb());
  return rows[0] ?? { ventas: 0, dinero: 0, dias: 0, primero: new Date(0) };
};

beforeAll(async () => {
  d = await demostracionDePrueba();
  ({ organizacionId } = d.viva);
  // Ocho días antes de ayer: después se vuelve, y todo sigue siendo pasado.
  empieza = new Date(ayerAlMediodia().getTime() - 8 * DIA);
  ({ acaba: lista } = await ponerAlDia(empieza));
}, 300_000);
afterAll(cerrarDb);

describe('la historia de las primeras semanas', () => {
  it('trae cinco semanas de ventas, de mediodía a mediodía', async () => {
    const { ventas, dias, primero } = await contar();
    expect(dias).toBeGreaterThanOrEqual(35);
    expect(ventas).toBeGreaterThan(35 * 15);
    expect(primero.getTime()).toBeGreaterThan(empieza.getTime() - 36 * DIA);
  });

  it('cuadra al centavo: cuentas, pagos, cortes, folios y almacén', async () => {
    expect(await loQueNoCuadra(organizacionId)).toEqual([]);
  });

  it('el reporte de la semana suma lo mismo que los pagos', async () => {
    const [desde, hasta] = [new Date(empieza.getTime() - 7 * DIA), new Date(empieza.getTime() - DIA)].map(enMexico);
    const { dias } = await d.hace('dueno', verReporte, { desde: desde ?? '', hasta: hasta ?? '' }, { ahora: lista });
    const { rows } = await sql<{ dinero: number }>`
      select sum(monto_centavos)::float8 as dinero from pagos where organizacion_id = ${organizacionId}
         and (created_at at time zone 'America/Mexico_City')::date between ${desde}::date and ${hasta}::date`.execute(obtenerDb());
    expect(dias).toHaveLength(7);
    expect(dias.reduce((suma, dia) => suma + dia.ventaCentavos, 0)).toBe(rows[0]?.dinero);
  });

  it('los fines de semana se vende más, y no todos los días igual', async () => {
    const { rows } = await sql<{ fin: number; semana: number; distintos: number }>`
      with dias as (select (created_at at time zone 'America/Mexico_City')::date as dia, sum(total_centavos) as vendido, count(*) as cuentas
                      from ordenes where organizacion_id = ${organizacionId} and estado = 'pagada' group by 1)
      select avg(vendido) filter (where extract(isodow from dia) >= 5)::float8 as fin,
             avg(vendido) filter (where extract(isodow from dia) < 5)::float8 as semana, count(distinct vendido)::int as distintos from dias`.execute(obtenerDb());
    expect(rows[0]?.fin).toBeGreaterThan((rows[0]?.semana ?? 0) * 1.2);
    expect(rows[0]?.distintos).toBeGreaterThan(30);
  });

  it('cada cuenta quedó con los mismos centavos que le pondría el camino de siempre', async () => {
    const { rows } = await sql<{ id: string }>`
      (select id from ordenes where organizacion_id = ${organizacionId} and descuento_centavos > 0 order by id limit 15)
      union (select id from ordenes where organizacion_id = ${organizacionId} order by id limit 25)`.execute(obtenerDb());
    const ids = rows.map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(30);
    // `version` y la hora sí cambian al recalcular: lo demás, no.
    const foto = async (tx: Contexto['tx']) =>
      (await sql<{ todo: string }>`
        select jsonb_build_array(
          (select jsonb_agg(to_jsonb(o) - 'updated_at' - 'version' order by o.id) from ordenes o where o.id = any(${ids}::uuid[])),
          (select jsonb_agg(to_jsonb(l) - 'updated_at' order by l.id) from orden_lineas l where l.orden_id = any(${ids}::uuid[])))::text as todo
      `.execute(tx)).rows[0]?.todo;
    const deshacer = new Error('sólo se veía');
    await conTransaccion(async (tx) => {
      const ambito = d.viva.ambito('gerente', { terminalId: d.aparatoId });
      const ajustes = await leerAjustes(tx, organizacionId, lista);
      const estaba = await foto(tx);
      for (const cuenta of await repoCuentas.apartarCuentas(tx, organizacionId, ids)) {
        await recalcularCuenta({ tx, ahora: lista, ambito }, cuenta, ajustes);
      }
      expect(await foto(tx)).toBe(estaba);
      throw deshacer;
    }).catch((error: unknown) => {
      if (error !== deshacer) throw error;
    });
  });

  it('su pareja no tiene ni una venta', async () => {
    const { rows } = await sql<{ cuantas: number }>`select count(*)::int as cuantas from ordenes where organizacion_id = ${d.manoId}`.execute(obtenerDb());
    expect(rows[0]?.cuantas).toBe(0);
  });
});

describe('al volver después de una semana', () => {
  let vuelve: Date;
  beforeAll(async () => {
    // Un rato con la pantalla abierta, y alguien atiende a mano; luego se apaga todo con mesas a medias.
    const { acaba } = await pasear(d, { desde: lista, hasta: new Date(lista.getTime() + 4 * 60_000), pantalla });
    const { rows } = await sql<{ numero: number }>`
      select numero from mesas where organizacion_id = ${organizacionId} and estado = 'libre' order by numero limit 2`.execute(obtenerDb());
    aMano = [
      await cuentaAMano(d, { mesa: rows[0]?.numero ?? 0, ahora: acaba }),
      await cuentaAMano(d, { mesa: rows[1]?.numero ?? 0, cobrar: true, ahora: acaba }),
    ];
    antes = await retrato(aMano);
    vuelve = new Date(empieza.getTime() + 7 * DIA);
  }, 120_000);

  it('apagada no escribe nada', async () => {
    const { hecho_hasta: hasta } = await marcha(organizacionId);
    const { rows } = await sql<{ despues: number }>`
      select count(*)::int as despues from ordenes where organizacion_id = ${organizacionId} and created_at > ${hasta} and id <> all(${aMano}::uuid[])`.execute(obtenerDb());
    expect(rows[0]?.despues).toBe(0);
  });

  it('rellena lo que faltó una sola vez, y sigue cuadrando', async () => {
    const { rellenadas, acaba } = await ponerAlDia(vuelve);
    expect(rellenadas).toBeGreaterThan(6 * 15);
    // Lo hecho a mano sigue abierto y no es suyo: la caja de ese día se cortó sin él.
    expect(await retrato(aMano)).toBe(antes);
    expect(await loQueNoCuadra(organizacionId)).toEqual([]);
    // No se compara el total: mientras entra la semana que faltó, la más vieja se va quitando.
    const { rows } = await sql<{ dias: number; ventas: number }>`
      select count(distinct (created_at at time zone 'America/Mexico_City')::date)::int as dias, count(*)::int as ventas
        from ordenes where organizacion_id = ${organizacionId} and estado = 'pagada' and created_at > ${lista}`.execute(obtenerDb());
    expect(rows[0]?.dias).toBeGreaterThanOrEqual(7);
    expect(rows[0]?.ventas).toBeGreaterThanOrEqual(rellenadas);
    const otraVez = await ponerAlDia(new Date(acaba.getTime() + 60_000));
    expect(otraVez.rellenadas).toBe(0);
  }, 180_000);

  it('lo de hace más de cinco semanas se va quitando, y el almacén sigue cuadrando', async () => {
    const masTarde = new Date(vuelve.getTime() + DIA);
    await ponerAlDia(masTarde);
    const { primero } = await contar();
    expect(primero.getTime()).toBeGreaterThan(masTarde.getTime() - 37 * DIA);
    expect(await loQueNoCuadra(organizacionId)).toEqual([]);
    expect(await retrato(aMano)).toBe(antes);
    const { rows } = await sql`
      select 'caja' as que from sesiones_caja where organizacion_id = ${organizacionId} and cerrada_en < ${new Date(masTarde.getTime() - 38 * DIA)}
      union all select 'rastro' from auditoria where organizacion_id = ${organizacionId} and created_at < ${new Date(masTarde.getTime() - 38 * DIA)}`.execute(obtenerDb());
    expect(rows).toEqual([]);
  }, 120_000);
});
