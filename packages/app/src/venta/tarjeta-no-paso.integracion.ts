import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { verCorteCompleto } from '../caja/corte-completo.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { cobrar } from './cobrar.ts';
import { tarjetaNoPaso } from './tarjeta-no-paso.ts';
import { verCuenta } from './ver-cuenta.ts';

/** Quien cobra dice que la tarjeta no pasó, y el banco puede contestar después otra cosa. */

const SOPA = 9_633;
const referencia = '3F2A91C0';
const clave = '3f2a91c0-5b1e-4f60-9a77-3c5d1e2f4a6b';

let s: Servicio;
let cuentaId: string;
let cajaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ cajaId } = await cajero().hace(abrirCaja, { fondoCentavos: 0 }));
  ({ id: cuentaId } = await atender(s, 1, [['Sopa']]));
});
afterAll(cerrarDb);

const cajero = (senas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const ver = () => cajero().hace(verCuenta, { cuentaId });
const cobro = (mas: object = {}) => ({
  cuentaId,
  totalCentavos: SOPA,
  pagos: [{ metodo: 'tarjeta' as const, montoCentavos: SOPA, propinaCentavos: 500, referencia }],
  ...mas,
});
const noPaso = (senas = {}) => cajero(senas).intenta(tarjetaNoPaso, { cuentaId, referencia, montoCentavos: SOPA + 500 });
const firmados = async () => {
  const vistos = await s.como('Dueña').hace(verRegistros, {});
  if ('igual' in vistos) throw new Error('Contestó que sigue igual.');
  return vistos.hechos.filter((uno) => uno.que === 'tarjeta_no_paso');
};
const porAclarar = async () =>
  (await cajero().hace(verCorteCompleto, { cajaId })).pendientes.filter((uno) => uno.que === 'terminal');

describe('«No pasó»', () => {
  it('queda escrito quién lo dijo y cuánto, sin mover la cuenta', async () => {
    expect(await noPaso()).toMatchObject({ ok: true, datos: { referencia } });
    expect(await ver()).toMatchObject({ faltaCentavos: SOPA, pagos: [], folio: '' });
    expect(await firmados()).toMatchObject([{ detalle: '$101.33' }]);
  });

  it('un sí tardío del banco no se abona: queda por aclarar', async () => {
    await noPaso();
    expect(await cajero({ clave }).intenta(cobrar, cobro())).toMatchObject({
      error: { mensaje: expect.stringContaining('quedó anotado'), datos: { regla: 'TRANSICION_INVALIDA', quedoAnotado: true } },
    });
    expect(await ver()).toMatchObject({ faltaCentavos: SOPA, pagos: [] });
    expect(await porAclarar()).toMatchObject([{ intentoId: clave, centavos: SOPA + 500 }]);
    // La mesa paga de otra forma: eso sí entra, y lo de la terminal sigue por aclarar.
    const pagos = [{ metodo: 'efectivo', montoCentavos: SOPA }];
    expect(await cajero().intenta(cobrar, cobro({ pagos }))).toMatchObject({ ok: true, datos: { terminada: true } });
    expect(await porAclarar()).toHaveLength(1);
  });

  it('si ese cobro ya quedó, no se puede decir que no pasó', async () => {
    await cajero({ clave }).hace(cobrar, cobro());
    expect(await noPaso()).toMatchObject(regla('TRANSICION_INVALIDA'));
    expect((await ver()).pagos).toHaveLength(1);
  });

  it('a la vez que el cobro: o quedó cobrado, o quedó que no; nunca las dos', async () => {
    const [cobrado, dicho] = await Promise.all([cajero({ clave }).intenta(cobrar, cobro()), noPaso()]);
    expect(cobrado.ok).not.toBe(dicho.ok);
    expect((await ver()).pagos).toHaveLength(cobrado.ok ? 1 : 0);
  });

  it('dicho dos veces cuenta una; con otra referencia no estorba', async () => {
    await noPaso();
    await noPaso();
    expect(await firmados()).toHaveLength(1);
    const pagos = [{ metodo: 'tarjeta', montoCentavos: SOPA, referencia: '00000000' }];
    expect(await cajero().intenta(cobrar, cobro({ pagos }))).toMatchObject({ ok: true });
  });

  it('se puede firmar aunque otra caja ya haya cobrado la cuenta', async () => {
    await cajero().hace(cobrar, cobro({ pagos: [{ metodo: 'efectivo', montoCentavos: SOPA }] }));
    expect(await noPaso()).toMatchObject({ ok: true });
  });

  it('la cocina no lo dice, y la cuenta de otra sucursal no existe', async () => {
    expect(await s.como('Cocinero').intenta(tarjetaNoPaso, { cuentaId, referencia, montoCentavos: 1 })).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    const { id } = await obtenerDb()
      .insertInto('sucursales')
      .values({ organizacion_id: s.negocio.organizacionId, nombre: 'Otra' })
      .returning('id')
      .executeTakeFirstOrThrow();
    await obtenerDb().updateTable('ordenes').set({ sucursal_id: id }).where('id', '=', cuentaId).execute();
    expect(await noPaso()).toMatchObject(regla('ORDEN_NO_ENCONTRADA'));
  });
});
