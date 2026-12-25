import { cerrarDb, conTransaccion, obtenerDb, repoRenglones } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cambiarDeMesa } from '../mesas/mover.ts';
import { unirMesas } from '../mesas/unir.ts';
import { atender } from '../pruebas/atender.ts';
import { portalDePrueba, type Comensal, type PortalDePrueba } from '../pruebas/comensal.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cobrar } from '../venta/cobrar.ts';
import { dividirCuenta } from '../venta/dividir.ts';
import { pedirCuenta } from '../venta/pedir-cuenta.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { atenderMesa } from './atender.ts';
import { mandarLoQuePidieron } from './mandar.ts';

/** Pedida la cuenta, lo que mande un teléfono espera aparte hasta que el mesero lo acepte. */

let s: PortalDePrueba;
let cajaId: string;
beforeEach(async () => {
  s = await portalDePrueba();
  ({ cajaId } = await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 }));
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const cuenta = (cuentaId: string) => mesera().hace(verCuenta, { cuentaId });
const suma = (platillo: string, mas = {}) => ({
  que: 'sumar',
  platillo: s.platillo(platillo),
  cantidad: 1,
  ...mas,
});
const llamada = async (numero: number) =>
  (await mesera().hace(verSalon, {})).mesas.find((mesa) => mesa.numero === numero)?.llamada ?? null;
const enLaComanda = async (cuentaId: string) =>
  (
    await conTransaccion((tx) => repoRenglones.leerRenglones(tx, s.negocio.organizacionId, cuentaId))
  ).map(({ nombre, enviado }) => [nombre, enviado]);
const pagar = (cuentaId: string, totalCentavos: number) =>
  s.como('Cajero', { aparato: 'caja' }).hace(cobrar, {
    cuentaId,
    totalCentavos,
    pagos: [{ metodo: 'tarjeta', montoCentavos: totalCentavos }],
  });

/** Una mesa con sopa que ya pidió la cuenta desde el teléfono. */
async function conLaCuentaPedida(mesa = 1): Promise<{ readonly uno: Comensal; readonly cuentaId: string }> {
  const { id: cuentaId } = await atender(s, mesa, [['Sopa']]);
  const uno = await s.sentado(mesa);
  await uno.hace({ que: 'cuenta', propina: { modo: 'pct', valor: 10 } });
  return { uno, cuentaId };
}

async function pide(uno: Comensal, ...platillos: string[]) {
  for (const platillo of platillos) await uno.hace(suma(platillo));
  return uno.hace({ que: 'pedir' });
}

