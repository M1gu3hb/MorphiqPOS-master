import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender, regla } from '../pruebas/atender.ts';
import { debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { fijarAjustesDeVenta } from '../venta/ajustes-de-venta.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja } from './cerrar.ts';
import { deshacerMovimiento, moverCaja } from './mover.ts';
import { traerCaja } from './traer.ts';
import { verCaja } from './ver.ts';

/** La caja de otro aparato es dinero ajeno: tocarla lleva el PIN de gerencia, se diga cuál es o no. */

let s: Servicio;
let suya: string;
let ajena: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  await obtenerDb()
    .updateTable('sucursales')
    .set({ cajas_simultaneas: 3 })
    .where('id', '=', s.negocio.sucursalId)
    .execute();
  ({ cajaId: suya } = await cajero().hace(abrirCaja, { fondoCentavos: 10_000 }));
  ({ cajaId: ajena } = await s
    .como('Dueña', { aparato: 'barra' })
    .hace(abrirCaja, { fondoCentavos: 10_000 }));
});
afterAll(cerrarDb);

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const PIDE_PIN = regla('PIN_DE_GERENCIA_REQUERIDO');
const retiro = { tipo: 'retiro', montoCentavos: 500, motivo: 'A la caja fuerte' } as const;
const conteo = { contadoCentavos: 10_000, fondoDeMananaCentavos: 0, motivo: 'No se sabe' };
const enCajon = (cajaId: string) => debeHaber(s, cajaId);
const quienAutorizo = async (accion: string, cajaId: string) =>
  (
    await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('accion', '=', accion)
      .where('entidad_id', '=', cajaId)
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .execute()
  ).map(({ payload }) => JSON.stringify(payload));

describe('mover dinero y hacer el corte', () => {
  it('en la suya la caja lo hace sola; en la de otro aparato, con el PIN de gerencia', async () => {
    expect(await cajero().intenta(moverCaja, { ...retiro, cajaId: suya })).toMatchObject({ ok: true });
    expect(await cajero().intenta(moverCaja, { ...retiro, cajaId: ajena })).toMatchObject(PIDE_PIN);
    expect(await cajero().intenta(cerrarCaja, { ...conteo, cajaId: ajena })).toMatchObject(PIDE_PIN);
    expect(await enCajon(ajena)).toBe(10_000);

    const conPin = cajero({ autoriza: 'Gerente' });
    const { movimientos } = await conPin.hace(moverCaja, { ...retiro, cajaId: ajena });
    expect(movimientos).toMatchObject([{ quien: 'Cajero', autorizo: 'Gerente' }]);
    const deshacer = { cajaId: ajena, movimientoId: movimientos[0]?.id ?? '' };
    expect(await cajero().intenta(deshacerMovimiento, deshacer)).toMatchObject(PIDE_PIN);
    expect(await conPin.hace(cerrarCaja, { ...conteo, cajaId: ajena })).toMatchObject({
      caja: { cierre: { cerro: 'Cajero' } },
    });
    expect(await quienAutorizo('caja.cerrar', ajena)).toEqual([
      expect.stringContaining(s.empleo('Gerente')),
    ]);
    expect(await cajero().intenta(cerrarCaja, conteo)).toMatchObject({ ok: true });
  });

  it('gerencia no necesita otro PIN', async () => {
    const gerente = s.como('Gerente');
    await gerente.hace(moverCaja, { ...retiro, cajaId: ajena });
    await gerente.hace(cerrarCaja, { ...conteo, cajaId: ajena });
  });

  it('desde un aparato sin caja, la única abierta también es de otro', async () => {
    await s.como('Gerente').hace(cerrarCaja, { ...conteo, cajaId: ajena });
    const enElPiso = s.como('Cajero');
    expect((await enElPiso.hace(verCaja, {})).caja).toMatchObject({ id: suya });
    expect(await enElPiso.intenta(moverCaja, retiro)).toMatchObject(PIDE_PIN);
    expect(await enElPiso.intenta(cerrarCaja, conteo)).toMatchObject(PIDE_PIN);
    // Traída con su PIN, ya es de este aparato.
    await s
      .como('Cajero', { autoriza: 'Gerente' })
      .hace(traerCaja, { cajaId: suya, aparatoId: s.aparatos.caja });
    expect(await enElPiso.intenta(moverCaja, retiro)).toMatchObject({ ok: true });
    expect(await cajero().intenta(moverCaja, retiro)).toMatchObject(PIDE_PIN);
    expect(await enElPiso.intenta(cerrarCaja, conteo)).toMatchObject({ ok: true });
  });

  it('una que ya se cerró se dice cerrada, no pide PIN', async () => {
    await s.como('Gerente').hace(cerrarCaja, { ...conteo, cajaId: ajena });
    expect(await cajero().intenta(moverCaja, { ...retiro, cajaId: ajena })).toMatchObject(
      regla('CAJA_CERRADA'),
    );
    expect(await cajero().intenta(cerrarCaja, { ...conteo, cajaId: ajena })).toMatchObject(
      regla('CAJA_CERRADA'),
    );
  });
});

