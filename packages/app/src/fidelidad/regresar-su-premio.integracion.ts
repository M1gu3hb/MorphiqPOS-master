import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { unirMesas } from '../mesas/unir.ts';
import { atender } from '../pruebas/atender.ts';
import { encender, noPorque, ponerTarjeta, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { ponerDelEquipo } from './de-quien-es.ts';
import { deshacerDeTarjeta } from './deshacer.ts';
import { usarPremioEnCuenta } from './premio-en-cuenta.ts';
import { DE_FABRICA } from './programa.ts';
import { sumarAMano } from './sumar.ts';
import { verTarjeta } from './ver.ts';

/** Un premio usado en una cuenta que después se devolvió completa: gerencia decide si vuelve a la tarjeta. */

afterAll(cerrarDb);

const [SOPA, AGUA] = [9_633, 5_899];
const DIA = 86_400_000;
const PIN = { ok: false, error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } } };
const PREMIOS = [{ id: 'agua', nombre: 'Agua', en: 60, costo: 0 }];

let s: Servicio;
let ana: TarjetaDePrueba;
beforeEach(async () => {
  s = await servicioDePrueba();
  await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
  ana = await ponerTarjeta(s);
  await enLaCaja().hace(abrirCaja, { fondoCentavos: 100_000 });
  await encender(s, { como: 'puntos', puntos: { ...DE_FABRICA.puntos, premios: PREMIOS } });
  await s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto: 100, motivo: 'De papel' });
});

const enLaCaja = (senas: OtrasSenas = {}) => s.como('Gerente', { aparato: 'caja', ...senas });
const enLaBarra = () => s.como('Gerente', { aparato: 'barra' });
const suTarjeta = (senas: OtrasSenas = {}) => s.como('Mesera', senas).hace(verTarjeta, { tarjeta: ana.id });
const saldo = async () => (await suTarjeta()).avance.saldo;
const efectivo = (montoCentavos: number) => (montoCentavos === 0 ? [] : [{ metodo: 'efectivo' as const, montoCentavos }]);
const paga = (cuentaId: string, totalCentavos: number) =>
  enLaCaja().hace(cobrar, { cuentaId, totalCentavos, pagos: efectivo(totalCentavos) });
const regresa = (movimiento: string, quien: Quien = 'Gerente', senas: OtrasSenas = {}) =>
  s.como(quien, senas).intenta(deshacerDeTarjeta, { movimiento });
async function usaSuPremio(cuentaId: string) {
  const { renglones } = await s.como('Mesera').hace(verCuenta, { cuentaId });
  const lineaId = renglones.find(({ nombre }) => nombre === 'Agua')?.id ?? '';
  const hecho = await s.como('Gerente').hace(usarPremioEnCuenta, {
    cuentaId, lineaId, tarjeta: ana.id, premio: 'agua', vio: { saldo: 100, en: 60 },
  });
  return { canje: hecho.tarjeta.movimiento, renglonId: hecho.renglonId };
}
async function conSuPremio(mesa = 1, pedido: Parameters<typeof atender>[2] = [['Sopa'], ['Agua']]) {
  const { id: cuentaId } = await atender(s, mesa, pedido);
  return { cuentaId, ...(await usaSuPremio(cuentaId)) };
}
async function devuelve(cuentaId: string, quien = enLaCaja()) {
  const venta = await s.como('Gerente').hace(verVenta, { cuentaId });
  return quien.hace(devolverVenta, {
    cuentaId, version: venta.version, todo: true, renglones: [], propinaCentavos: 0, cajaId: null, motivo: 'Salió mal',
    por: venta.regresaPor.map(({ pagoId, quedaCentavos }) => ({ pagoId, centavos: quedaCentavos })),
  });
}

