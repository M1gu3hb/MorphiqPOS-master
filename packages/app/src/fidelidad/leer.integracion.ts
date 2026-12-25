import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { encender, leer, loQueEnsena, noPorque, ponerTarjeta, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { borrarTarjeta } from './de-quien-es.ts';
import { leerTarjeta } from './leer.ts';
import { sumarAMano } from './sumar.ts';

const DIA = 86_400_000;
let s: Servicio;
let ana: TarjetaDePrueba;
beforeEach(async () => {
  s = await servicioDePrueba();
  ana = await ponerTarjeta(s);
  await encender(s);
});
afterAll(cerrarDb);

const lee = (texto: string, quien: Quien = 'Mesera', senas: OtrasSenas = {}) =>
  s.como(quien, senas).intenta(leer, { texto });

describe('leer el código de una tarjeta', () => {
  it('da tres minutos con esa tarjeta, y repetirlo la misma persona contesta lo mismo', async () => {
    const ahora = new Date();
    const texto = loQueEnsena(s, ana, ahora);
    const una = await lee(texto, 'Mesera', { ahora });
    expect(una).toMatchObject({
      datos: { tarjeta: ana.id, fijo: false, hasta: new Date(ahora.getTime() + 180_000).toISOString() },
    });
    expect(await lee(texto, 'Mesera', { ahora })).toMatchObject({ datos: una.ok ? una.datos : null });
  });

  it('un código se lee una vez: en otras manos, o uno de antes, ya no', async () => {
    const ahora = new Date();
    const de = (lado: number) => loQueEnsena(s, ana, ahora, lado);
    expect(await lee(de(0), 'Mesera', { ahora })).toMatchObject({ ok: true });
    expect(await lee(de(0), 'Otro mesero', { ahora })).toMatchObject(noPorque('codigo-leido'));
    expect(await lee(de(-1), 'Otro mesero', { ahora })).toMatchObject(noPorque('codigo-leido'));
    expect(await lee(de(1), 'Otro mesero', { ahora })).toMatchObject({ ok: true });
  });

  it('dos aparatos con el mismo código en el mismo instante: uno', async () => {
    const texto = loQueEnsena(s, ana);
    const juntos = await Promise.all([lee(texto), lee(texto, 'Otro mesero')]);
    expect(juntos.map((uno) => uno.ok).toSorted()).toEqual([false, true]);
  });

  it('una foto vieja, uno inventado o el de otra tarjeta, no', async () => {
    expect(await lee(loQueEnsena(s, ana, new Date(), -3))).toMatchObject(noPorque('codigo-viejo'));
    const beto = await ponerTarjeta(s, { nombre: 'Beto' });
    const cruzado = loQueEnsena(s, { ...beto, llave: ana.llave });
    expect(await lee(cruzado)).toMatchObject(noPorque('codigo-viejo'));
    for (const texto of ['', 'https://ejemplo.mx/menu', `MF1.${'0'.repeat(26)}.A`]) {
      expect(await lee(texto)).toMatchObject(noPorque('codigo'));
    }
  });

  it('el fijo dice de quién es y no gasta el que cambia', async () => {
    expect(await lee(`mf1.${ana.llave}.a`)).toMatchObject({ datos: { tarjeta: ana.id, fijo: true } });
    expect(await lee(`MF1.${ana.llave}.A`, 'Otro mesero')).toMatchObject({ datos: { fijo: true } });
    expect(await lee(loQueEnsena(s, ana))).toMatchObject({ datos: { fijo: false } });
  });

  it('la de otro negocio, una borrada o sin la llave del servidor, no', async () => {
    const otro = await servicioDePrueba();
    await encender(otro);
    const texto = `MF1.${ana.llave}.A`;
    expect(await otro.como('Mesera').intenta(leer, { texto })).toMatchObject(noPorque('codigo'));
    expect(await s.como('Mesera').intenta(leerTarjeta(null), { texto })).toMatchObject(noPorque('apagado'));
    await s.como('Dueña').hace(borrarTarjeta, { tarjeta: ana.id });
    expect(await lee(texto)).toMatchObject(noPorque('codigo'));
  });

  it('lo que dice el código no queda en la auditoría', async () => {
    const texto = loQueEnsena(s, ana);
    await lee(texto);
    const filas = await obtenerDb()
      .selectFrom('auditoria').selectAll().where('organizacion_id', '=', s.negocio.organizacionId).execute();
    const todo = JSON.stringify(filas, (_, valor: unknown) => (typeof valor === 'bigint' ? String(valor) : valor));
    expect(todo).toContain('fidelidad.leer');
    expect(todo).not.toContain(ana.llave);
  });
});

describe('olvidar a quien ya no viene', () => {
  const datos = (id: string) =>
    obtenerDb().selectFrom('fidelidad_tarjetas').selectAll().where('id', '=', id).executeTakeFirstOrThrow();

  it('al leer una, borra los datos de las que llevan más de lo que el negocio los guarda', async () => {
    await encender(s, { guardaDias: 180 });
    const alta = new Date(Date.now() - 200 * DIA);
    const vieja = await ponerTarjeta(s, { nombre: 'Ya no viene', alta });
    const vino = await ponerTarjeta(s, { nombre: 'Vino hace poco', alta });
    const deVuelta = await ponerTarjeta(s, { nombre: 'Hoy volvió', alta });
    await s.como('Gerente').hace(sumarAMano, { tarjeta: vino.id, cuanto: 1, motivo: 'Tarjeta de papel' });
    await lee(`MF1.${deVuelta.llave}.A`);
    expect(await datos(vieja.id)).toMatchObject({ nombre: null, telefono: null, llave: null });
    expect((await datos(vieja.id)).borrada_en).not.toBeNull();
    for (const sigue of [ana, vino, deVuelta]) expect((await datos(sigue.id)).telefono).toBe(sigue.telefono);
  });
});
