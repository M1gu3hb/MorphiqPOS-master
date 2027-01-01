import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import { cerrarDb, conTransaccion, repoExpo } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { Entorno } from '../../entorno.ts';
import { comoDueno } from '../../pruebas/dueno.ts';
import { crearNegocio } from '../negocio.ts';
import { RESTAURANTE_DE_DEMOSTRACION } from '../restaurante.ts';
import { llenar, type PorLlenar } from './expo.ts';
import { NEGOCIO_DE_PRUEBA } from './taller.ts';

/** El guion que llena el negocio de prueba, de punta a punta. Con pocos días de ventas, para que no tarde. */

const AHORA = new Date('2026-12-17T23:30:00-06:00');
/** La víspera es el último día que se llena: así también se prueban los dos días que van juntos. */
const PARA = '2026-12-18';
const EN_LA_EXPO = new Date('2026-12-18T15:00:00-06:00');
/** Vive días enteros: con la computadora ocupada, tarda. */
const UN_RATO_MS = 240_000;
const entorno: Entorno = {
  secretoSesion: randomBytes(32).toString('hex'),
  pimienta: randomBytes(32).toString('hex'),
  clavePines: null,
  organizacion: NEGOCIO_DE_PRUEBA,
  origenes: [],
  cookiesSeguras: true,
  secretoDeClientes: null,
  origenDeClientes: null,
  reservasAbiertas: false,
};
const correr = (cambios: Partial<PorLlenar> = {}) =>
  llenar({ entorno, ahora: AHORA, para: PARA, ensayo: false, dias: 4, avisa: () => undefined, ...cambios });

async function vaciar(): Promise<void> {
  const guion = await readFile(new URL('../../../../../scripts/expo-vaciar.sql', import.meta.url), 'utf8');
  await comoDueno((tx) => sql.raw(guion).execute(tx));
}

let negocioId: string;
/** Lo que Registros señala ese día: lo que autorizó gerencia en una cuenta, y lo que se canceló ya hecho. */
async function paraMirar(dia: string): Promise<unknown> {
  return conTransaccion(async (tx) => {
    const { rows } = await sql`
      select count(*) filter (where accion = 'cuenta.descontar' and payload ? 'autoriza')::int as descuentos,
             count(*) filter (where payload -> 'cancelado' ->> 'estaba' = 'listo')::int as hechos
        from auditoria
       where organizacion_id = ${negocioId} and (created_at at time zone 'America/Mexico_City')::date = ${dia}::date
    `.execute(tx);
    return rows[0];
  });
}
async function nombres(): Promise<readonly string[]> {
  return conTransaccion(async (tx) => {
    const { rows } = await sql<{ nombre: string }>`
      select p.nombre from empleos e join personas p on p.id = e.persona_id where e.organizacion_id = ${negocioId}
    `.execute(tx);
    return rows.map(({ nombre }) => nombre);
  });
}
/** Todo lo que cuenta algo: si algo se repitiera o faltara, cambiaría. */
async function retrato(): Promise<Readonly<Record<string, unknown>>> {
  return conTransaccion(async (tx) => {
    const { rows } = await sql<Record<string, unknown>>`
      select (select count(*)::int from ordenes where organizacion_id = ${negocioId}) as cuentas,
             (select sum(total_centavos)::text from ordenes where organizacion_id = ${negocioId}) as vendido,
             (select sum(monto_centavos)::text from pagos where organizacion_id = ${negocioId}) as pagado,
             (select count(*)::int from sesiones_caja where organizacion_id = ${negocioId} and estado <> 'abierta') as cortes,
             (select count(*)::int from sesiones_caja where organizacion_id = ${negocioId} and estado = 'abierta') as abiertas,
             (select count(*)::int from mesas where organizacion_id = ${negocioId} and estado <> 'libre') as ocupadas,
             (select sum(round(cantidad, 3))::text from existencias where organizacion_id = ${negocioId}) as almacen,
             (select count(*)::int from existencias where organizacion_id = ${negocioId} and cantidad < 0) as en_negativo,
             (select count(*)::int from auditoria where organizacion_id = ${negocioId}) as registros
    `.execute(tx);
    return { ...rows[0], ...(await repoExpo.loQueHay(tx, negocioId)) };
  });
}

