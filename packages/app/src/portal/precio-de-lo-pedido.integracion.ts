import { cerrarDb, conTransaccion, repoRenglones } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { guardarPlatillo } from '../carta/platillos.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { portalDePrueba, type PortalDePrueba } from '../pruebas/comensal.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { mandarLoQuePidieron } from './mandar.ts';

/** Lo que se pide desde un teléfono, cuando la carta cambia de precio. */

const SOPA = 9_633;

let s: PortalDePrueba;
beforeEach(async () => {
  s = await portalDePrueba();
});
afterAll(cerrarDb);

describe('el precio', () => {
  const cuesta = async (nombre: string, precioCentavos: number) => {
    const gerente = s.como('Gerente');
    const { version } = await gerente.hace(verFichaDePlatillo, { id: s.platillo(nombre) });
    await gerente.hace(guardarPlatillo, { id: s.platillo(nombre), version, cambio: { precioCentavos } });
  };

  it('lo que pidió la mesa vale lo que vio al pedirlo; lo que tomó el mesero sigue a la carta hasta mandarse', async () => {
    const mesera = s.como('Mesera');
    const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const uno = await s.sentado(1);
    await uno.hace({ que: 'sumar', platillo: s.platillo('Sopa'), cantidad: 1 });
    await uno.hace({ que: 'pedir' });
    await mesera.hace(guardarRenglones, { cuentaId, agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }] });
    await cuesta('Sopa', 12_000);
    await cuesta('Agua', 7_000);

    const { piezas, cuenta } = await mesera.hace(enviarACocina, { cuentaId });
    expect(piezas).toBe(1);
    expect(cuenta.totalCentavos).toBe(SOPA + 7_000);

    const vistos = (await conTransaccion((tx) => repoRenglones.leerRenglones(tx, s.negocio.organizacionId, cuentaId))).flatMap(
      ({ portalId, cantidad }) => (portalId === null ? [] : [{ renglonId: portalId, cantidad: Number(cantidad) }]),
    );
    await mesera.hace(mandarLoQuePidieron, { mesaId: s.mesa(1), renglones: vistos });
    expect((await uno.mira()).lineas).toMatchObject([{ nombre: 'Sopa', precio: SOPA }]);
    expect(await mesera.hace(verCuenta, { cuentaId })).toMatchObject({ totalCentavos: SOPA + 7_000 });
  });
});
