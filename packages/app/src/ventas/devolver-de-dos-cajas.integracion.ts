import { randomUUID } from 'node:crypto';

import type { VentaEntera } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { moverCaja } from '../caja/mover.ts';
import { entregarPropinas } from '../caja/propinas.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { verInventario } from '../inventario/ver.ts';
import { insumo, llamado, receta } from '../pruebas/almacen.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { cajaConCorte, debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { fijarAjustesDeVenta } from '../venta/ajustes-de-venta.ts';
import { cobrar } from '../venta/cobrar.ts';
import { devolverVenta } from './devolver.ts';
import { verVenta } from './ver-venta.ts';

/** Una venta pagada en dos cajas abiertas: una sola devolución saca de cada una lo que entró en ella, y las dos cuadran al centavo. */

afterAll(cerrarDb);

const AGUA = 5_899;
const TACOS = 17_201;
const CONSUMO = TACOS + 2 * AGUA;
const FONDO = 100_000;
const FONDO_BARRA = 50_000;
const GERENCIA = { autoriza: 'Gerente' } as const;

let s: Servicio;
let caja: string;
let barra: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
  ({ cajaId: caja } = await cajero().hace(abrirCaja, { fondoCentavos: FONDO }));
  ({ cajaId: barra } = await enLaBarra().hace(abrirCaja, { fondoCentavos: FONDO_BARRA }));
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const enLaBarra = () => s.como('Gerente', { aparato: 'barra' });
const ver = (cuentaId: string) => s.como('Gerente').hace(verVenta, { cuentaId });
const enCajas = async () => [await debeHaber(s, caja), await debeHaber(s, barra)];

type Pago = { metodo: 'efectivo' | 'tarjeta'; montoCentavos: number; propinaCentavos?: number };
/** Mesa 1, dos aguas y unos tacos: primero lo de la barra, y el resto en la caja. */
async function pagadaEnDos(allaPago: Pago, aqui: Omit<Pago, 'montoCentavos'>): Promise<VentaEntera> {
  const { id } = await atender(s, 1, [['Agua', 2], ['Tacos']]);
  await enLaBarra().hace(cobrar, { cuentaId: id, totalCentavos: CONSUMO, abono: true, pagos: [allaPago] });
  const resto = CONSUMO - allaPago.montoCentavos;
  await cajero().hace(cobrar, { cuentaId: id, totalCentavos: resto, pagos: [{ ...aqui, montoCentavos: resto }] });
  return ver(id);
}
type Pide = Partial<(typeof devolverVenta.entrada)['_input']>;
const pedir = (venta: VentaEntera, mas: Pide) => ({
  todo: false, renglones: [], propinaCentavos: 0, por: [], cajaId: caja, motivo: 'Salió mal',
  cuentaId: venta.cuenta.id, version: venta.version, ...mas,
});
const devolver = (venta: VentaEntera, mas: Pide, senas: OtrasSenas = GERENCIA) => cajero(senas).hace(devolverVenta, pedir(venta, mas));
const intenta = (venta: VentaEntera, mas: Pide, senas: OtrasSenas = GERENCIA) => cajero(senas).intenta(devolverVenta, pedir(venta, mas));
const pagoDe = (venta: VentaEntera, cajaId: string, metodo = 'efectivo') => {
  const suyo = venta.regresaPor.find((pago) => pago.cajaId === cajaId && pago.metodo === metodo);
  if (suyo === undefined) throw new Error('No hay ese pago.');
  return suyo;
};
/** Todo lo que queda de cada pago. */
const todoDe = (venta: VentaEntera) =>
  venta.regresaPor.map((pago) => ({ pagoId: pago.pagoId, centavos: pago.quedaCentavos + pago.propinaQuedaCentavos }));
const renglon = (venta: VentaEntera, nombre: string, cantidad = 1) => ({
  renglonId: venta.cuenta.renglones.find((uno) => uno.nombre === nombre)?.id ?? '', cantidad, seGuarda: false,
});

