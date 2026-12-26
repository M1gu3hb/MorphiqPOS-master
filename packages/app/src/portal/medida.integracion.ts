import { randomUUID } from 'node:crypto';

import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { guardarPlatillo } from '../carta/platillos.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';

/** La medida que se elige desde el teléfono, y lo que Orden manda de lo que pidió la mesa. */

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

describe('la medida desde el teléfono', () => {
  it('se cobra la que se eligió, y en la cuenta es la medida del renglón', async () => {
    const gerente = s.como('Gerente');
    const [vaso, jarra] = [randomUUID(), randomUUID()];
    const { version } = await gerente.hace(verFichaDePlatillo, { id: s.platillo('Agua') });
    const medidas = [
      { id: vaso, nombre: 'Vaso', precioCentavos: 5_000, recetaPb: 10_000 },
      { id: jarra, nombre: 'Jarra', precioCentavos: 12_000, recetaPb: 25_000 },
    ];
    await gerente.hace(guardarPlatillo, { id: s.platillo('Agua'), version, cambio: { medidas } });
    const mesera = s.como('Mesera');
    const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const uno = await s.sentado(1);

    await uno.hace({ que: 'sumar', platillo: s.platillo('Agua'), cantidad: 2, opciones: { medida: [jarra] } });
    await uno.hace({ que: 'pedir' });

    expect((await uno.mira()).lineas).toMatchObject([{ precio: 12_000, opciones: { medida: [jarra] } }]);
    const cuenta = await mesera.hace(verCuenta, { cuentaId });
    expect(cuenta.totalCentavos).toBe(24_000);
    expect(cuenta.renglones).toMatchObject([{ medida: { id: jarra, nombre: 'Jarra' }, opciones: [] }]);
  });
});

describe('mandar desde Orden', () => {
  it('sale lo de los teléfonos que se tenía a la vista; lo que llegó después se queda', async () => {
    const mesera = s.como('Mesera');
    const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const uno = await s.sentado(1);
    await uno.hace({ que: 'sumar', platillo: s.platillo('Sopa'), cantidad: 1 });
    await uno.hace({ que: 'pedir' });
    const { mesas } = await mesera.hace(verSalon, {});
    const visto = mesas.find(({ numero }) => numero === 1)?.llamada?.renglones[0]?.renglonId ?? '';
    await uno.hace({ que: 'sumar', platillo: s.platillo('Agua'), cantidad: 1 });
    await uno.hace({ que: 'pedir' });

    expect(await mesera.hace(enviarACocina, { cuentaId, vistos: [visto] })).toMatchObject({ piezas: 1 });
    const { renglones } = await mesera.hace(verCuenta, { cuentaId });
    expect(renglones.map(({ nombre, enviado }) => [nombre, enviado])).toEqual([['Sopa', true], ['Agua', false]]);
  });
});
