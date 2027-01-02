import { randomUUID } from 'node:crypto';

import { cerrarDb, conTransaccion, migracionesQueFaltan, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { crearPuerta } from '../../http/puerta.ts';
import { asignarPin } from '../../identidad/asignar-pin.ts';
import { CARTA_DE_PRUEBA } from '../../pruebas/carta.ts';
import { entornoDe, navegadorEn } from '../../pruebas/navegador.ts';
import { negocioDePrueba, type NegocioDePrueba } from '../../pruebas/negocio.ts';
import type { Aparato } from '../../pruebas/pareja.ts';
import { RUTAS } from '../../rutas.ts';
import { RUTAS_DE_DEMOSTRACION } from './rutas.ts';

/**
 * El código puede llegar antes que su migración, la 566. En una base que todavía no la tiene, el restaurante trabaja igual y sólo el
 * modo automático está apagado. Por la puerta de verdad, contra la base que se deja sin ella (scripts/motor-pruebas.mjs).
 */

const PIN = { duena: '6293', mesera: '7418', nuevo: '3850' } as const;
let negocio: NegocioDePrueba;
let duena: Aparato;
let mesera: Aparato;
let otro: () => Aparato;

const pide = async (quien: Aparato, accion: string, entrada: unknown = {}) => {
  const { estado, cuerpo } = await quien.pedir(accion, entrada, randomUUID());
  const { datos, error } = cuerpo as { readonly datos?: unknown; readonly error?: unknown };
  return { estado, datos, error };
};
const sale = async (quien: Aparato, accion: string, entrada?: unknown) => {
  const { estado, datos, error } = await pide(quien, accion, entrada);
  expect([accion, estado, error]).toEqual([accion, 200, undefined]);
  return datos as Readonly<Record<string, unknown>>;
};

beforeAll(async () => {
  vi.stubEnv('DATABASE_URL', process.env['MOTOR_PRUEBAS_SIN'] ?? '');
  negocio = await negocioDePrueba({ carta: CARTA_DE_PRUEBA });
  const { organizacionId, slug } = negocio;
  const entorno = { ...entornoDe(slug), clavePines: Buffer.alloc(32, 7) };
  await asignarPin({ organizacionId, identidadId: negocio.ambito('dueno').identidadId, pin: PIN.duena }, entorno.pimienta);
  await asignarPin({ organizacionId, identidadId: negocio.ambito('mesero').identidadId, pin: PIN.mesera }, entorno.pimienta);
  otro = () => navegadorEn(crearPuerta(RUTAS, () => entorno), randomUUID());
  [duena, mesera] = [otro(), otro()];
});
afterAll(async () => {
  await cerrarDb();
  vi.unstubAllEnvs();
});

it('de verdad no está, y el motor arranca: no la cuenta entre las que le faltan', async () => {
  const { rows } = await sql`select to_regclass('public.demostracion') as tabla, to_regprocedure('public.unir_demostracion(text, text, bigint)') as funcion`.execute(obtenerDb());
  expect(rows).toEqual([{ tabla: null, funcion: null }]);
  expect(await conTransaccion(migracionesQueFaltan)).toEqual([]);
});

describe('el restaurante trabaja igual', () => {
  it('cada quien entra con su PIN, sale y vuelve a entrar en el mismo aparato', async () => {
    expect((await duena.entrar(PIN.duena)).estado).toBe(200);
    expect((await mesera.entrar('9999')).estado).toBe(401);
    expect((await mesera.entrar(PIN.mesera)).estado).toBe(200);
    expect(await sale(mesera, 'sesion')).toMatchObject({ nombre: 'Mesera', rol: 'mesero', demostracion: null });
    await sale(mesera, 'salir');
    expect((await mesera.entrar(PIN.mesera)).estado).toBe(200);
  });

  let cuentaId: unknown;
  it('se abre una mesa, se pide y se manda a la cocina', async () => {
    ({ cuentaId } = await sale(mesera, 'abrir-mesa', { mesaId: negocio.mesas.get(1), personas: 2 }));
    await sale(mesera, 'guardar-renglones', { cuentaId, agregar: [{ productoId: negocio.carta.platillos.get('Sopa'), cantidad: 1 }] });
    await sale(mesera, 'enviar-cocina', { cuentaId });
  });

  it('el PIN de gerencia autoriza, y uno que no es se dice', async () => {
    const descuento = { cuentaId, descuento: { tipo: 'porcentaje', valor: 5_000, motivo: 'Cumpleaños' } };
    await sale(mesera, 'descuento', { ...descuento, pinDeGerencia: PIN.duena });
    expect(await pide(mesera, 'descuento', { ...descuento, pinDeGerencia: '5151' })).toMatchObject({ error: { datos: { regla: 'PIN_DE_GERENCIA_INVALIDO' } } });
  });

  it('el equipo: se ve, se le da otro PIN, se ve cuál es, se le cambia el puesto, se da de baja y regresa', async () => {
    const persona = negocio.ambito('mesero').empleoId;
    expect(await sale(duena, 'personas')).toBeTruthy();
    await sale(duena, 'dar-pin', { persona, pin: PIN.nuevo });
    expect(await sale(duena, 'ver-pin', { persona, pinDeGerencia: PIN.duena })).toMatchObject({ pin: PIN.nuevo });
    expect([(await otro().entrar(PIN.mesera)).estado, (await mesera.entrar(PIN.nuevo)).estado]).toEqual([401, 200]);
    await sale(duena, 'poner-puesto', { persona, puesto: 'cajero' });
    await sale(duena, 'baja-de-persona', { persona });
    expect((await mesera.entrar(PIN.nuevo)).estado).toBe(401);
    const { pin } = await sale(duena, 'regresar-persona', { persona });
    expect((await mesera.entrar(String(pin))).estado).toBe(200);
  });

  it('los aparatos: a uno se le cierra la sesión y luego se olvida', async () => {
    const suyo = async () =>
      (
        await sql<{ aparatoId: string; version: number }>`
          select t.id as "aparatoId", t.version from terminales t join sesiones x on x.terminal_id = t.id
           where x.empleo_id = ${negocio.ambito('mesero').empleoId} order by x.creada_en desc limit 1`.execute(obtenerDb())
      ).rows[0];
    await sale(duena, 'cerrar-sesion-de-aparato', await suyo());
    expect((await mesera.pedir('sesion')).estado).toBe(401);
    await sale(duena, 'olvidar-aparato', { ...(await suyo()), pinDeGerencia: PIN.duena });
  });
});

it('y el modo automático está apagado: todas sus rutas dicen que no', async () => {
  const pantalla = randomUUID();
  const cuerpos: Readonly<Record<string, unknown>> = {
    demostracion: { pantalla },
    'demostracion-vuelta': { pantalla },
    'demostracion-ritmo': { ritmo: 'real' },
    'demostracion-por-reiniciar': {},
    'demostracion-reiniciar': { confirmo: true, lado: 'viva', pinDeGerencia: PIN.duena },
    'demostracion-cambiar': { a: 'viva' },
  };
  expect(Object.keys(cuerpos).toSorted()).toEqual(Object.keys(RUTAS_DE_DEMOSTRACION).toSorted());
  for (const [accion, cuerpo] of Object.entries(cuerpos)) {
    expect([accion, await pide(duena, accion, cuerpo)]).toMatchObject([accion, { estado: 403, error: { codigo: 'SIN_PERMISO' } }]);
  }
});
