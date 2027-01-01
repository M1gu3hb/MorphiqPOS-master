import type { VentaEntera } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { DE_FABRICA } from '../fidelidad/programa.ts';
import { sumar, sumarAMano } from '../fidelidad/sumar.ts';
import { verTarjeta } from '../fidelidad/ver.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { atender } from '../pruebas/atender.ts';
import { cajaConCorte } from '../pruebas/caja.ts';
import { encender, ponerTarjeta } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { devolverVenta } from './devolver.ts';
import { verVenta } from './ver-venta.ts';

/** Los puntos de una venta que se devuelve o se cancela por partes: siempre los de lo que sigue cobrado. */

afterAll(cerrarDb);

const AGUA = 5_899;
const TACOS = 17_201;
const CONSUMO = TACOS + 2 * AGUA;
const FONDO = 100_000;
const DIA = 86_400_000;
const PUNTOS = { como: 'puntos', puntos: { porCada: 1_000, da: 1, premios: DE_FABRICA.puntos.premios } } as const;
const puntosDe = (centavos: number) => Math.floor(centavos / 1_000);

let s: Servicio;
let tarjeta: string;
let cajaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
  ({ id: tarjeta } = await ponerTarjeta(s));
  ({ cajaId } = await enLaCaja().hace(abrirCaja, { fondoCentavos: FONDO }));
});

const enLaCaja = (senas: OtrasSenas = {}) => s.como('Gerente', { aparato: 'caja', ...senas });
const enLaBarra = () => s.como('Gerente', { aparato: 'barra' });
const verla = async (senas: OtrasSenas = {}) => s.como('Gerente', senas).hace(verTarjeta, { tarjeta });
const saldo = async (senas: OtrasSenas = {}) => (await verla(senas)).avance.saldo;
/** La suma de todo lo escrito: nunca puede decir otra cosa que lo que se ve. */
const escrito = async () => {
  const filas = await obtenerDb().selectFrom('fidelidad_movimientos').select('cuanto').where('tarjeta_id', '=', tarjeta).execute();
  return filas.reduce((va, { cuanto }) => va + cuanto, 0);
};
const mano = (cuanto: number, senas: OtrasSenas = {}) =>
  s.como('Gerente', senas).hace(sumarAMano, { tarjeta, cuanto, motivo: 'Tarjeta de papel' });
async function vendida(): Promise<VentaEntera> {
  const { id } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
  await enLaCaja().hace(cobrar, { cuentaId: id, totalCentavos: CONSUMO, pagos: [{ metodo: 'efectivo', montoCentavos: CONSUMO }] });
  await s.como('Gerente').hace(sumar, { tarjeta, cuentaId: id });
  return s.como('Gerente').hace(verVenta, { cuentaId: id });
}

