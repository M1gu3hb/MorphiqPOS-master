import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { abrirCaja } from './caja/abrir.ts';
import { agregarCaja } from './caja/cajas-del-negocio.ts';
import { verCaja } from './caja/ver.ts';
import { verIntento } from './intento.ts';
import { servicioDePrueba, type Servicio } from './pruebas/servicio.ts';

/** «¿Sí pasó?»: la pantalla se quedó sin respuesta y pregunta con la misma clave antes de ofrecer repetir. */

let s: Servicio;
beforeAll(async () => {
  s = await servicioDePrueba();
  // Una nueva nace con una caja: aquí se abren tres.
  await s.como('Dueña').hace(agregarCaja, {});
  await s.como('Dueña').hace(agregarCaja, {});
});
afterAll(cerrarDb);

const pregunta = (clave: string) => ({ comando: 'caja.abrir', clave });

const guardadas = async (clave: string) =>
  (
    await obtenerDb()
      .selectFrom('comandos_ejecutados')
      .select('id')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('idempotency_key', '=', clave)
      .execute()
  ).length;

describe('preguntar por un intento', () => {
  it('uno que nunca llegó no pasó, y preguntar no aparta la clave ni abre nada', async () => {
    const clave = randomUUID();
    const cajero = s.como('Cajero', { aparato: 'barra' });
    expect(await cajero.hace(verIntento, pregunta(clave))).toEqual({ paso: false });
    expect(await guardadas(clave)).toBe(0);
    expect((await cajero.hace(verCaja, {})).abiertas).toEqual([]);
  });

  it('uno que sí pasó lo dice, y repetirlo con su clave contesta lo mismo sin abrir otra', async () => {
    const clave = randomUUID();
    const cajero = s.como('Cajero', { aparato: 'caja', clave });
    const abierta = await cajero.hace(abrirCaja, { lugar: 1, fondoCentavos: 150_050 });
    expect(await cajero.hace(verIntento, pregunta(clave))).toEqual({ paso: true });
    const otra = await cajero.intenta(abrirCaja, { lugar: 1, fondoCentavos: 150_050 });
    expect(otra).toMatchObject({ ok: true, reintento: true, datos: { cajaId: abierta.cajaId } });
    expect((await cajero.hace(verCaja, {})).abiertas).toHaveLength(1);
  });

  it('el de otra persona no se dice', async () => {
    const clave = randomUUID();
    await s
      .como('Gerente', { aparato: 'barra', clave })
      .hace(abrirCaja, { lugar: 2, fondoCentavos: 100_000 });
    const respuesta = await s.como('Mesera').intenta(verIntento, pregunta(clave));
    expect(respuesta).toMatchObject({ ok: false, error: { codigo: 'NO_ENCONTRADO' } });
  });

  it('uno que todavía no termina no se da por perdido', async () => {
    const clave = randomUUID();
    let soltar = () => {};
    const espera = new Promise<void>((listo) => (soltar = listo));
    let apartada = () => {};
    const yaAparto = new Promise<void>((listo) => (apartada = listo));
    const lenta = s
      .como('Cajero', {
        aparato: 'piso',
        clave,
        antesDeGuardar: async () => {
          apartada();
          await espera;
        },
      })
      .hace(abrirCaja, { lugar: 3, fondoCentavos: 50_000 });
    await yaAparto;
    const respuesta = await s.como('Cajero').intenta(verIntento, pregunta(clave));
    expect(respuesta).toMatchObject({ ok: false, error: { codigo: 'COMANDO_EN_CURSO' } });
    soltar();
    await lenta;
    expect(await s.como('Cajero').hace(verIntento, pregunta(clave))).toEqual({ paso: true });
  });
});

describe('con cuánto abrió cada caja', () => {
  it('lo ve quien lleva la caja, desde cualquier aparato; quien atiende mesas, no', async () => {
    const barra = async (quien: 'Cajero' | 'Dueña' | 'Mesera') =>
      (await s.como(quien).hace(verCaja, {})).abiertas.find((una) => una.lugar === 1)?.fondoCentavos;
    expect(await barra('Cajero')).toBe(150_050);
    expect(await barra('Dueña')).toBe(150_050);
    expect(await barra('Mesera')).toBeNull();
  });
});