describe('regresar el premio de una cuenta devuelta', () => {
  it('mientras está cobrada no; ya devuelta sí, y una sola vez', async () => {
    const { cuentaId, canje } = await conSuPremio();
    expect(await regresa(canje)).toMatchObject(noPorque('en-una-cuenta'));
    await paga(cuentaId, SOPA);
    expect(await regresa(canje)).toMatchObject(noPorque('en-una-cuenta'));
    expect(await suTarjeta()).not.toHaveProperty('porRegresar');

    await devuelve(cuentaId);
    expect(await saldo()).toBe(40);
    expect((await suTarjeta()).porRegresar).toEqual([{ movimiento: canje, nombre: 'Agua' }]);
    expect(await regresa(canje)).toMatchObject({ ok: true, datos: { cuanto: 60, saldo: 100 } });
    expect(await suTarjeta()).not.toHaveProperty('porRegresar');
    expect(await regresa(canje)).toMatchObject(noPorque('ya-deshecho'));
    expect(await saldo()).toBe(100);
  });

  it('dos a la vez: vuelve una', async () => {
    const { cuentaId, canje } = await conSuPremio();
    await paga(cuentaId, SOPA);
    await devuelve(cuentaId);
    const hechos = await Promise.all([regresa(canje), regresa(canje), regresa(canje, 'Dueña')]);
    expect(hechos.filter(({ ok }) => ok)).toHaveLength(1);
    expect(await saldo()).toBe(100);
  });

  it('lo autoriza gerencia, y nunca el dueño de la tarjeta', async () => {
    const { cuentaId, canje } = await conSuPremio();
    await paga(cuentaId, SOPA);
    await devuelve(cuentaId);
    for (const quien of ['Mesera', 'Cajero'] as const) expect(await regresa(canje, quien)).toMatchObject(PIN);
    await s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId: s.empleo('Gerente') });
    expect(await regresa(canje)).toMatchObject(noPorque('es-tuya'));
    expect(await regresa(canje, 'Mesera', { autoriza: 'Gerente' })).toMatchObject(noPorque('es-tuya'));
    expect(await regresa(canje, 'Mesera', { autoriza: 'Dueña' })).toMatchObject({ ok: true });
  });

  it('con una parte devuelta todavía no', async () => {
    const { cuentaId, canje } = await conSuPremio(1, [['Sopa', 2], ['Agua']]);
    await paga(cuentaId, 2 * SOPA);
    const venta = await s.como('Gerente').hace(verVenta, { cuentaId });
    const sopa = venta.cuenta.renglones.find(({ nombre }) => nombre === 'Sopa')?.id ?? '';
    await enLaCaja().hace(devolverVenta, {
      cuentaId, version: venta.version, todo: false, renglones: [{ renglonId: sopa, cantidad: 1, seGuarda: false }],
      propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal',
    });
    expect(await regresa(canje)).toMatchObject(noPorque('en-una-cuenta'));
    expect(await suTarjeta()).not.toHaveProperty('porRegresar');
  });

  it('también si se canceló en una caja y lo demás se devolvió', async () => {
    await enLaBarra().hace(abrirCaja, { fondoCentavos: 100_000 });
    const { cuentaId, canje } = await conSuPremio();
    await enLaBarra().hace(cobrar, { cuentaId, totalCentavos: SOPA, abono: true, pagos: efectivo(4_000) });
    await paga(cuentaId, SOPA - 4_000);
    expect((await enLaCaja().hace(cancelarCobro, { cuentaId, motivo: 'Se cobró mal' })).enOtrasCajas).toHaveLength(1);
    expect(await regresa(canje)).toMatchObject(noPorque('en-una-cuenta'));
    expect((await devuelve(cuentaId, enLaBarra())).venta.cuenta.estado).toBe('reembolsada');
    expect(await regresa(canje)).toMatchObject({ ok: true });
    expect(await saldo()).toBe(100);
  });

  it('de una mesa que se juntó con otra manda la cuenta donde quedó', async () => {
    const { canje } = await conSuPremio(2);
    const { id: otra } = await atender(s, 1, [['Sopa']]);
    const { cuentaId } = await s.como('Gerente').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)], juntarCuentas: true });
    expect(cuentaId).toBe(otra);
    await paga(cuentaId, 2 * SOPA);
    expect(await regresa(canje)).toMatchObject(noPorque('en-una-cuenta'));
    const { operacionId } = await devuelve(cuentaId);
    expect(await regresa(canje)).toMatchObject({ ok: true });
    expect(await enLaCaja().intenta(deshacerOperacion, { operacionId })).toMatchObject({ ok: false });
  });

  it('de los de hace más de un mes ya no se ofrece, pero gerencia puede', async () => {
    const { cuentaId, canje } = await conSuPremio();
    await paga(cuentaId, SOPA);
    await devuelve(cuentaId);
    const luego = { ahora: new Date(Date.now() + 31 * DIA) };
    expect(await suTarjeta(luego)).not.toHaveProperty('porRegresar');
    expect(await regresa(canje, 'Gerente', luego)).toMatchObject({ ok: true });
  });

  it('en Registros dice qué premio volvió y de qué cuenta', async () => {
    const { cuentaId, canje } = await conSuPremio();
    await paga(cuentaId, SOPA);
    await devuelve(cuentaId);
    await regresa(canje, 'Cajero', { autoriza: 'Gerente' });
    const vistos = await s.como('Dueña').hace(verRegistros, {});
    expect('hechos' in vistos && vistos.hechos.find(({ que }) => que === 'premio_regresado')).toMatchObject({
      dice: expect.stringMatching(/^regresó a la tarjeta el premio de/) as string, motivo: 'Premio: Agua',
    });
  });
});