describe('lo que ya venció', () => {
  /** Tres meses sin venir borran lo juntado. Se devuelve y se deshace cuatro meses después, en la caja de ese día. */
  async function devuelveYDeshace(antes: VentaEntera, senas: OtrasSenas) {
    const { corte } = await cajaConCorte(s, cajaId);
    await s.como('Dueña', senas).hace(cerrarCaja, { cajaId, contadoCentavos: corte.esperadoCentavos, fondoDeMananaCentavos: 0 });
    const { cajaId: deHoy } = await enLaCaja(senas).hace(abrirCaja, { fondoCentavos: FONDO });
    const venta = await s.como('Gerente', senas).hace(verVenta, { cuentaId: antes.cuenta.id });
    const { operacionId } = await enLaCaja(senas).hace(devolverVenta, {
      cuentaId: venta.cuenta.id, version: venta.version, todo: true, renglones: [], propinaCentavos: 0, cajaId: deHoy, motivo: 'Salió mal',
      por: venta.regresaPor.map(({ pagoId, quedaCentavos }) => ({ pagoId, centavos: quedaCentavos })),
    });
    const devuelta = await saldo(senas);
    await enLaCaja(senas).hace(deshacerOperacion, { operacionId });
    return devuelta;
  }

  it('no revive al devolver la cuenta y deshacerlo, aunque no se hubiera escrito que venció', async () => {
    await encender(s, { ...PUNTOS, caduca: 3 });
    await mano(50);
    const antes = await vendida();
    expect(await saldo()).toBe(50 + puntosDe(CONSUMO));
    const luego = { ahora: new Date(Date.now() + 4 * 31 * DIA) };
    expect(await saldo(luego)).toBe(0);
    expect(await devuelveYDeshace(antes, luego)).toBe(0);
    expect(await saldo(luego)).toBe(0);
    // Lo que junte desde hoy empieza de cero.
    await mano(7, luego);
    expect([await saldo(luego), await escrito()]).toEqual([7, 7]);
  });

  it('y si todavía valía, al deshacerlo vuelve sin que le dure más', async () => {
    await encender(s, { ...PUNTOS, caduca: 3 });
    const antes = await vendida();
    const { vence } = await verla();
    const luego = { ahora: new Date(Date.now() + 40 * DIA) };
    expect(await devuelveYDeshace(antes, luego)).toBe(0);
    expect(await verla(luego)).toMatchObject({ avance: { saldo: puntosDe(CONSUMO) }, vence });
  });
});

describe('cancelar lo que se pagó en dos cajas', () => {
  const EN_LA_BARRA = 10_000;
  async function pagadaEnDos(): Promise<string> {
    await enLaBarra().hace(abrirCaja, { fondoCentavos: FONDO });
    const { id: cuentaId } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
    const efectivo = (montoCentavos: number) => [{ metodo: 'efectivo' as const, montoCentavos }];
    await enLaBarra().hace(cobrar, { cuentaId, totalCentavos: CONSUMO, abono: true, pagos: efectivo(EN_LA_BARRA) });
    const resto = CONSUMO - EN_LA_BARRA;
    await enLaCaja().hace(cobrar, { cuentaId, totalCentavos: resto, pagos: efectivo(resto) });
    await s.como('Gerente').hace(sumar, { tarjeta, cuentaId });
    return cuentaId;
  }
  const cancela = (cuentaId: string, quien = enLaCaja()) => quien.hace(cancelarCobro, { cuentaId, motivo: 'Se cobró mal' });

  it('desde la primera se quitan los puntos de lo ya regresado, y con la segunda, los demás', async () => {
    await encender(s, PUNTOS);
    await mano(4);
    const cuentaId = await pagadaEnDos();
    expect(await saldo()).toBe(4 + puntosDe(CONSUMO));
    expect((await cancela(cuentaId)).enOtrasCajas).toMatchObject([{ montoCentavos: EN_LA_BARRA }]);
    expect(await saldo()).toBe(4 + puntosDe(EN_LA_BARRA));
    expect((await cancela(cuentaId, enLaBarra())).cuenta.estado).toBe('reembolsada');
    expect([await saldo(), await escrito()]).toEqual([4, 4]);
  });

  it('la visita se queda mientras lo que falta por regresar la alcance; si no, se va desde la primera', async () => {
    await encender(s, { visitas: { ...DE_FABRICA.visitas, minimo: 5_000 } });
    const cuentaId = await pagadaEnDos();
    await cancela(cuentaId);
    expect(await saldo()).toBe(1);
    await cancela(cuentaId, enLaBarra());
    expect(await saldo()).toBe(0);
  });

  it('si lo que falta ya no alcanza, la visita se va desde la primera, una sola vez', async () => {
    await encender(s, { visitas: { ...DE_FABRICA.visitas, minimo: 15_000 } });
    const cuentaId = await pagadaEnDos();
    expect(await saldo()).toBe(1);
    await cancela(cuentaId);
    expect(await saldo()).toBe(0);
    await cancela(cuentaId, enLaBarra());
    expect([await saldo(), await escrito()]).toEqual([0, 0]);
  });
});
