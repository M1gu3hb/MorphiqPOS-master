import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  alCorriente, ayerAlMediodia, cuentaAMano, demostracionDePrueba, marcha, pasear, retrato, type DemostracionDePrueba,
} from '../../pruebas/demostracion.ts';
import { cancelarRenglon } from '../../orden/cancelar.ts';
import { guardarRenglones } from '../../orden/guardar.ts';
import { cambiarRitmo } from './ritmo.ts';
import { verDemostracion } from './ver.ts';
import { vueltaDeDemostracion } from './vuelta.ts';

/** De quién es el turno cuando hay varias pantallas, y qué pasa cuando alguien mete la mano. */

const SEGUNDO = 1_000;
const MINUTO = 60 * SEGUNDO;
const [A, B] = [crypto.randomUUID(), crypto.randomUUID()];
let d: DemostracionDePrueba;
let ahora: Date;
let organizacionId: string;

beforeEach(async () => {
  d = await demostracionDePrueba({ recetas: false });
  ({ organizacionId } = d.viva);
  ahora = ayerAlMediodia();
  await alCorriente(organizacionId, ahora);
});
afterAll(cerrarDb);

const vuelta = (pantalla: string, cuando: Date) => d.hace('mesero', vueltaDeDemostracion, { pantalla }, { ahora: cuando });
const toca = async (pantalla: string, cuando: Date) => (await d.hace('mesero', verDemostracion, { pantalla }, { ahora: cuando })).toca;
const cuentas = async () => {
  const { rows } = await sql<{ id: string }>`select id from ordenes where organizacion_id = ${organizacionId} order by created_at, id`.execute(obtenerDb());
  return rows.map(({ id }) => id);
};
const siguiente = async () => (await marcha(organizacionId)).siguiente_en ?? new Date(0);

describe('dos pantallas abiertas', () => {
  it('las dos a la vez: una mueve y la otra se entera de que no le toca', async () => {
    const [una, otra] = await Promise.all([vuelta(A, ahora), vuelta(B, ahora)]);
    expect([una.deOtra, otra.deOtra].toSorted()).toEqual([false, true]);
    expect(una.pasos + otra.pasos).toBe(1);
    expect(await cuentas()).toHaveLength(1);
  });

  it('muchas veces seguidas y a la vez, nunca duplican una cuenta ni un cobro', async () => {
    let cuando = ahora;
    for (let i = 0; i < 25; i += 1) {
      const dos = await Promise.all([vuelta(A, cuando), vuelta(B, cuando)]);
      expect(dos.filter(({ deOtra }) => !deOtra)).toHaveLength(1);
      cuando = await siguiente();
    }
    const { rows } = await sql`
      select orden_id from pagos where organizacion_id = ${organizacionId} group by orden_id having count(*) > 1
      union all select mesa_id from ordenes where organizacion_id = ${organizacionId} and estado in ('abierta', 'en_preparacion', 'lista') and mesa_id is not null
       group by mesa_id having count(*) > 1`.execute(obtenerDb());
    expect(rows).toEqual([]);
    expect((await cuentas()).length).toBeGreaterThan(3);
  });

  it('antes de su hora no hace nada, aunque sea suya', async () => {
    await vuelta(A, ahora);
    const antes = await cuentas();
    const otra = await vuelta(A, new Date(ahora.getTime() + SEGUNDO));
    expect(otra).toEqual({ deOtra: false, pasos: 0, rellenadas: 0, sigue: false, detenida: null });
    expect(await cuentas()).toEqual(antes);
  });

  it('si una se cierra, la otra sigue', async () => {
    await vuelta(A, ahora);
    const cuando = await siguiente();
    // A su hora sólo le toca a quien lo lleva.
    expect(await toca(A, cuando)).toBe(true);
    expect(await toca(B, cuando)).toBe(false);
    // Ya nadie contestó: un rato después lo toma la otra.
    const luego = new Date(cuando.getTime() + 21 * SEGUNDO);
    expect(await toca(B, luego)).toBe(true);
    expect((await vuelta(B, luego)).deOtra).toBe(false);
    expect((await marcha(organizacionId)).pantalla).toBe(B);
    expect((await vuelta(A, luego)).deOtra).toBe(true);
  });

  it('la misma llamada repetida, por una red mala, cuenta una vez', async () => {
    const clave = crypto.randomUUID();
    const una = await d.hace('mesero', vueltaDeDemostracion, { pantalla: A }, { ahora, clave });
    const otra = await d.hace('mesero', vueltaDeDemostracion, { pantalla: A }, { ahora: new Date(ahora.getTime() + 5 * MINUTO), clave });
    expect(otra).toEqual(una);
    expect(await cuentas()).toHaveLength(1);
  });
});