describe('todo de una vez', () => {
  it('cada caja regresa lo que entró en ella, con su propina', async () => {
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 10_000, propinaCentavos: 1_501 }, { metodo: 'efectivo', propinaCentavos: 2_333 });
    expect(await enCajas()).toEqual([FONDO + CONSUMO - 10_000 + 2_333, FONDO_BARRA + 11_501]);
    const { venta: queda, salio } = await devolver(venta, { todo: true, por: todoDe(venta) });
    expect(new Map(salio.map((uno) => [uno.deCaja, uno.centavos]))).toEqual(
      new Map(venta.cajas.map((una) => [una.nombre, una.id === caja ? CONSUMO - 10_000 + 2_333 : 11_501])),
    );
    expect(queda).toMatchObject({ cuenta: { estado: 'reembolsada' }, porDevolver: [], regresaPor: [] });
    expect(queda.historia.at(-1)).toMatchObject({ que: 'devolucion', centavos: CONSUMO + 3_834 });
    expect(queda.historia.at(-1)?.dice).toMatch(/^Completa/);
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA]);
  });

  it('si en la barra sólo queda propina, también sale, y la comida se pregunta', async () => {
    const queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
    await receta(s, 'Tacos', [[queso, '50']]);
    const hay = async () => llamado((await s.como('Gerente').hace(verInventario, {})).insumos, 'Queso Oaxaca').existencia;
    // Lo que se pagó en la barra eran las aguas: se devuelven ahí, y de ella queda la pura propina.
    const antes = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 2 * AGUA, propinaCentavos: 4_000 }, { metodo: 'efectivo' });
    await enLaBarra().hace(devolverVenta, pedir(antes, { cajaId: barra, renglones: [renglon(antes, 'Agua', 2)], seVenden: [] }));
    const venta = await ver(antes.cuenta.id);
    expect(pagoDe(venta, barra)).toMatchObject({ quedaCentavos: 0, propinaQuedaCentavos: 4_000 });
    for (const por of [todoDe(venta), []]) {
      const sinDecir = await intenta(venta, { todo: true, por, seVenden: [] });
      expect(sinDecir).toMatchObject({ ok: false, error: { mensaje: expect.stringContaining('Tacos') as string } });
    }
    const seVenden = [{ renglonId: renglon(venta, 'Tacos').renglonId, si: true }];
    const { venta: queda } = await devolver(venta, { todo: true, por: todoDe(venta), seVenden });
    expect(queda).toMatchObject({ cuenta: { estado: 'reembolsada' }, regresaPor: [] });
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA]);
    expect(await hay()).toBe('1000');
  });

  it('la app de antes no nombra los pagos: sale lo de una caja, y en la otra queda su propina por devolver', async () => {
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 10_000, propinaCentavos: 1_500 }, { metodo: 'efectivo' });
    const { venta: queda } = await devolver(venta, { todo: true });
    expect(queda.cuenta.estado).toBe('pagada');
    expect(queda.porDevolver).toHaveLength(2);
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA + 11_500]);
  });

  it('una en efectivo y otra con tarjeta: el efectivo sale de su cajón y lo otro se anota en la suya', async () => {
    const venta = await pagadaEnDos({ metodo: 'tarjeta', montoCentavos: 12_000, propinaCentavos: 800 }, { metodo: 'efectivo', propinaCentavos: 500 });
    const { salio } = await devolver(venta, { todo: true, por: todoDe(venta) });
    expect(salio).toEqual(
      expect.arrayContaining([
        { metodo: 'tarjeta', centavos: 12_800, deCaja: null },
        { metodo: 'efectivo', centavos: CONSUMO - 12_000 + 500, deCaja: venta.cajas.find((una) => una.id === caja)?.nombre },
      ]),
    );
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA]);
    const devuelto = async (id: string) =>
      (await cajaConCorte(s, id)).corte.formasDePago.filter((una) => una.devueltoCentavos > 0).map((una) => [una.metodo, una.devueltoCentavos]);
    expect(await devuelto(barra)).toEqual([['tarjeta', 12_800]]);
    expect(await devuelto(caja)).toEqual([['efectivo', CONSUMO - 12_000 + 500]]);
  });
});