describe('cobrar', () => {
  const cobro = async (mesa: number, cajaId?: string) => {
    const { id: cuentaId } = await atender(s, mesa, [['Sopa']]);
    const pagos = [{ metodo: 'efectivo' as const, montoCentavos: 9_633 }];
    return { cuentaId, totalCentavos: 9_633, pagos, ...(cajaId && { cajaId }) };
  };

  it('meterlo en otra caja que la suya lleva PIN', async () => {
    const enLaOtra = await cobro(1, ajena);
    expect(await cajero().intenta(cobrar, enLaOtra)).toMatchObject(PIDE_PIN);
    await cajero({ autoriza: 'Gerente' }).hace(cobrar, enLaOtra);
    expect(await enCajon(ajena)).toBe(19_633);
    await cajero().hace(cobrar, await cobro(2));
    await cajero().hace(cobrar, await cobro(3, suya));
    expect(await enCajon(suya)).toBe(10_000 + 2 * 9_633);
  });

  it('en la de otra sucursal no se cobra, aunque la dueña la diga sin estar en un aparato', async () => {
    const { cajaId } = await s.como('Dueña', { aparato: 'alla' }).hace(abrirCaja, { fondoCentavos: 0 });
    const enLaDeAlla = await cobro(1, cajaId);
    expect(await s.como('Dueña', { aparato: null }).intenta(cobrar, enLaDeAlla)).toMatchObject(regla('CAJA_CERRADA'));
    expect(await enCajon(cajaId)).toBe(0);
  });

  it('desde un aparato sin caja, con dos abiertas elige en cuál, sin PIN y a su nombre', async () => {
    for (const [quien, mesa] of [['Mesera', 1], ['Cajero', 3]] as const) {
      const enElPiso = s.como(quien);
      const sinDecir = await cobro(mesa);
      expect(await enElPiso.intenta(cobrar, sinDecir)).toMatchObject(regla('CAJA_SIN_ELEGIR'));
      await enElPiso.hace(cobrar, { ...sinDecir, cajaId: ajena });
      const enLaOtra = await cobro(mesa + 1, suya);
      await enElPiso.hace(cobrar, enLaOtra);
      const pagos = await obtenerDb()
        .selectFrom('pagos')
        .select(['sesion_caja_id as caja', 'empleado_cobra_id as cobra'])
        .where('orden_id', 'in', [sinDecir.cuentaId, enLaOtra.cuentaId])
        .execute();
      expect(new Set(pagos.map(({ caja }) => caja))).toEqual(new Set([suya, ajena]));
      expect(pagos.map(({ cobra }) => cobra)).toEqual([s.empleo(quien), s.empleo(quien)]);
    }
    expect([await enCajon(suya), await enCajon(ajena)]).toEqual([29_266, 29_266]);
  });

  it('elegir en cuál cobra no le deja sacar dinero de ninguna', async () => {
    const enElPiso = s.como('Cajero');
    const { cuentaId, ...lo } = await cobro(1, ajena);
    await enElPiso.hace(cobrar, { cuentaId, ...lo });
    for (const cajaId of [suya, ajena]) {
      expect(await enElPiso.intenta(moverCaja, { ...retiro, cajaId })).toMatchObject(PIDE_PIN);
      expect(await enElPiso.intenta(cerrarCaja, { ...conteo, cajaId })).toMatchObject(PIDE_PIN);
      expect(
        await enElPiso.intenta(cancelarCobro, { cuentaId, cajaId, motivo: 'Se cobró mal' }),
      ).toMatchObject(PIDE_PIN);
    }
    expect(await s.como('Mesera').intenta(moverCaja, { ...retiro, cajaId: ajena })).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
  });

  it('si el negocio no deja cobrar al mesero, tampoco eligiendo caja', async () => {
    await s.como('Dueña', { autoriza: 'Dueña' }).hace(fijarAjustesDeVenta, { cobran: 'caja' });
    expect(await s.como('Mesera').intenta(cobrar, await cobro(1, ajena))).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    await s.como('Cajero').hace(cobrar, await cobro(2, ajena));
  });

  it('sin caja propia cobra en la única de hoy, la nombre o no', async () => {
    const enElPiso = s.como('Cajero');
    await s.como('Gerente').hace(cerrarCaja, { ...conteo, cajaId: ajena });
    await enElPiso.hace(cobrar, await cobro(2));
    await enElPiso.hace(cobrar, await cobro(3, suya));
  });
});
