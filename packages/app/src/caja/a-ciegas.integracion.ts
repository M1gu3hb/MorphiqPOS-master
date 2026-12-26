import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, expect, it } from 'vitest';

import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { fijarAjustesDeVenta } from '../venta/ajustes-de-venta.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirVenta } from '../ventas/abrir.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verReporte } from '../ventas/reporte.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { verVentas } from '../ventas/ver-ventas.ts';
import { abrirCaja } from './abrir.ts';
import { cambiarBilletes } from './cambiar-billetes.ts';
import { contarCaja } from './contar.ts';
import { verCorteCompleto } from './corte-completo.ts';
import { deshacerMovimiento, moverCaja } from './mover.ts';
import { entregarPropinas, verPropinas } from './propinas.ts';
import { fijarReglas } from './reglas.ts';
import { verCaja } from './ver.ts';

afterAll(cerrarDb);

const SOPA = 9_633;
const TACOS = 17_201;
const AGUA = 5_899;
const FONDO = 50_000;
const EN_BILLETES = 1_700;
const POR_LA_TERMINAL = 2_300;
const DEBE_HABER = FONDO + SOPA + EN_BILLETES + TACOS - TACOS;

let s: Servicio;
let cajaId: string;
const alguien = (quien: Quien, senas: OtrasSenas = {}) => s.como(quien, { aparato: 'caja', ...senas });
const cajero = (senas: OtrasSenas = {}) => alguien('Cajero', senas);

/** Un turno con todo lo que da lo que debe haber: ventas y propina en billetes, algo por la terminal y algo devuelto. */
beforeEach(async () => {
  s = await servicioDePrueba();
  await s.como('Dueña').hace(fijarReglas, { aCiegas: true });
  ({ cajaId } = await cajero().hace(abrirCaja, { fondoCentavos: FONDO }));
  const cobra = async (mesa: number, platillo: string, total: number, metodo: 'efectivo' | 'tarjeta', propina: number) => {
    const { id } = await atender(s, mesa, [[platillo]]);
    const pagos = [{ metodo, montoCentavos: total, propinaCentavos: propina }];
    await cajero().hace(cobrar, { cuentaId: id, totalCentavos: total, pagos });
    return id;
  };
  await cobra(1, 'Sopa', SOPA, 'efectivo', EN_BILLETES);
  await cobra(2, 'Agua', AGUA, 'tarjeta', POR_LA_TERMINAL);
  const devuelta = await cobra(3, 'Tacos', TACOS, 'efectivo', 0);
  const { version } = await alguien('Dueña').hace(verVenta, { cuentaId: devuelta });
  await cajero({ autoriza: 'Gerente' }).hace(devolverVenta, {
    cuentaId: devuelta,
    version,
    todo: true,
    renglones: [],
    propinaCentavos: 0,
    por: [],
    cajaId,
    motivo: 'No le gustó',
  });
});

async function registrado(quien: Quien = 'Cajero') {
  const vistos = await alguien(quien).hace(verRegistros, {});
  if ('igual' in vistos) throw new Error('Contestó que sigue igual.');
  return vistos.hechos.map(({ centavos, detalle }) => ({ centavos, detalle }));
}

/** Todo lo que se le contesta a la caja sobre su cajón. */
async function loQueRecibe() {
  const depositado = await cajero().hace(moverCaja, { cajaId, tipo: 'deposito', montoCentavos: 111, motivo: 'Cambio' });
  const movimientoId = depositado.movimientos[0]?.id ?? '';
  await s.como('Dueña').hace(fijarAjustesDeVenta, { anotarBilletes: true });
  const billetes = { entran: [{ denominacionCentavos: 20_000, piezas: 1 }], salen: [{ denominacionCentavos: 10_000, piezas: 2 }] };
  return {
    alMover: depositado,
    alCambiarBilletes: await cajero().hace(cambiarBilletes, { cajaId, billetes }),
    alDeshacer: await cajero({ autoriza: 'Gerente' }).hace(deshacerMovimiento, { cajaId, movimientoId }),
    caja: await cajero().hace(verCaja, { cajaId }),
    completo: await cajero().hace(verCorteCompleto, { cajaId }),
    propinas: await cajero().hace(verPropinas, { cajaId }),
    registros: await registrado(),
  };
}
const cantidades = (todo: unknown): ReadonlySet<number> =>
  new Set([...JSON.stringify(todo).matchAll(/[:[]-?(\d+)(?=[,\]}])/g)].map(([, numero]) => Number(numero)));
