import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { verCaja } from '../caja/ver.ts';
import { cobrada, encender, noPorque, ponerTarjeta, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { canjear } from './canjear.ts';
import { borrarTarjeta, ponerDelEquipo } from './de-quien-es.ts';
import { deshacerDeTarjeta } from './deshacer.ts';
import { sumar, sumarAMano } from './sumar.ts';
import { verTarjeta } from './ver.ts';

let s: Servicio;
let ana: TarjetaDePrueba;
beforeEach(async () => {
  s = await servicioDePrueba();
  ana = await ponerTarjeta(s);
  await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
  await encender(s, { topes: { porDia: 5 } });
});
afterAll(cerrarDb);

const PIN = { ok: false, error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } } };
const NO_ESTA = { ok: false, error: { codigo: 'NO_ENCONTRADO' } };
const suma = (cuentaId: string, quien: Quien = 'Mesera') => s.como(quien).hace(sumar, { tarjeta: ana.id, cuentaId });
const mano = (cuanto: number) => s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto, motivo: 'Tarjeta de papel' });
const deshace = (movimiento: string, quien: Quien = 'Mesera', senas: OtrasSenas = {}) =>
  s.como(quien, senas).intenta(deshacerDeTarjeta, { movimiento });
const avance = async () => (await s.como('Mesera').hace(verTarjeta, { tarjeta: ana.id })).avance;
const cancela = (cuentaId: string) =>
  s.como('Gerente', { aparato: 'caja' }).intenta(cancelarCobro, { cuentaId, motivo: 'Se cobró mal' });
const todos = () =>
  obtenerDb().selectFrom('fidelidad_movimientos').selectAll().where('tarjeta_id', '=', ana.id).orderBy('orden').execute();
const canjeaElPrimero = async () => {
  const premio = (await avance()).ganados[0]?.id ?? '';
  return s.como('Gerente').hace(canjear, { tarjeta: ana.id, premio, vio: { saldo: 0, en: 0 } });
};

describe('deshacer', () => {
  it('lo de una misma hace un momento, sola; lo de otra persona o ya tarde, con el PIN', async () => {
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    const { movimiento } = await suma(cuentaId);
    expect(await deshace(movimiento, 'Otro mesero')).toMatchObject(PIN);
    expect(await deshace(movimiento, 'Mesera', { ahora: new Date(Date.now() + 5 * 60_000) })).toMatchObject(PIN);
    expect(await deshace(movimiento)).toMatchObject({ datos: { cuanto: -1, saldo: 0 } });
    expect(await deshace(movimiento)).toMatchObject(noPorque('ya-deshecho'));
    // La cuenta se puede volver a sumar.
    expect(await suma(cuentaId, 'Otro mesero')).toMatchObject({ saldo: 1 });
    expect((await todos()).map(({ que, cuanto }) => [que, cuanto])).toEqual([['visita', 1], ['deshace', -1], ['visita', 1]]);
  });

  it('se lleva el premio y la tarjeta llena que salieron de ahí', async () => {
    await mano(3);
    await mano(3);
    await mano(1);
    const { movimiento, saldo, gano } = await mano(1);
    expect([saldo, gano.length]).toEqual([0, 1]);
    expect(await deshace(movimiento, 'Gerente')).toMatchObject({ datos: { cuanto: 7, saldo: 7 } });
    expect((await avance()).ganados.map(({ premio }) => premio.id)).toEqual(['cafe']);
  });

  it('si el premio ya se canjeó, no; deshaciendo antes el canje, sí', async () => {
    await mano(3);
    const { movimiento } = await mano(1);
    const canje = await canjeaElPrimero();
    expect(await deshace(movimiento, 'Dueña')).toMatchObject(noPorque('premio-usado'));
    expect(await deshace(canje.movimiento, 'Mesera')).toMatchObject(PIN);
    expect(await deshace(canje.movimiento, 'Mesera', { autoriza: 'Gerente' })).toMatchObject({ datos: { cuanto: 0, saldo: 4 } });
    expect((await avance()).ganados).toHaveLength(1);
    // Se puede volver a canjear, y volver a deshacer.
    const otra = await canjeaElPrimero();
    expect(await deshace(otra.movimiento, 'Gerente')).toMatchObject({ ok: true });
    expect(await deshace(movimiento, 'Dueña')).toMatchObject({ datos: { cuanto: -1, saldo: 3 } });
  });

  it('el canje de una tarjeta del equipo no lo deshace su dueño; la dueña, si es la única, con su PIN', async () => {
    const es = (quien: Quien) => s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId: s.empleo(quien) });
    await mano(3);
    await mano(1);
    const canje = await canjeaElPrimero();
    await es('Gerente');
    expect(await deshace(canje.movimiento, 'Gerente')).toMatchObject(noPorque('es-tuya'));
    expect(await deshace(canje.movimiento, 'Mesera', { autoriza: 'Gerente' })).toMatchObject(noPorque('es-tuya'));
    expect(await deshace(canje.movimiento, 'Dueña')).toMatchObject({ ok: true });

    await es('Dueña');
    const otro = await canjeaElPrimero();
    expect(await deshace(otro.movimiento, 'Dueña', { autoriza: 'Dueña' })).toMatchObject(noPorque('es-tuya'));
    await obtenerDb().updateTable('empleos').set({ activo: false }).where('id', '=', s.empleo('Gerente')).execute();
    expect(await deshace(otro.movimiento, 'Dueña')).toMatchObject(PIN);
    expect(await deshace(otro.movimiento, 'Dueña', { autoriza: 'Dueña' })).toMatchObject({ ok: true });
    const { payload } = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'fidelidad.deshacer')
      .where('entidad_id', '=', ana.id)
      .orderBy('created_at', 'desc')
      .limit(1)
      .executeTakeFirstOrThrow();
    expect(payload).toMatchObject({ enLaSuya: true });
  });

  it('dos a la vez lo deshacen una vez', async () => {
    const { movimiento } = await mano(2);
    const juntos = await Promise.all([deshace(movimiento, 'Gerente'), deshace(movimiento, 'Dueña')]);
    expect(juntos.map((uno) => uno.ok).toSorted()).toEqual([false, true]);
    expect((await avance()).saldo).toBe(0);
  });

  it('un premio ganado no se deshace solo, ni lo de otra sucursal o lo que no está', async () => {
    await mano(3);
    const { movimiento } = await mano(1);
    const gana = (await todos()).find(({ que }) => que === 'gana')?.id ?? '';
    expect(await deshace(gana, 'Dueña')).toMatchObject(NO_ESTA);
    expect(await deshace(crypto.randomUUID(), 'Dueña')).toMatchObject(NO_ESTA);
    expect(await deshace(movimiento, 'Gerente', { aparato: 'alla' })).toMatchObject(NO_ESTA);
  });
});

