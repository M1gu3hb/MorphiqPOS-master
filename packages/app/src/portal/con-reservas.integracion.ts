import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { cobradorDePrueba } from '../pruebas/cobrador.ts';
import { portalDePrueba, type Comensal, type PortalDePrueba } from '../pruebas/comensal.ts';
import { alas, conReservas } from '../pruebas/reservas.ts';
import { sentar } from '../reservas/atender.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { pedirCuenta } from '../venta/pedir-cuenta.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { mandarLoQuePidieron } from './mandar.ts';

/** El portal y las reservas en línea, en la misma mesa. */

const ANA = '5541234567';
const SOPA = 9_633;

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

const pide = async (uno: Comensal, platillo: string) => {
  await uno.hace({ que: 'sumar', platillo: s.platillo(platillo), cantidad: 1 });
  await uno.hace({ que: 'pedir' });
};

describe('una mesa reservada en línea', () => {
  const ANTICIPO = 5_000;
  const conAna = async () => {
    const p = cobradorDePrueba();
    const siempre = { revisa: false, cobro: 'anticipo', monto: { por: 'reserva', centavos: ANTICIPO } } as const;
    const r = await conReservas(s, { siempre, elige: 'mapa' }, p.cobrador);
    const { celular, mia } = await r.apartada(ANA, { lugar: { mesa: s.mesa(1) }, min: alas(20) });
    await celular.pedir('rl-pagar', { llave: mia.llave, con: 'tarjeta' });
    const cobro = p.abiertos.at(-1);
    if (cobro === undefined) throw new Error('No se abrió el cobro.');
    expect(await p.avisosDe(s, r.enlace, r.ahora)(p.pagado(cobro))).toBe(200);
    r.pasan(7.5 * 60);
    return { r, reservaId: (await r.guardada(mia.folio)).id };
  };
  /** Los teléfonos van con la hora de verdad; el restaurante de prueba, con la suya. */
  const alCorriente = async (ahora: Date) => s.pasan(-Math.round((ahora.getTime() - Date.now()) / 60_000));

  it('si quien pidió desde ahí no es quien reservó, se avisa antes de abrirla; decidido, se abre y se manda', async () => {
    const { r } = await conAna();
    await pide(await s.sentado(1), 'Sopa');
    await alCorriente(r.ahora());
    const mesera = r.como('Mesera');
    const mesa = (await mesera.hace(verSalon, {})).mesas.find(({ numero }) => numero === 1);
    const renglones = (mesa?.llamada?.renglones ?? []).map(({ renglonId, cantidad }) => ({ renglonId, cantidad }));
    const mandar = { mesaId: s.mesa(1), renglones, abrirPara: 2 };
    expect(await mesera.intenta(mandarLoQuePidieron, mandar)).toMatchObject({
      ok: false,
      error: { datos: { regla: 'MESA_NO_DISPONIBLE', estado: 'reservada' } },
    });
    expect(await mesera.hace(mandarLoQuePidieron, { ...mandar, aunqueReservada: true })).toMatchObject({ piezas: 1 });
  });

  it('al sentar a quien reservó, lo que ya pidió entra a su cuenta, y su teléfono cuenta el anticipo como pagado', async () => {
    const { r, reservaId } = await conAna();
    const uno = await s.sentado(1);
    await pide(uno, 'Sopa');
    await alCorriente(r.ahora());
    const { cuentaId } = await r.como('Mesera').hace(sentar, { id: reservaId });
    expect(await r.como('Mesera').hace(verCuenta, { cuentaId })).toMatchObject({
      totalCentavos: SOPA,
      faltaCentavos: SOPA - ANTICIPO,
    });
    expect(await uno.mira()).toMatchObject({ pagado: ANTICIPO, dejan: null });
  });

  it('ya pedida la cuenta, lo que pide un teléfono espera aparte: no toca el anticipo ni lo que falta hasta que se acepta', async () => {
    const { r, reservaId } = await conAna();
    const mesera = r.como('Mesera');
    const { cuentaId } = await mesera.hace(sentar, { id: reservaId });
    await mesera.hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }] });
    await mesera.hace(enviarACocina, { cuentaId });
    await mesera.hace(pedirCuenta, { cuentaId });
    const uno = await s.sentado(1);
    await pide(uno, 'Sopa');
    expect(await mesera.hace(verCuenta, { cuentaId })).toMatchObject({ totalCentavos: SOPA, faltaCentavos: SOPA - ANTICIPO });
    expect(await uno.mira()).toMatchObject({ pagado: ANTICIPO });
    const mesa = (await mesera.hace(verSalon, {})).mesas.find(({ numero }) => numero === 1);
    const renglones = (mesa?.llamada?.renglones ?? []).map(({ renglonId, cantidad }) => ({ renglonId, cantidad }));
    await mesera.hace(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones });
    expect(await mesera.hace(verCuenta, { cuentaId })).toMatchObject({ totalCentavos: 2 * SOPA, faltaCentavos: 2 * SOPA - ANTICIPO });
  });

  it('su teléfono nunca cuenta más anticipo que lo que va de la cuenta', async () => {
    const { r, reservaId } = await conAna();
    const { cuentaId } = await r.como('Mesera').hace(sentar, { id: reservaId });
    const uno = await s.sentado(1);
    await r.como('Mesera').hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Dulces'), cantidad: 1 }] });
    expect(await uno.mira()).toMatchObject({ pagado: 1_500 });
  });
});