const DAN_LO_QUE_DEBE_HABER = [DEBE_HABER, SOPA, TACOS, SOPA + EN_BILLETES, EN_BILLETES];

it('hasta que dice cuánto contó, no recibe nada que sumado dé lo que debe haber', async () => {
  const antes = await loQueRecibe();
  for (const [de, dicho] of Object.entries(antes)) {
    const dichas = cantidades(dicho);
    expect({ de, deja: DAN_LO_QUE_DEBE_HABER.filter((una) => dichas.has(una)) }).toEqual({ de, deja: [] });
  }
  expect(antes.registros.length).toBeGreaterThan(5);
  expect(antes.registros.every(({ centavos, detalle }) => centavos === null && detalle === null)).toBe(true);
  expect(antes.caja.caja).toMatchObject({
    aCiegas: true,
    corte: null,
    cuentas: [],
    devueltos: [],
    propinaPorEntregarDe: [],
    propinaPorApartarCentavos: 0,
  });

  await cajero().hace(contarCaja, { cajaId, contadoCentavos: DEBE_HABER });
  const despues = await cajero().hace(verCaja, { cajaId });
  expect(despues.caja).toMatchObject({
    aCiegas: false,
    corte: { esperadoCentavos: DEBE_HABER },
    propinaPorApartarCentavos: EN_BILLETES,
  });
  expect(despues.caja?.cuentas).toHaveLength(3);
  expect(despues.caja?.devueltos).toMatchObject([{ montoCentavos: TACOS }]);
  expect(cantidades(await registrado())).toContain(SOPA + EN_BILLETES);
});

it('en Ventas encuentra cada ticket, sin cuánto fue ni cuáles fueron en efectivo', async () => {
  const total = { cobradoCentavos: SOPA + AGUA + TACOS, devueltoCentavos: TACOS };
  const suma = { propinaCentavos: null, devueltoCentavos: null, propinaDevueltaCentavos: null };
  const una = { ...suma, totalCentavos: null, metodos: [], folio: expect.stringMatching(/\d$/) };
  // Ni preguntando cuáles fueron en efectivo.
  for (const [pedido, cuantas] of [[{}, 3], [{ busca: 'efectivo' }, 2], [{ cajaId }, 3]] as const) {
    expect(await cajero().hace(verVentas, pedido)).toMatchObject({
      ventas: Array.from({ length: cuantas }, () => una),
      suman: { ...suma, cuantas, cobradoCentavos: null, regresadoEseDia: null },
    });
  }
  await cajero().hace(contarCaja, { cajaId, contadoCentavos: DEBE_HABER });
  expect(await cajero().hace(verVentas, {})).toMatchObject({ suman: total });
});

it('cuánto fue una venta sólo lo ve si la abre, y queda anotado quién la abrió', async () => {
  const vistas = await cajero().hace(verVentas, { estado: 'cobrada' });
  const [una = '', otra = ''] = 'ventas' in vistas ? vistas.ventas.map(({ cuentaId }) => cuentaId) : [];
  const abiertas = async () => {
    const vistos = await alguien('Dueña').hace(verRegistros, {});
    return 'igual' in vistos ? [] : vistos.hechos.filter(({ dice }) => dice.includes('antes de contar'));
  };
  const noSeDice = { ok: false, error: { datos: { regla: 'VENTA_POR_ABRIR' } } };
  expect(await cajero().intenta(verVenta, { cuentaId: una })).toMatchObject(noSeDice);
  expect(await abiertas()).toEqual([]);

  expect((await cajero().hace(abrirVenta, { cuentaId: una })).venta.totalCentavos).toBeGreaterThan(0);
  expect((await cajero().hace(verVenta, { cuentaId: una })).venta.totalCentavos).toBeGreaterThan(0);
  // Sólo ésa, y sólo a quien la abrió.
  expect(await cajero().intenta(verVenta, { cuentaId: otra })).toMatchObject(noSeDice);
  expect(await alguien('Gerente').intenta(verVenta, { cuentaId: una })).toMatchObject(noSeDice);
  expect(await abiertas()).toMatchObject([{ quien: { nombre: 'Cajero' } }]);

  // Ni probando montos en la búsqueda.
  const { totalCentavos } = (await alguien('Dueña').hace(verVenta, { cuentaId: otra })).venta;
  const porMonto = async (sesion: ReturnType<typeof alguien>) => {
    const halladas = await sesion.hace(verVentas, { busca: `${(totalCentavos / 100).toFixed(2)}` });
    return 'ventas' in halladas && halladas.ventas.some(({ cuentaId }) => cuentaId === otra);
  };
  expect([await porMonto(alguien('Dueña')), await porMonto(cajero())]).toEqual([true, false]);

  // Quien no cuenta a ciegas la ve sin más, y al contar ya no hace falta abrirlas.
  expect((await alguien('Dueña').hace(verVenta, { cuentaId: otra })).venta.totalCentavos).toBeGreaterThan(0);
  await cajero().hace(contarCaja, { cajaId, contadoCentavos: DEBE_HABER });
  expect((await cajero().hace(verVenta, { cuentaId: otra })).venta.totalCentavos).toBeGreaterThan(0);
  await cajero().hace(abrirVenta, { cuentaId: otra });
  expect(await abiertas()).toHaveLength(1);
});

