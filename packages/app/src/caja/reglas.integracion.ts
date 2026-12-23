import type { CajasDelNegocio } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { cancelarRenglon } from '../orden/cancelar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { abrirCaja } from './abrir.ts';
import { verCajasDelNegocio } from './cajas-del-negocio.ts';
import { moverCaja } from './mover.ts';
import { REGLAS_DE_FABRICA } from './reglas-guardadas.ts';
import { fijarReglas } from './reglas.ts';
import { verCaja } from './ver.ts';

/** Lo que se toca una vez en la vida: «Retiros y corte». */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const fijar = (
  reglas: Record<string, unknown>,
  quien: Quien = 'Dueña',
  senas: OtrasSenas = { autoriza: 'Dueña' },
) => s.como(quien, senas).intenta(fijarReglas, reglas);
const reglas = async (): Promise<CajasDelNegocio['reglas']> =>
  (await s.como('Dueña').hace(verCajasDelNegocio, {})).reglas;
const valores = async () =>
  (
    await obtenerDb()
      .selectFrom('configuracion')
      .select('valores')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .executeTakeFirst()
  )?.valores as Record<string, unknown>;
const sacar = (tipo: 'retiro' | 'gasto', montoCentavos: number) =>
  s.como('Cajero', { aparato: 'caja' }).intenta(moverCaja, { tipo, montoCentavos, motivo: 'Para el hielo' });