describe('unas piezas y su propina', () => {
  it('las piezas salen de una y la propina de las dos, al centavo', async () => {
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 10_000, propinaCentavos: 1_501 }, { metodo: 'efectivo', propinaCentavos: 2_333 });
    const aqui = pagoDe(venta, caja);
    const alla = pagoDe(venta, barra);
    const por = [{ pagoId: aqui.pagoId, centavos: AGUA + 2_333 }, { pagoId: alla.pagoId, centavos: 1_501 }];
    const { venta: queda } = await devolver(venta, { renglones: [renglon(venta, 'Agua')], propinaCentavos: 3_834, por });
    expect(await enCajas()).toEqual([FONDO + CONSUMO - 10_000 - AGUA, FONDO_BARRA + 10_000]);
    expect(queda.cuenta.estado).toBe('pagada');
    expect(new Map(queda.regresaPor.map((pago) => [pago.cajaId, [pago.quedaCentavos, pago.propinaQuedaCentavos]]))).toEqual(
      new Map([[caja, [CONSUMO - 10_000 - AGUA, 0]], [barra, [10_000, 0]]]),
    );
    // Lo que falta sale después, y las dos vuelven a su fondo.
    await devolver(queda, { todo: true, por: todoDe(queda) });
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA]);
  });

  it('un platillo que no cabe en ninguna sale de las dos', async () => {
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 14_000 }, { metodo: 'efectivo' });
    const aqui = pagoDe(venta, caja);
    const por = [{ pagoId: aqui.pagoId, centavos: aqui.quedaCentavos }, { pagoId: pagoDe(venta, barra).pagoId, centavos: TACOS - aqui.quedaCentavos }];
    await devolver(venta, { renglones: [renglon(venta, 'Tacos')], por });
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA + 14_000 - (TACOS - aqui.quedaCentavos)]);
  });

  it('la propina que el equipo ya tiene no se vuelve a deber en ninguna', async () => {
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 10_000, propinaCentavos: 1_500 }, { metodo: 'efectivo', propinaCentavos: 2_000 });
    await enLaBarra().hace(entregarPropinas, { cajaId: barra, entregas: [{ a: s.empleo('Mesera'), centavos: 3_500 }] });
    const lista = await ver(venta.cuenta.id);
    await devolver(lista, { todo: true, por: todoDe(lista) });
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA - 3_500]);
    const porEntregar = [await cajaConCorte(s, caja), await cajaConCorte(s, barra)].map((una) => una.propinaPorEntregarCentavos);
    expect(porEntregar).toEqual([0, 0]);
  });
});

describe('lo que no cuadra no mueve nada', () => {
  const ENTRO = { metodo: 'efectivo', montoCentavos: 10_000, propinaCentavos: 1_500 } as const;

  it('sin nombrar los pagos de la barra, de ella no sale nada', async () => {
    const venta = await pagadaEnDos(ENTRO, { metodo: 'efectivo' });
    const antes = await enCajas();
    expect(await intenta(venta, { propinaCentavos: 1_500 })).toMatchObject(regla('CAJA_SIN_ELEGIR'));
    expect(await enCajas()).toEqual(antes);
  });

  it('de cada pago no sale más de lo que entró', async () => {
    const venta = await pagadaEnDos(ENTRO, { metodo: 'efectivo' });
    const [uno, otro] = [pagoDe(venta, caja), pagoDe(venta, barra)];
    const por = [{ pagoId: uno.pagoId, centavos: uno.quedaCentavos - 1 }, { pagoId: otro.pagoId, centavos: 11_501 }];
    expect(await intenta(venta, { todo: true, por })).toMatchObject({ ok: false });
    expect(await enCajas()).toEqual([FONDO + CONSUMO - 10_000, FONDO_BARRA + 11_500]);
  });

  it('si en la barra ya no hay billetes que alcancen, tampoco sale lo de la caja', async () => {
    const venta = await pagadaEnDos({ ...ENTRO, propinaCentavos: 0 }, { metodo: 'efectivo' });
    await enLaBarra().hace(moverCaja, { tipo: 'retiro', montoCentavos: FONDO_BARRA + 9_000, motivo: 'Al banco' });
    expect(await intenta(venta, { todo: true, por: todoDe(venta) })).toMatchObject(regla('EFECTIVO_INSUFICIENTE'));
    expect(await enCajas()).toEqual([FONDO + CONSUMO - 10_000, 1_000]);
    expect((await ver(venta.cuenta.id)).version).toBe(venta.version);
  });

  it('sin el PIN de gerencia no sale de ninguna', async () => {
    const venta = await pagadaEnDos(ENTRO, { metodo: 'efectivo' });
    const antes = await enCajas();
    expect(await intenta(venta, { todo: true, por: todoDe(venta) }, {})).toMatchObject({ ok: false });
    expect(await enCajas()).toEqual(antes);
  });

  it('el mismo toque dos veces sale una sola vez', async () => {
    const venta = await pagadaEnDos(ENTRO, { metodo: 'efectivo' });
    const senas = { ...GERENCIA, clave: randomUUID() };
    const pide = { todo: true, por: todoDe(venta) };
    await Promise.all([devolver(venta, pide, senas), devolver(venta, pide, senas)]);
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA]);
  });

  it('dos que sacan de las mismas cajas no se quedan esperando', async () => {
    const una = await pagadaEnDos(ENTRO, { metodo: 'efectivo' });
    const { id } = await atender(s, 2, [['Agua', 2], ['Tacos']]);
    await cajero().hace(cobrar, { cuentaId: id, totalCentavos: CONSUMO, abono: true, pagos: [{ metodo: 'efectivo', montoCentavos: 5_000 }] });
    await enLaBarra().hace(cobrar, { cuentaId: id, totalCentavos: CONSUMO - 5_000, pagos: [{ metodo: 'efectivo', montoCentavos: CONSUMO - 5_000 }] });
    const segunda = await ver(id);
    const todas = await Promise.all([
      intenta(una, { todo: true, por: todoDe(una) }),
      enLaBarra().intenta(devolverVenta, pedir(segunda, { cajaId: barra, todo: true, por: todoDe(segunda) })),
    ]);
    expect(todas).toMatchObject([{ ok: true }, { ok: true }]);
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA]);
  });
});