describe('deshacer la devolución', () => {
  it('si su premio ya volvió, no: se quedaría cobrada con un platillo gratis que ya no se pagó con nada', async () => {
    const { cuentaId, canje } = await conSuPremio();
    await paga(cuentaId, SOPA);
    const { operacionId } = await devuelve(cuentaId);
    await regresa(canje);
    expect(await enLaCaja().intenta(deshacerOperacion, { operacionId })).toMatchObject({
      ok: false, error: { mensaje: 'Su premio ya volvió a la tarjeta. Cóbrala otra vez.' },
    });
    expect((await s.como('Gerente').hace(verVenta, { cuentaId })).cuenta.estado).toBe('reembolsada');
    expect(await saldo()).toBe(100);
  });

  it('si no volvió, sí; y entonces ya no se puede regresar', async () => {
    const { cuentaId, canje } = await conSuPremio();
    await paga(cuentaId, SOPA);
    const { operacionId } = await devuelve(cuentaId);
    await enLaCaja().hace(deshacerOperacion, { operacionId });
    expect(await regresa(canje)).toMatchObject(noPorque('en-una-cuenta'));
    expect(await saldo()).toBe(40);
  });

  it('que se le haya quitado la cortesía antes de cobrarla no estorba', async () => {
    const { cuentaId, renglonId } = await conSuPremio();
    await s.como('Mesera').hace(ponerCortesia, { cuentaId, lineaId: renglonId, cortesia: null });
    await paga(cuentaId, SOPA + AGUA);
    const { operacionId } = await devuelve(cuentaId);
    expect(await enLaCaja().intenta(deshacerOperacion, { operacionId })).toMatchObject({ ok: true });
  });
});

describe('una cuenta en $0 porque todo fue premio', () => {
  it('se cancela como cualquier otra: no hay dinero que devolver y el premio vuelve', async () => {
    const { cuentaId } = await conSuPremio(1, [['Agua']]);
    await paga(cuentaId, 0);
    expect(await saldo()).toBe(40);
    const hecha = await enLaCaja().hace(cancelarCobro, { cuentaId, motivo: 'Se cobró por error' });
    expect(hecha).toMatchObject({ cuenta: { estado: 'reembolsada' }, devuelto: [], enOtrasCajas: [] });
    expect(await saldo()).toBe(100);
    expect(await suTarjeta()).not.toHaveProperty('porRegresar');
    // Otro toque no hace nada más.
    await enLaCaja().hace(cancelarCobro, { cuentaId, motivo: 'Se cobró por error' });
    expect(await saldo()).toBe(100);
  });
});
