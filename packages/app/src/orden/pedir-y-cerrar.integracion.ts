import { cerrarDb, obtenerDb, type Transaccion } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { verCaja } from '../caja/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { regla } from '../pruebas/atender.ts';
import { alguienEspera, mientrasGuarda, miConexion } from '../pruebas/cruce.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { verCuenta } from '../venta/ver-cuenta.ts';
import { guardarRenglones } from './guardar.ts';

/** Después del último corte del día, ninguna mesa se queda con consumo y sin caja. */

let s: Servicio;
let cuentaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  await obtenerDb()
    .updateTable('sucursales')
    .set({ cajas_simultaneas: 2 })
    .where('id', '=', s.negocio.sucursalId)
    .execute();
  cuentaId = await sentar(1);
});
afterAll(cerrarDb);

const AYER = new Date(Date.now() - 36 * 3_600_000);
const MANANA = new Date(Date.now() + 36 * 3_600_000);
const enCaja = (senas: OtrasSenas = {}) => s.como('Gerente', { aparato: 'caja', ...senas });
const enBarra = () => s.como('Dueña', { aparato: 'barra' });
const sentar = async (mesa: number) =>
  (await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(mesa), personas: 2 })).cuentaId;
const pedir = (senas: OtrasSenas = {}, cuenta = cuentaId) =>
  s.como('Mesera', senas).intenta(guardarRenglones, {
    cuentaId: cuenta,
    agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }],
  });
const cerrar = (senas: OtrasSenas = {}) =>
  enCaja(senas).intenta(cerrarCaja, { contadoCentavos: 0, fondoDeMananaCentavos: 0 });
const abiertas = async () => (await enCaja().hace(verCaja, {})).abiertas.length;
const consumo = async () =>
  (await s.como('Mesera').hace(verCuenta, { cuentaId })).totalCentavos;

describe('con una sola caja abierta', () => {
  beforeEach(async () => {
    await enCaja().hace(abrirCaja, { fondoCentavos: 0 });
  });

  it('si la orden llega primero, el corte la espera y dice qué mesa falta', async () => {
    const [orden, corte] = await mientrasGuarda(
      (antesDeGuardar) => pedir({ antesDeGuardar }),
      () => cerrar(),
    );
    expect(orden).toMatchObject({ ok: true });
    expect(corte).toMatchObject(regla('TRANSICION_INVALIDA'));
    expect(await abiertas()).toBe(1);
  });

  it('si el corte llega primero, la orden lo espera y se entera de que ya no hay caja', async () => {
    const [corte, orden] = await mientrasGuarda(
      (antesDeGuardar) => cerrar({ antesDeGuardar }),
      () => pedir(),
    );
    expect(corte).toMatchObject({ ok: true });
    expect(orden).toMatchObject(regla('CAJA_CERRADA'));
    expect(await consumo()).toBe(0);
  });

  it('dos órdenes a la vez no se esperan', async () => {
    const otraCuenta = await sentar(2);
    let quePaso: string | undefined;
    const antesDeGuardar = async (tx: Transaccion) => {
      const yo = await miConexion(tx);
      quePaso = await Promise.race([
        pedir({}, otraCuenta).then((orden) => (orden.ok ? 'pasó' : 'falló')),
        alguienEspera(yo).then(() => 'esperó'),
      ]);
    };
    expect(await pedir({ antesDeGuardar })).toMatchObject({ ok: true });
    expect(quePaso).toBe('pasó');
  });
});

describe('cuando la que se cierra no deja a nadie sin cobrar', () => {
  it('con otra caja abierta pasan las dos', async () => {
    await enCaja().hace(abrirCaja, { fondoCentavos: 0 });
    await enBarra().hace(abrirCaja, { fondoCentavos: 0 });
    const [corte, orden] = await mientrasGuarda(
      (antesDeGuardar) => cerrar({ antesDeGuardar }),
      () => pedir(),
    );
    expect([corte, orden]).toMatchObject([{ ok: true }, { ok: true }]);
    expect(await abiertas()).toBe(1);
  });

  it('la de ayer no cobraba: su corte no detiene la orden', async () => {
    await enCaja({ ahora: AYER }).hace(abrirCaja, { fondoCentavos: 0 });
    const [corte, orden] = await mientrasGuarda(
      (antesDeGuardar) => cerrar({ antesDeGuardar }),
      () => pedir(),
    );
    expect([corte, orden]).toMatchObject([{ ok: true }, { ok: true }]);
  });

});

describe('sin ninguna caja abierta', () => {
  it('antes de abrir la primera del día ya se puede pedir', async () => {
    expect(await pedir()).toMatchObject({ ok: true });
  });

  it('después del último corte del día, no hasta abrir otra; al día siguiente, sí', async () => {
    await enCaja().hace(abrirCaja, { fondoCentavos: 0 });
    expect(await cerrar()).toMatchObject({ ok: true });
    expect(await pedir()).toMatchObject(regla('CAJA_CERRADA'));
    expect(await consumo()).toBe(0);
    expect(await pedir({ ahora: MANANA })).toMatchObject({ ok: true });
    await enCaja().hace(abrirCaja, { fondoCentavos: 0 });
    expect(await pedir()).toMatchObject({ ok: true });
  });

  it('la que se cerró en otra sucursal no cuenta', async () => {
    await enCaja().hace(abrirCaja, { fondoCentavos: 0 });
    await cerrar();
    await obtenerDb()
      .updateTable('sesiones_caja')
      .set({ sucursal_id: s.ajena.sucursalId })
      .where('sucursal_id', '=', s.negocio.sucursalId)
      .execute();
    expect(await pedir()).toMatchObject({ ok: true });
  });
});
