import type { CajaEnPantalla } from '@morphiqpos/contracts';
import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja, reabrirCaja } from './cerrar.ts';
import { contarCaja } from './contar.ts';
import { moverCaja } from './mover.ts';
import { fijarReglas } from './reglas.ts';
import { verCaja } from './ver.ts';

afterAll(cerrarDb);

const SOPA = 9_633;
const FONDO = 50_000;
let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
});

const alguien = (quien: Quien, senas: OtrasSenas = {}) => s.como(quien, { aparato: 'caja', ...senas });
const cajero = (senas: OtrasSenas = {}) => alguien('Cajero', senas);
const ver = async (quien: Quien = 'Cajero'): Promise<CajaEnPantalla> => {
  const { caja } = await alguien(quien).hace(verCaja, {});
  if (caja === null) throw new Error('No hay caja.');
  return caja;
};
/** Lo cuenta quien se diga, en la caja que ve. */
const contar = async (contadoCentavos: number, quien: Quien = 'Cajero') =>
  alguien(quien).hace(contarCaja, { cajaId: (await ver()).id, contadoCentavos });
const venta = async (mesa: number, metodo: 'efectivo' | 'tarjeta' = 'efectivo', propinaCentavos = 0) => {
  const { id } = await atender(s, mesa, [['Sopa']]);
  await cajero().hace(cobrar, {
    cuentaId: id,
    totalCentavos: SOPA,
    pagos: [{ metodo, montoCentavos: SOPA, propinaCentavos }],
  });
  return id;
};

it('de fábrica quien lleva la caja sí ve lo que debe haber, y lo que cuenta no se anota', async () => {
  await venta(1);
  expect(await ver()).toMatchObject({ aCiegas: false, corte: { esperadoCentavos: FONDO + SOPA } });
  expect(await contar(FONDO)).toMatchObject({ diferenciaCentavos: -SOPA, caja: { conteo: null } });
  // Encenderlo vale desde ese momento, también en la que ya estaba abierta.
  await s.como('Dueña').hace(fijarReglas, { aCiegas: true });
  expect(await ver()).toMatchObject({ aCiegas: true, corte: null });
});

describe('contar sin ver lo que debe haber', () => {
  beforeEach(() => s.como('Dueña').hace(fijarReglas, { aCiegas: true }));

  it('quien lleva la caja no lo recibe hasta que dice cuánto contó; la dueña, siempre', async () => {
    await venta(1);
    expect(await ver()).toMatchObject({ aCiegas: true, corte: null, conteo: null });
    expect(await ver('Gerente')).toMatchObject({ aCiegas: true, corte: null });
    expect(await ver('Dueña')).toMatchObject({
      aCiegas: false,
      corte: { esperadoCentavos: FONDO + SOPA },
    });

    const contado = await contar(FONDO + SOPA - 2_000);
    expect(contado).toMatchObject({
      diferenciaCentavos: -2_000,
      cuadra: false,
      pistas: [],
      caja: {
        aCiegas: false,
        corte: { esperadoCentavos: FONDO + SOPA },
        conteo: { contadoCentavos: FONDO + SOPA - 2_000, diferenciaCentavos: -2_000 },
      },
    });
    expect(await ver()).toMatchObject({ aCiegas: false, corte: { esperadoCentavos: FONDO + SOPA } });
  });

  it('lo primero que contó se queda, aunque después cuente otra cosa, venda más y cierre', async () => {
    await venta(1);
    await contar(FONDO);
    const { hora } = (await ver()).conteo ?? {};
    await contar(FONDO + SOPA);
    await venta(2);
    const primero = { contadoCentavos: FONDO, diferenciaCentavos: -SOPA, hora };
    expect((await ver()).conteo).toEqual(primero);
    const { caja } = await cajero().hace(cerrarCaja, {
      contadoCentavos: FONDO + 2 * SOPA,
      fondoDeMananaCentavos: FONDO,
    });
    expect(caja).toMatchObject({ aCiegas: false, conteo: primero, cierre: { diferenciaCentavos: 0 } });
  });

  it('lo que cuenta la dueña no se anota: ella ya lo veía', async () => {
    const { caja } = await contar(FONDO - 100, 'Dueña');
    expect(caja.conteo).toBeNull();
    expect(await ver()).toMatchObject({ aCiegas: true, conteo: null });
  });

  it('cerrar sin haber contado no le dice si falta o sobra; con el corte hecho ya se ve', async () => {
    await venta(1);
    const cerrar = { contadoCentavos: FONDO, fondoDeMananaCentavos: FONDO };
    const no = await cajero().intenta(cerrarCaja, cerrar);
    expect(no).toMatchObject(regla('MOTIVO_OBLIGATORIO'));
    expect(JSON.stringify(no.ok || no.error)).not.toMatch(/falta|sobra|9633|59633/i);
    const { caja } = await cajero().hace(cerrarCaja, { ...cerrar, motivo: 'No se sabe' });
    expect(caja).toMatchObject({ aCiegas: false, conteo: null, corte: { esperadoCentavos: FONDO + SOPA } });
    // Reabierta, ya sabía cuánto debía haber.
    const abierta = await cajero({ autoriza: 'Dueña' }).hace(reabrirCaja, {
      cajaId: caja.id,
      motivo: 'Se contó mal',
    });
    expect(abierta).toMatchObject({ aCiegas: false, corte: { esperadoCentavos: FONDO + SOPA } });
  });

  it('sacar de más tampoco le dice cuánto hay', async () => {
    const no = await cajero({ autoriza: 'Gerente' }).intenta(moverCaja, {
      tipo: 'retiro',
      montoCentavos: FONDO + 1,
      motivo: 'A la caja fuerte',
    });
    expect(no).toMatchObject(regla('EFECTIVO_INSUFICIENTE'));
    expect(JSON.stringify(no.ok || no.error)).not.toContain(String(FONDO));
    // Lo que sí puede sacar, lo saca, y sigue sin verlo.
    const caja = await cajero().hace(moverCaja, { tipo: 'gasto', montoCentavos: 5_000, motivo: 'Hielo' });
    expect(caja).toMatchObject({ aCiegas: true, corte: null, movimientos: [{ motivo: 'Hielo' }] });
  });

  it('los billetes tienen que sumar lo que dice, y sin caja abierta no hay qué contar', async () => {
    const { id: cajaId } = await ver();
    const billete = { denominacionCentavos: 20_000, piezas: 2 };
    expect(
      await cajero().intenta(contarCaja, { cajaId, contadoCentavos: FONDO, piezas: [billete] }),
    ).toMatchObject(regla('IMPORTE_INVALIDO'));
    expect((await ver()).conteo).toBeNull();
    expect(await s.como('Mesera').intenta(contarCaja, { cajaId, contadoCentavos: FONDO })).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    await cajero().hace(cerrarCaja, { contadoCentavos: FONDO, fondoDeMananaCentavos: FONDO });
    expect(await cajero().intenta(contarCaja, { cajaId, contadoCentavos: FONDO })).toMatchObject({ ok: false });
  });
});

