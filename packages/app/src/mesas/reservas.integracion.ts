import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { abrirMesa } from './abrir.ts';
import {
  cancelarReserva,
  moverReserva,
  regresarAServicio,
  reservarMesa,
  sacarDeServicio,
} from './reservas.ts';
import { mesaPorLimpiar } from './soltar.ts';

afterAll(cerrarDb);

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});

const mesera = () => s.como('Mesera');
const PARA = { hora: '21:00', nombre: 'Familia de prueba', personas: 4 };
const reservar = async (numero: number, mas = {}) =>
  (await mesera().hace(reservarMesa, { mesaId: s.mesa(numero), ...PARA, ...mas })).reservaId;
const mesa = async (numero: number) =>
  (await mesera().hace(verSalon, {})).mesas.find((una) => una.numero === numero);

describe('reservar', () => {
  it('la mesa sigue libre y la espera alguien; al sentarlos se cierra', async () => {
    const reservaId = await reservar(1);
    expect(await mesa(1)).toMatchObject({ estado: 'libre', reserva: PARA });
    await mesera().hace(abrirMesa, { mesaId: s.mesa(1), personas: 4 });
    expect((await mesa(1))?.reserva).toBeNull();
    const { estado } = await obtenerDb()
      .selectFrom('reservas_mesa')
      .select('estado')
      .where('id', '=', reservaId)
      .executeTakeFirstOrThrow();
    expect(estado).toBe('sentada');
  });

  it('dos aparatos a la vez: una sola; y no donde no caben, ni en una ocupada', async () => {
    const pedir = (numero: number, mas = {}) =>
      mesera().intenta(reservarMesa, { mesaId: s.mesa(numero), ...PARA, ...mas });
    const dos = await Promise.all([pedir(1), pedir(1)]);
    expect(dos.filter((una) => una.ok)).toHaveLength(1);
    expect(dos.find((una) => !una.ok)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await pedir(2, { personas: 5 })).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    await mesera().hace(abrirMesa, { mesaId: s.mesa(2), personas: 1 });
    expect(await pedir(2)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await pedir(3, { hora: '24:00' })).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
  });

  it('se pasa a otra mesa con todo, y se cancela; la que ya no es ésa no se toca', async () => {
    const reservaId = await reservar(1);
    await reservar(2);
    const mover = (haciaId: string) =>
      mesera().intenta(moverReserva, { mesaId: s.mesa(1), reservaId, haciaId });
    expect(await mover(s.mesa(2))).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await mover(s.mesa(3))).toMatchObject({ ok: true });
    expect([(await mesa(1))?.reserva, (await mesa(3))?.reserva]).toMatchObject([null, PARA]);
    // Otro aparato la sigue viendo en la 1, donde ya hay otra: no se mueve ninguna de las dos.
    await reservar(1, { nombre: 'Otra familia' });
    expect(await mover(s.mesa(4))).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect([(await mesa(1))?.reserva, (await mesa(3))?.reserva]).toMatchObject([
      { nombre: 'Otra familia' },
      PARA,
    ]);
    expect(
      await mesera().intenta(cancelarReserva, { mesaId: s.mesa(1), reservaId }),
    ).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    await mesera().hace(cancelarReserva, { mesaId: s.mesa(3), reservaId });
    expect((await mesa(3))?.reserva).toBeNull();
    // Deshacer una cancelación es volver a reservar.
    await reservar(3);
  });

  it('la cocina no reserva, y una mesa de otra sucursal no existe', async () => {
    const entrada = { mesaId: s.mesa(1), ...PARA };
    expect(await s.como('Cocinero').intenta(reservarMesa, entrada)).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    expect(
      await mesera().intenta(reservarMesa, { ...entrada, mesaId: s.ajena.mesaId }),
    ).toMatchObject(regla('MESA_NO_ENCONTRADA'));
    const reservaId = await reservar(1);
    expect(
      await mesera().intenta(moverReserva, {
        mesaId: s.mesa(1),
        reservaId,
        haciaId: s.ajena.mesaId,
      }),
    ).toMatchObject(regla('MESA_NO_ENCONTRADA'));
  });
});

describe('fuera de servicio', () => {
  it('sale con su motivo, no se puede usar, y vuelve libre', async () => {
    const mesaId = s.mesa(1);
    await mesera().hace(mesaPorLimpiar, { mesaId });
    expect(await mesera().hace(sacarDeServicio, { mesaId, motivo: 'Pata rota' })).toEqual({
      motivo: 'Pata rota',
    });
    // Otro toque deja el primer motivo.
    expect(await mesera().hace(sacarDeServicio, { mesaId, motivo: 'Otro motivo' })).toEqual({
      motivo: 'Pata rota',
    });
    expect((await mesa(1))?.fuera).toBe('Pata rota');
    for (const intento of [
      mesera().intenta(abrirMesa, { mesaId, personas: 2 }),
      mesera().intenta(reservarMesa, { mesaId, ...PARA }),
    ]) {
      expect(await intento).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    }
    await mesera().hace(regresarAServicio, { mesaId });
    await mesera().hace(regresarAServicio, { mesaId });
    expect(await mesa(1)).toMatchObject({ estado: 'libre', fuera: null });
    await mesera().hace(abrirMesa, { mesaId, personas: 2 });
  });

  it('con gente o con una reserva encima no sale; sentar y sacar a la vez, sólo uno', async () => {
    await mesera().hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    await reservar(2);
    const sacar = (numero: number) =>
      mesera().intenta(sacarDeServicio, { mesaId: s.mesa(numero), motivo: 'Pata rota' });
    expect(await sacar(1)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    expect(await sacar(2)).toMatchObject(regla('MESA_NO_DISPONIBLE'));
    const dos = await Promise.all([
      sacar(3),
      mesera().intenta(abrirMesa, { mesaId: s.mesa(3), personas: 2 }),
    ]);
    expect(dos.filter((uno) => uno.ok)).toHaveLength(1);
  });
});