describe('guardar las reglas de Cajas', () => {
  it('una por una o varias; las demás y lo que guarda el viejo se quedan', async () => {
    await obtenerDb()
      .insertInto('configuracion')
      .values({
        organizacion_id: s.negocio.organizacionId,
        valores: JSON.stringify({ mensaje_ticket: 'Gracias', propinas_activas: true }),
      })
      .execute();
    expect(await reglas()).toEqual(REGLAS_DE_FABRICA);
    expect(await fijar({ cocina: 25 })).toMatchObject({ ok: true, datos: { cocina: 25, sale: 'ambos' } });
    expect(await fijar({ comision: 360, sale: 'pdf', costos: true })).toMatchObject({ ok: true });
    const quedan = { ...REGLAS_DE_FABRICA, cocina: 25, comision: 360, sale: 'pdf', costos: true };
    expect(await reglas()).toEqual(quedan);
    expect(await valores()).toMatchObject({ mensaje_ticket: 'Gracias', propinas_activas: true });
    // La caja las trae para su corte; quien sólo atiende mesas, no.
    expect((await s.como('Cajero', { aparato: 'caja' }).hace(verCaja, {})).reglas).toEqual(quedan);
    expect((await s.como('Mesera').hace(verCaja, {})).reglas).toBeNull();
    // Y se puede regresar a como estaba.
    expect(await fijar({ comision: null })).toMatchObject({ ok: true });
    expect((await reglas()).comision).toBeNull();
    expect(await valores()).not.toHaveProperty('comision_terminal_bp');
    // «Nunca» se escribe: sin nada escrito valdría lo de fábrica.
    expect(await fijar({ retiroCentavos: null })).toMatchObject({ ok: true, datos: { retiroCentavos: null } });
    expect((await reglas()).retiroCentavos).toBeNull();
    expect(await valores()).toMatchObject({ retiro_pin_arriba_de_centavos: null });
  });

  it('sólo la dueña y la administración, y queda quién cambió qué', async () => {
    for (const quien of ['Gerente', 'Cajero', 'Mesera', 'Cocinero'] as const) {
      expect(await fijar({ costos: true }, quien)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
    expect(await reglas()).toEqual(REGLAS_DE_FABRICA);
    await s.como('Dueña', { autoriza: 'Dueña' }).hace(fijarReglas, { pagan: 'caja', cocina: 30 });
    const { payload } = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'caja.fijar_reglas')
      .where('entidad_id', 'is not', null)
      .executeTakeFirstOrThrow();
    expect(payload).toMatchObject({
      antes: { pagan: 'ambos', cocina: 0 },
      despues: { pagan: 'caja', cocina: 30 },
      autorizaId: s.empleo('Dueña'),
    });
    expect(payload).not.toHaveProperty('antes.sale');
  });

  it('hasta cuánto saca la caja, quién paga y quién cancela piden el PIN de la dueña; lo demás no', async () => {
    const conPin = [{ retiroCentavos: 90_000 }, { retiroCentavos: null }, { pagan: 'caja' }, { cancela: 'gerencia' }];
    for (const cambio of conPin) {
      const como = JSON.stringify(cambio);
      expect(await fijar(cambio, 'Dueña', {}), como).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
      expect(await fijar({ ...cambio, cocina: 20 }, 'Dueña', {}), como).toMatchObject(
        regla('PIN_DE_GERENCIA_REQUERIDO'),
      );
      expect(await fijar(cambio, 'Dueña', { autoriza: 'Gerente' }), como).toMatchObject(
        regla('PIN_DE_GERENCIA_INVALIDO'),
      );
    }
    expect(await reglas()).toEqual(REGLAS_DE_FABRICA);
    for (const cambio of [...conPin.slice(1)]) expect(await fijar(cambio)).toMatchObject({ datos: cambio });
    const libres = { cocina: 20, comision: 350, sale: 'papel', costos: true, aCiegas: true };
    expect(await fijar(libres, 'Dueña', {})).toMatchObject({ datos: libres });
  });

  it('lo que no sirve no se guarda', async () => {
    for (const mal of [
      {},
      { retiroCentavos: -1 },
      { retiroCentavos: 1.5 },
      { retiroCentavos: 1_000_000_001 },
      { pagan: 'todos' },
      { cancela: null },
      { cocina: 51 },
      { cocina: 12.5 },
      { comision: 1_001 },
      { comision: '350' },
      { sale: 'correo' },
      { costos: 'sí' },
      { costos: true, propina: 10 },
    ]) {
      expect(await fijar(mal), JSON.stringify(mal)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
    }
    expect(await valores()).toBeUndefined();
  });
});

describe('las reglas mandan desde que se guardan', () => {
  it('el retiro y el pago a proveedor, aunque la caja ya estuviera abierta', async () => {
    await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 200_000 });
    const conPin = regla('PIN_DE_GERENCIA_REQUERIDO');
    expect(await sacar('retiro', 1)).toMatchObject({ ok: true });
    await fijar({ retiroCentavos: 0 });
    expect(await sacar('retiro', 1)).toMatchObject(conPin);
    await fijar({ retiroCentavos: 50_000 });
    expect(await sacar('retiro', 49_998)).toMatchObject({ ok: true });
    expect(await sacar('retiro', 1)).toMatchObject(conPin);
    await fijar({ retiroCentavos: 60_000 });
    for (const pagan of ['gerencia', 'almacen'] as const) {
      await fijar({ pagan });
      expect(await sacar('gasto', 100)).toMatchObject(conPin);
    }
    for (const pagan of ['caja', 'ambos'] as const) {
      await fijar({ pagan });
      expect(await sacar('gasto', 100)).toMatchObject({ ok: true });
    }
  });

  it('con «Sólo gerencia», lo enviado no se cancela ni con el PIN; lo que no se ha mandado, sí', async () => {
    const { id: cuentaId, renglones } = await atender(s, 1, [['Sopa', 2]]);
    const cancelar = (quien: Quien, senas = {}) =>
      s.como(quien, senas).intenta(cancelarRenglon, {
        cuentaId,
        lineaId: renglones[0]?.id ?? '',
        piezas: 1,
        motivo: 'Se equivocó',
      });
    await fijar({ cancela: 'gerencia' });
    for (const quien of ['Mesera', 'Cajero'] as const) {
      expect(await cancelar(quien, { autoriza: 'Gerente' })).toMatchObject({
        error: { codigo: 'SIN_PERMISO', mensaje: 'Lo que ya se mandó sólo lo cancela gerencia.' },
      });
    }
    expect(await cancelar('Gerente')).toMatchObject({ ok: true });
    await fijar({ cancela: 'pin' });
    expect(await cancelar('Mesera')).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await cancelar('Mesera', { autoriza: 'Gerente' })).toMatchObject({ ok: true });
  });
});
