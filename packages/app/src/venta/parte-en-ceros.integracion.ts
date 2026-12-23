import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { verCaja } from '../caja/ver.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from './cancelar-cobro.ts';
import { cobrar } from './cobrar.ts';
import { ponerCortesia } from './cortesia.ts';
import { dividirCuenta } from './dividir.ts';
import { verCuenta } from './ver-cuenta.ts';

/** Una parte de $0 (todo lo suyo fue cortesía) no es un pago: no deja la cuenta atorada. */

let s: Servicio;
let cuentaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: 100_000 });
  const { id, renglones } = await atender(s, 1, [['Sopa'], ['Agua']]);
  cuentaId = id;
  const deQuien = (nombre: string) => renglones.find((uno) => uno.nombre === nombre)?.id ?? '';
  await s.como('Gerente').hace(ponerCortesia, {
    cuentaId,
    lineaId: deQuien('Agua'),
    cortesia: { motivo: 'Tardó mucho' },
  });
  const { partes } = await s.como('Mesera').hace(dividirCuenta, {
    cuentaId,
    personas: 2,
    reparto: [
      { lineaId: deQuien('Agua'), persona: 1, piezas: 1 },
      { lineaId: deQuien('Sopa'), persona: 2, piezas: 1 },
    ],
  });
  expect(partes.map((parte) => parte.totalCentavos)).toEqual([0, SOPA]);
});
afterAll(cerrarDb);

const SOPA = 9_633;
const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const pagarEnCeros = () => cajero().hace(cobrar, { cuentaId, parte: 1, totalCentavos: 0, pagos: [] });
const pagarLaOtra = () =>
  cajero().hace(cobrar, {
    cuentaId,
    parte: 2,
    totalCentavos: SOPA,
    pagos: [{ metodo: 'efectivo', montoCentavos: SOPA }],
  });

it('cobrada primero, la cuenta sigue abierta y sin folio: se puede dividir de otra forma o cambiar', async () => {
  const antes = await cajero().hace(verCuenta, { cuentaId });
  expect(await pagarEnCeros()).toMatchObject({
    terminada: false,
    cuenta: { estado: antes.estado, folio: '', partes: [{ pagada: true }, { pagada: false }] },
  });
  expect(await s.como('Mesera').hace(dividirCuenta, { cuentaId, personas: 1 })).toMatchObject({
    partes: [],
  });
  await s.como('Mesera').hace(dividirCuenta, { cuentaId, personas: 3 });
  const agregar = [{ productoId: s.platillo('Agua'), cantidad: 1 }];
  expect(await s.como('Mesera').hace(guardarRenglones, { cuentaId, agregar })).toMatchObject({
    cuenta: { partes: [], totalCentavos: SOPA + 5_899 },
  });
});

it('en cualquier orden, con la última se cierra con un solo folio', async () => {
  await pagarEnCeros();
  const { cuenta, terminada } = await pagarLaOtra();
  expect(terminada).toBe(true);
  expect(cuenta).toMatchObject({ estado: 'pagada', totalCentavos: SOPA });
  expect(cuenta.folio).not.toBe('');
});

it('si ya pagó alguien, la de $0 no la regresa: lo pagado se cancela con su comando', async () => {
  const { cuenta } = await pagarLaOtra();
  expect(cuenta.estado).toBe('parcialmente_pagada');
  expect(await pagarEnCeros()).toMatchObject({
    terminada: true,
    cuenta: { estado: 'pagada', folio: cuenta.folio },
  });
});

it('una cobrada toda en ceros también se cancela, sin sacar nada del cajón', async () => {
  const { renglones } = await cajero().hace(verCuenta, { cuentaId });
  await s.como('Gerente').hace(ponerCortesia, {
    cuentaId,
    lineaId: renglones.find((uno) => uno.nombre === 'Sopa')?.id ?? '',
    cortesia: { motivo: 'Tardó mucho' },
  });
  await cajero().hace(cobrar, { cuentaId, totalCentavos: 0, pagos: [] });
  expect(
    await cajero({ autoriza: 'Gerente' }).hace(cancelarCobro, { cuentaId, motivo: 'Era otra mesa' }),
  ).toMatchObject({
    cuenta: { estado: 'reembolsada' },
    devuelto: [],
    propinaYaEntregadaCentavos: 0,
  });
  expect((await cajero().hace(verCaja, {})).caja?.corte.esperadoCentavos).toBe(100_000);
});