describe('después', () => {
  it('deshacerla regresa a cada caja lo suyo', async () => {
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 10_000, propinaCentavos: 1_501 }, { metodo: 'efectivo', propinaCentavos: 2_333 });
    const antes = await enCajas();
    const { operacionId } = await devolver(venta, { todo: true, por: todoDe(venta) });
    await cajero(GERENCIA).hace(deshacerOperacion, { operacionId });
    expect(await enCajas()).toEqual(antes);
    const otra = await ver(venta.cuenta.id);
    expect(otra.cuenta.estado).toBe('pagada');
    expect(otra.regresaPor).toEqual(venta.regresaPor);
  });

  it('si una de las dos ya hizo su corte, ya no se deshace', async () => {
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 10_000 }, { metodo: 'efectivo' });
    const { operacionId } = await devolver(venta, { todo: true, por: todoDe(venta) });
    await s.como('Gerente').hace(cerrarCaja, { cajaId: barra, contadoCentavos: FONDO_BARRA, fondoDeMananaCentavos: 0 });
    expect(await cajero(GERENCIA).intenta(deshacerOperacion, { operacionId })).toMatchObject({ ok: false });
    expect(await debeHaber(s, caja)).toBe(FONDO);
  });

  it('lo de una caja que ya hizo su corte sale de la de hoy, y su corte no cambia', async () => {
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 10_000 }, { metodo: 'efectivo' });
    await s.como('Gerente').hace(cerrarCaja, { cajaId: barra, contadoCentavos: FONDO_BARRA + 10_000, fondoDeMananaCentavos: 0 });
    await devolver(venta, { todo: true, por: todoDe(venta) });
    expect(await debeHaber(s, caja)).toBe(FONDO - 10_000);
    expect(await debeHaber(s, barra)).toBe(FONDO_BARRA + 10_000);
  });

  it('en lo que se hizo sale en las dos cajas, con lo de cada una', async () => {
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 10_000 }, { metodo: 'efectivo' });
    await devolver(venta, { todo: true, por: todoDe(venta) });
    for (const id of [caja, barra]) {
      const vistos = await s.como('Dueña').hace(verRegistros, { hilo: { tipo: 'caja', id } });
      const suya = 'igual' in vistos ? undefined : vistos.hechos.find(({ que }) => que === 'devolucion');
      expect(suya?.detalle).toContain('$100.00 de ');
      expect(suya?.centavos).toBe(-CONSUMO);
    }
  });

  it('con los billetes anotados y efectivo de dos cajones, no se adivina de cuál fueron', async () => {
    await s.como('Dueña').hace(fijarAjustesDeVenta, { anotarBilletes: true });
    const venta = await pagadaEnDos({ metodo: 'efectivo', montoCentavos: 10_000 }, { metodo: 'efectivo' });
    // $290 por $289.99: suman bien, y aun así no.
    const salen = [[20_000, 1], [5_000, 1], [2_000, 2]].map(([denominacionCentavos = 0, cuantas = 0]) => ({ denominacionCentavos, piezas: cuantas }));
    const billetes = { entran: [], salen };
    const no = await intenta(venta, { todo: true, por: todoDe(venta), billetes });
    expect(no).toMatchObject({ ok: false, error: { mensaje: expect.stringContaining('dos cajas') as string } });
    await devolver(venta, { todo: true, por: todoDe(venta) });
    expect(await enCajas()).toEqual([FONDO, FONDO_BARRA]);
  });
});