describe('las pistas de por qué no cuadra', () => {
  /** Lo que debe haber, visto por la dueña. */
  const debe = async () => (await ver('Dueña')).corte?.esperadoCentavos ?? 0;

  it('el ticket que se cobró con otra forma, con su folio', async () => {
    const conTarjeta = await venta(1, 'tarjeta');
    await venta(2, 'efectivo', 500);
    const folio = (await ver()).cuentas.find((una) => una.cuentaId === conTarjeta)?.folio;
    expect((await contar((await debe()) + SOPA)).pistas).toEqual([
      { tipo: 'forma', cuentaId: conTarjeta, folio, metodo: 'tarjeta', centavos: SOPA },
    ]);
    expect((await contar((await debe()) - SOPA - 500)).pistas).toMatchObject([
      { tipo: 'forma', metodo: 'efectivo', centavos: SOPA + 500 },
    ]);
  });

  it('la propina que quizá ya se le dio a alguien', async () => {
    await venta(1, 'tarjeta', 1_500);
    expect((await contar((await debe()) - 1_500)).pistas).toEqual([
      {
        tipo: 'propina',
        para: 'persona',
        persona: { id: s.empleo('Mesera'), nombre: 'Mesera' },
        centavos: 1_500,
      },
    ]);
  });

  it('el gasto anotado dos veces, y no el que ya se deshizo', async () => {
    const gasto = { tipo: 'gasto', montoCentavos: 8_000, motivo: 'Hielo' } as const;
    await cajero().hace(moverCaja, gasto);
    await cajero().hace(moverCaja, gasto);
    expect((await contar((await debe()) + 8_000)).pistas).toMatchObject([
      { tipo: 'movimiento', motivo: 'Hielo', dosVeces: true, centavos: 8_000 },
    ]);
  });

  it('abrió con otra cantidad de la que dejó el corte anterior', async () => {
    await cajero().hace(cerrarCaja, { contadoCentavos: FONDO, fondoDeMananaCentavos: 40_000 });
    await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
    expect((await contar(40_000)).pistas).toEqual([
      { tipo: 'fondo', fondoCentavos: FONDO, dejadoCentavos: 40_000, centavos: 10_000 },
    ]);
  });
});