it('a gerencia, sólo si es la caja que le toca contar: la del aparato donde está, o la que abrió', async () => {
  const hoy = new Date(Date.now()).toISOString().slice(0, 10);
  const loVe = async (senas: OtrasSenas, quien: Quien = 'Gerente') => {
    const { formas } = await s.como(quien, senas).hace(verReporte, { desde: '2020-01-01', hasta: hoy });
    const ventas = await s.como(quien, senas).hace(verVentas, {});
    return { formas: formas.length > 0, ventas: 'suman' in ventas && ventas.suman.cobradoCentavos !== null };
  };
  expect(await loVe({ aparato: 'caja' })).toEqual({ formas: false, ventas: false });
  expect(await loVe({ aparato: 'piso' })).toEqual({ formas: true, ventas: true });
  expect(await loVe({ aparato: 'caja' }, 'Dueña')).toEqual({ formas: true, ventas: true });
  expect((await registrado('Gerente')).every(({ centavos }) => centavos === null)).toBe(true);
  await alguien('Gerente').hace(contarCaja, { cajaId, contadoCentavos: DEBE_HABER });
  expect(await loVe({ aparato: 'caja' })).toEqual({ formas: true, ventas: true });
});

it('lo que se le debe al equipo sí lo ve, y lo entrega antes de contar', async () => {
  const debe = EN_BILLETES + POR_LA_TERMINAL;
  const mesera = { para: 'persona', persona: { id: s.empleo('Mesera') }, de: [] };
  const { caja } = await cajero().hace(verCaja, { cajaId });
  expect(caja?.propinaPorEntregarCentavos).toBe(debe);
  expect((await cajero().hace(verPropinas, { cajaId })).propinas).toMatchObject([{ ...mesera, faltaCentavos: debe }]);
  const entregas = [{ a: s.empleo('Mesera'), centavos: debe }];
  const dadas = await cajero({ autoriza: 'Gerente' }).hace(entregarPropinas, { cajaId, entregas });
  expect(dadas.propinas).toMatchObject([{ ...mesera, entregadoCentavos: debe, faltaCentavos: 0 }]);
  expect(await cajero().hace(verCaja, { cajaId })).toMatchObject({ caja: { aCiegas: true, corte: null } });
});

it('con la regla apagada, la caja lo recibe todo como siempre', async () => {
  await s.como('Dueña').hace(fijarReglas, { aCiegas: false });
  const { caja, propinas } = await loQueRecibe();
  expect(caja.caja).toMatchObject({ aCiegas: false, corte: { esperadoCentavos: DEBE_HABER } });
  expect(caja.caja?.cuentas).toHaveLength(3);
  expect(caja.caja?.propinaPorEntregarDe).not.toEqual([]);
  expect(propinas.propinas[0]?.de).not.toEqual([]);
  expect(await cajero().hace(verVentas, {})).toMatchObject({ suman: { cobradoCentavos: SOPA + AGUA + TACOS } });
});