beforeAll(async () => {
  const esta = await conTransaccion((tx) => repoExpo.leerPorSlug(tx, NEGOCIO_DE_PRUEBA));
  if (esta === null) await conTransaccion((tx) => crearNegocio(tx, { ...RESTAURANTE_DE_DEMOSTRACION, slug: NEGOCIO_DE_PRUEBA }));
  else await vaciar();
  negocioId = (esta ?? (await conTransaccion((tx) => repoExpo.leerPorSlug(tx, NEGOCIO_DE_PRUEBA))))?.id ?? '';
});
afterAll(cerrarDb);

describe('llenar el negocio de prueba', () => {
  let lleno: Awaited<ReturnType<typeof retrato>>;

  it('se niega con cualquier otro negocio, y al ensayar no escribe nada', async () => {
    const otro = `otro-${randomBytes(4).toString('hex')}`;
    await conTransaccion((tx) => crearNegocio(tx, { ...RESTAURANTE_DE_DEMOSTRACION, slug: otro }));
    await expect(correr({ entorno: { ...entorno, organizacion: otro } })).rejects.toThrow();
    const antes = await retrato();
    await correr({ ensayo: true });
    expect(await retrato()).toEqual(antes);
  });

  it('deja ventas cuadradas, cajas cortadas, mesas libres y el almacén sin negativos', async () => {
    await correr();
    lleno = await retrato();
    expect(lleno).toMatchObject({ abiertas: 0, ocupadas: 0, en_negativo: 0 });
    expect(Number(lleno['cuentas'])).toBeGreaterThan(40);
    expect(lleno['pagado']).toBe(lleno['vendido']);
  }, UN_RATO_MS);

  it('correrlo otra vez no repite nada, y con otra fecha se niega', async () => {
    await correr({ para: null });
    expect(await retrato()).toEqual(lleno);
    await expect(correr({ para: '2027-01-05' })).rejects.toThrow('hay que vaciarlo');
  });

  it('vaciado y cortado a la mitad, al seguir queda igual que de corrido', async () => {
    await vaciar();
    expect(Object.values(await conTransaccion((tx) => repoExpo.loQueHay(tx, negocioId))).every((cuantos) => cuantos === 0)).toBe(true);
    const seCorta = (texto: string) => {
      if (texto.includes('2026-12-15')) throw new Error('Se fue la luz.');
    };
    await expect(correr({ avisa: seCorta })).rejects.toThrow('Se fue la luz.');
    await correr();
    // La segunda caja y la dirección de su página se quedaron: ésas no se vuelven a poner, ni a registrar.
    expect({ ...(await retrato()), registros: lleno['registros'] }).toEqual(lleno);
  }, UN_RATO_MS);

  it('el día de la expo va del 5 al 25 % arriba de ayer, con una sola cosa que mirar y el equipo con su nombre', async () => {
    const dicho: string[] = [];
    await correr({ ahora: EN_LA_EXPO, para: null, avisa: (texto) => dicho.push(texto) });
    const [, va] = /Hoy va ([\d.]+) % arriba de ayer/.exec(dicho.join('\n')) ?? [];
    expect(Number(va)).toBeGreaterThanOrEqual(5);
    expect(Number(va)).toBeLessThanOrEqual(25);
    expect(await paraMirar(PARA)).toEqual({ descuentos: 1, hechos: 0 });
    expect(await paraMirar('2026-12-17')).toEqual({ descuentos: 0, hechos: 1 });
    expect((await nombres()).filter((nombre) => /prueba|^Meser/.test(nombre))).toEqual([]);
    expect(await nombres()).toContain('Ofelia Cantoral');
  }, UN_RATO_MS);
});