describe('con la cuenta pedida', () => {
  it.each(['mesero', 'mesa'])('no cambia el total ni estorba al cobrar, confirme quien confirme: %s', async (confirma) => {
    await s.ajustar({ confirma });
    const { uno, cuentaId } = await conLaCuentaPedida();
    const antes = await cuenta(cuentaId);
    const mesa = await pide(uno, 'Agua');
    expect(mesa).toMatchObject({
      cuenta: { propina: { modo: 'pct', valor: 10 } },
      lineas: [{ nombre: 'Agua', aparte: true, ronda: mesa.rondas[0]?.id }],
      rondas: [{ fase: 'enviando' }],
    });
    expect(await cuenta(cuentaId)).toMatchObject({
      estado: 'cuenta_solicitada',
      totalCentavos: antes.totalCentavos,
      propinaElegida: { modo: 'pct', valor: 10 },
    });

    expect(await pagar(cuentaId, antes.totalCentavos)).toMatchObject({ terminada: true });
    expect(await enLaComanda(cuentaId)).toEqual([['Sopa', true]]);
    expect(await uno.mira()).toMatchObject({ parada: 'pagada', lineas: [], rondas: [] });
    expect(await llamada(1)).toBeNull();
  });

  it('no deshace la división', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa'], ['Tacos']]);
    const uno = await s.sentado(1);
    const { partes } = await mesera().hace(dividirCuenta, { cuentaId, personas: 2 });
    expect(partes).toHaveLength(2);
    expect((await pide(uno, 'Agua')).lineas).toMatchObject([{ aparte: true }]);
    expect((await cuenta(cuentaId)).partes).toEqual(partes);
  });

  it('a medio pagar tampoco sube lo que falta', async () => {
    const { uno, cuentaId } = await conLaCuentaPedida();
    const { totalCentavos } = await cuenta(cuentaId);
    await s.como('Cajero', { aparato: 'caja' }).hace(cobrar, {
      cuentaId,
      totalCentavos,
      pagos: [{ metodo: 'tarjeta', montoCentavos: 1000 }],
      abono: true,
    });
    await pide(uno, 'Agua');
    expect(await pagar(cuentaId, totalCentavos - 1000)).toMatchObject({ terminada: true });
  });

  it('el mesero se entera, y sigue llamando aunque diga que ya fue', async () => {
    const { uno, cuentaId } = await conLaCuentaPedida();
    const { yo } = await pide(uno, 'Agua');
    const vista = await llamada(1);
    expect(vista).toMatchObject({
      motivo: 'pedido',
      sinAbrir: false,
      comensales: [{ id: yo }],
      renglones: [{ nombre: 'Agua', cantidad: 1, de: yo, aparte: true }],
    });
    await mesera().hace(atenderMesa, { mesaId: s.mesa(1), hasta: vista?.hasta ?? '' });
    expect(await llamada(1)).toMatchObject({ renglones: [{ nombre: 'Agua', aparte: true }] });
    expect(await enLaComanda(cuentaId)).toEqual([['Sopa', true]]);
  });

  it('lo que acepta entra y se manda; lo demás sigue aparte', async () => {
    const { uno, cuentaId } = await conLaCuentaPedida();
    const { totalCentavos } = await cuenta(cuentaId);
    await uno.hace({ que: 'alergia', texto: 'nuez' });
    await pide(uno, 'Agua', 'Tacos');
    const renglones = (await llamada(1))?.renglones ?? [];
    const agua = renglones.filter(({ nombre }) => nombre === 'Agua');
    const mandar = (cantidad: number) => ({
      mesaId: s.mesa(1),
      renglones: agua.map(({ renglonId }) => ({ renglonId, cantidad })),
    });
    // Con otra cantidad no es lo que se vio: no entra nada.
    expect(await mesera().intenta(mandarLoQuePidieron, mandar(2))).toMatchObject({
      ok: false,
      error: { codigo: 'CONFLICTO_ESTADO' },
    });
    expect(await enLaComanda(cuentaId)).toEqual([['Sopa', true]]);

    const { piezas, cuenta: quedo } = await mesera().hace(mandarLoQuePidieron, mandar(1));
    expect(piezas).toBe(1);
    expect(quedo.totalCentavos).toBe(totalCentavos + 5899);
    expect(quedo.renglones.map(({ nombre, nota }) => [nombre, nota])).toEqual([
      ['Sopa', null],
      ['Agua', 'Alergia: nuez.'],
    ]);
    const mesa = await uno.mira();
    expect(mesa.lineas.map(({ nombre, aparte }) => [nombre, aparte])).toEqual([
      ['Agua', false],
      ['Tacos', true],
    ]);
    expect(mesa.rondas.map(({ fase }) => fase).sort()).toEqual(['enviando', 'recibido']);
    expect(await llamada(1)).toMatchObject({ renglones: [{ nombre: 'Tacos', aparte: true }] });
    // Mandarlo otra vez no lo pone dos veces.
    expect(await mesera().intenta(mandarLoQuePidieron, mandar(1))).toMatchObject({ ok: false });
    expect(await enLaComanda(cuentaId)).toEqual([
      ['Sopa', true],
      ['Agua', true],
    ]);
  });

  it('con la caja del día ya cerrada no entra nada más: es agregar a la cuenta', async () => {
    const { uno, cuentaId } = await conLaCuentaPedida();
    await pide(uno, 'Agua');
    await obtenerDb()
      .updateTable('sesiones_caja')
      .set({ estado: 'cerrada', cerrada_en: new Date(), efectivo_contado_centavos: 0n, folio: 1n })
      .where('id', '=', cajaId)
      .execute();
    const renglones = ((await llamada(1))?.renglones ?? []).map(({ renglonId, cantidad }) => ({ renglonId, cantidad }));
    expect(await mesera().intenta(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones })).toMatchObject({
      error: { datos: { regla: 'CAJA_CERRADA' } },
    });
    expect(await enLaComanda(cuentaId)).toEqual([['Sopa', true]]);
  });

  it('dos meseros aceptan lo mismo a la vez: entra una', async () => {
    const { uno, cuentaId } = await conLaCuentaPedida();
    await pide(uno, 'Agua');
    const renglones = ((await llamada(1))?.renglones ?? []).map(({ renglonId, cantidad }) => ({ renglonId, cantidad }));
    const respuestas = await Promise.all(
      (['Mesera', 'Gerente'] as const).map((quien) =>
        s.como(quien).intenta(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones }),
      ),
    );
    expect(respuestas.filter(({ ok }) => ok)).toHaveLength(1);
    expect(await enLaComanda(cuentaId)).toEqual([
      ['Sopa', true],
      ['Agua', true],
    ]);
  });

  it('si el mesero dice que siguen, lo nuevo entra como siempre y lo de aparte lo espera a él', async () => {
    const { uno, cuentaId } = await conLaCuentaPedida();
    await pide(uno, 'Agua');
    await mesera().hace(pedirCuenta, { cuentaId, pedida: false });
    const mesa = await pide(uno, 'Tacos');
    expect(mesa.lineas.map(({ nombre, aparte }) => [nombre, aparte])).toEqual([
      ['Tacos', false],
      ['Agua', true],
    ]);
    await s.mandar(1);
    expect((await enLaComanda(cuentaId)).map(([nombre]) => nombre).sort()).toEqual(['Agua', 'Sopa', 'Tacos']);
    expect(await llamada(1)).toBeNull();
  });

  it('cambiar o unir la mesa no lo mete a la cuenta', async () => {
    const { uno, cuentaId } = await conLaCuentaPedida();
    await pide(uno, 'Agua');
    await mesera().hace(cambiarDeMesa, { cuentaId, mesaId: s.mesa(3) });
    expect(await enLaComanda(cuentaId)).toEqual([['Sopa', true]]);
    expect(await llamada(3)).toMatchObject({ renglones: [{ nombre: 'Agua', aparte: true }] });
    // Lo de la mesa de junto, que esperaba a que le abrieran, tampoco: la cuenta a la que llega ya se pidió.
    const vecino = await s.sentado(2);
    await pide(vecino, 'Tacos');
    await mesera().hace(unirMesas, { mesas: [s.mesa(3), s.mesa(2)] });
    expect(await enLaComanda(cuentaId)).toEqual([['Sopa', true]]);
    expect((await uno.mira()).lineas.map(({ nombre, aparte }) => [nombre, aparte])).toEqual([
      ['Agua', true],
      ['Tacos', true],
    ]);
    expect(await pagar(cuentaId, 9633)).toMatchObject({ terminada: true });
  });
});