describe('cancelar el cobro de una cuenta que sumó', () => {
  it('regresa lo que sumó, en la misma operación', async () => {
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    await mano(3);
    expect(await suma(cuentaId)).toMatchObject({ saldo: 4 });
    expect(await cancela(cuentaId)).toMatchObject({ datos: { cuenta: { estado: 'reembolsada' } } });
    expect(await avance()).toMatchObject({ saldo: 3, ganados: [] });
    expect((await todos()).slice(-2)).toMatchObject([
      { que: 'regresa', cuanto: -1, cuenta_id: cuentaId, empleado_id: s.empleo('Gerente') }, { que: 'regresa', cuanto: 0 },
    ]);
    // Repetirlo no regresa otra vez, y ya cancelada no se vuelve a sumar.
    expect(await cancela(cuentaId)).toMatchObject({ ok: true });
    expect(await avance()).toMatchObject({ saldo: 3 });
    expect(await s.como('Mesera').intenta(sumar, { tarjeta: ana.id, cuentaId })).toMatchObject(noPorque('sin-cuenta'));
  });

  it('con el premio ya canjeado se cancela igual, y la visita se queda debiendo', async () => {
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    await mano(3);
    await suma(cuentaId);
    await canjeaElPrimero();
    expect(await cancela(cuentaId)).toMatchObject({ ok: true });
    expect(await avance()).toMatchObject({ saldo: 3, ganados: [] });
    // El mismo premio no se gana otra vez en esta vuelta.
    expect(await mano(1)).toMatchObject({ saldo: 4, gano: [] });
  });

  it('apagada o borrada la tarjeta, también regresa; y una que no sumó no toca nada', async () => {
    const [una, otra, ninguna] = [
      await cobrada(s, 1, [['Sopa']]), await cobrada(s, 2, [['Sopa']]), await cobrada(s, 3, [['Sopa']]),
    ];
    await suma(una);
    await suma(otra);
    expect(await cancela(ninguna)).toMatchObject({ ok: true });
    await encender(s, { encendido: false });
    expect(await cancela(una)).toMatchObject({ ok: true });
    await s.como('Dueña').hace(borrarTarjeta, { tarjeta: ana.id });
    expect(await cancela(otra)).toMatchObject({ ok: true });
    expect((await todos()).map(({ que }) => que)).toEqual(['visita', 'visita', 'regresa', 'regresa']);
  });

  it('la dueña, desde un aparato sin sucursal, cancela y deshace igual', async () => {
    const { cajaId } = await s.como('Cajero', { aparato: 'caja' }).hace(verCaja, {}).then(({ caja }) => ({ cajaId: caja?.id }));
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    await suma(cuentaId);
    const { movimiento } = await mano(1);
    const dueña = s.como('Dueña', { aparato: null });
    expect(await dueña.intenta(cancelarCobro, { cuentaId, cajaId, motivo: 'Se cobró mal' })).toMatchObject({ ok: true });
    expect(await dueña.intenta(deshacerDeTarjeta, { movimiento })).toMatchObject({ datos: { saldo: 0 } });
    expect((await todos()).map((uno) => uno.sucursal_id)).toEqual(Array(4).fill(s.negocio.sucursalId));
  });

  it('si la cancelación no se guarda, la tarjeta tampoco cambia', async () => {
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    await suma(cuentaId);
    const truena = s.como('Gerente', {
      aparato: 'caja',
      antesDeGuardar: () => Promise.reject(new Error('se cayó')),
    });
    expect(await truena.intenta(cancelarCobro, { cuentaId, motivo: 'Se cobró mal' }).catch(() => ({ ok: false })))
      .toMatchObject({ ok: false });
    expect(await avance()).toMatchObject({ saldo: 1 });
  });

  it('cancelar y sumar a la vez no deja sumada una cuenta cancelada', async () => {
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    await Promise.all([cancela(cuentaId), s.como('Mesera').intenta(sumar, { tarjeta: ana.id, cuentaId })]);
    expect(await avance()).toMatchObject({ saldo: 0 });
  });
});