describe('cuando alguien mete la mano', () => {
  const suya = async () => {
    const { rows } = await sql<{ cuentaId: string; mesaId: string }>`
      select o.id as "cuentaId", o.mesa_id as "mesaId" from demostracion_cuentas c join ordenes o on o.id = c.orden_id
       where c.organizacion_id = ${organizacionId} and c.sigue is not null and o.mesa_id is not null
         and exists (select 1 from orden_lineas l where l.orden_id = o.id) order by o.created_at limit 1`.execute(obtenerDb());
    const [una] = rows;
    if (una === undefined) throw new Error('No hay ninguna cuenta suya con algo pedido.');
    return una;
  };

  it('la cuenta que alguien tocó ya es suya: no se cobra ni se limpia sola', async () => {
    const { acaba } = await pasear(d, { desde: ahora, hasta: new Date(ahora.getTime() + 90 * SEGUNDO), pantalla: A });
    const { cuentaId } = await suya();
    const { rows } = await sql<{ id: string }>`
      select p.id from productos p where p.organizacion_id = ${organizacionId}
         and not exists (select 1 from producto_modificadores m where m.producto_id = p.id) limit 1`.execute(obtenerDb());
    await d.hace('mesero', guardarRenglones, { cuentaId, agregar: [{ productoId: rows[0]?.id ?? '', cantidad: 1 }] }, { ahora: acaba });
    const antes = await retrato([cuentaId]);
    await pasear(d, { desde: acaba, hasta: new Date(acaba.getTime() + 15 * MINUTO), pantalla: A });
    expect(await retrato([cuentaId])).toBe(antes);
  });

  it('la que alguien cobró a mano tampoco la vuelve a tocar', async () => {
    const { acaba } = await pasear(d, { desde: ahora, hasta: new Date(ahora.getTime() + 90 * SEGUNDO), pantalla: A });
    const { cuentaId } = await suya();
    const { rows } = await sql<{ id: string }>`select id from orden_lineas where orden_id = ${cuentaId} and anulada_en is null limit 1`.execute(obtenerDb());
    const cancelada = await d.intenta('gerente', cancelarRenglon, { cuentaId, lineaId: rows[0]?.id, motivo: 'Prueba' }, { ahora: acaba, autoriza: 'gerente' });
    expect(cancelada.ok).toBe(true);
    const antes = await retrato([cuentaId]);
    await pasear(d, { desde: acaba, hasta: new Date(acaba.getTime() + 15 * MINUTO), pantalla: A });
    expect(await retrato([cuentaId])).toBe(antes);
  });

  it('si el paso de una cuenta falla por algo que no es una regla, las demás siguen y queda en los registros', async () => {
    const registrado = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { acaba } = await pasear(d, { desde: ahora, hasta: new Date(ahora.getTime() + 90 * SEGUNDO), pantalla: A });
    const { cuentaId } = await suya();
    // Como si se hubiera guardado de una forma que la acción ya no acepta.
    await sql`update demostracion_cuentas set sigue = 'pedir', toca_en = ${acaba},
                     plan = jsonb_set(jsonb_set(plan, '{pedidas}', '0'), '{plan,rondas,0,0,cantidad}', '0') where orden_id = ${cuentaId}`.execute(obtenerDb());
    const antes = await retrato([cuentaId]);
    const habia = (await cuentas()).length;
    await pasear(d, { desde: acaba, hasta: new Date(acaba.getTime() + 15 * MINUTO), pantalla: A });
    expect((await cuentas()).length).toBeGreaterThan(habia);
    expect(await retrato([cuentaId])).toBe(antes);
    const fallas = registrado.mock.calls.map(([linea]) => String(linea));
    registrado.mockRestore();
    // Las tres veces que se intentó; luego se queda para la gente.
    expect(fallas).toHaveLength(3);
    expect(fallas.every((linea) => linea.includes('"nivel":"error"') && linea.includes(organizacionId) && linea.includes('Zod'))).toBe(true);
  });

  it('al volver después de horas, en una mesa que tenía gente no aparece nadie más', async () => {
    const deLaGente: string[] = [];
    for (const mesa of d.viva.mesas.keys()) deLaGente.push(await cuentaAMano(d, { mesa, platillos: 1, ahora }));
    const vuelve = new Date(ahora.getTime() + 6 * 60 * MINUTO);
    expect(await vuelta(A, vuelve)).toMatchObject({ detenida: null, sigue: true });
    const { rows } = await sql`
      select id from ordenes where organizacion_id = ${organizacionId} and mesa_id is not null and id <> all(${deLaGente}::uuid[])`.execute(obtenerDb());
    expect(rows).toEqual([]);
  });

  it('con todas las mesas ocupadas por la gente, no sienta a nadie', async () => {
    const mesas = [...d.viva.mesas.keys()];
    const deLaGente: string[] = [];
    for (const mesa of mesas) deLaGente.push(await cuentaAMano(d, { mesa, platillos: 1, ahora }));
    const antes = await retrato(deLaGente);
    await pasear(d, { desde: ahora, hasta: new Date(ahora.getTime() + 10 * MINUTO), pantalla: A });
    expect(await retrato(deLaGente)).toBe(antes);
    const { rows } = await sql<{ cuantas: number }>`
      select count(*)::int as cuantas from demostracion_cuentas c join ordenes o on o.id = c.orden_id
       where c.organizacion_id = ${organizacionId} and o.mesa_id is not null`.execute(obtenerDb());
    expect(rows[0]?.cuantas).toBe(0);
  });
});

describe('el ritmo', () => {
  it('en Real llega gente más despacio, y se puede cambiar desde la pareja', async () => {
    await d.hace('dueno', cambiarRitmo, { ritmo: 'real' }, { ahora });
    const { vueltas } = await pasear(d, { desde: ahora, hasta: new Date(ahora.getTime() + 30 * MINUTO), pantalla: A });
    expect(vueltas / 30).toBeLessThanOrEqual(1.4);
    expect((await d.hace('mesero', verDemostracion, { pantalla: A }, { ahora })).ritmo).toBe('real');
  });

  it('sólo lo cambia quien administra', async () => {
    const respuesta = await d.intenta('mesero', cambiarRitmo, { ritmo: 'real' }, { ahora });
    expect(respuesta).toMatchObject({ ok: false, error: { codigo: 'SIN_PERMISO' } });
  });
});
