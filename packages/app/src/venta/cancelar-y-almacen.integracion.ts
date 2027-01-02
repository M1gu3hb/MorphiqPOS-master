import { randomUUID } from 'node:crypto';

import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { verMovimientos } from '../inventario/movimientos.ts';
import { verInventario } from '../inventario/ver.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { verRegistros } from '../registros/ver-registros.ts';
import { devolverVenta } from '../ventas/devolver.ts';
import { verVenta } from '../ventas/ver-venta.ts';
import { cancelarCobro } from './cancelar-cobro.ts';
import { cobrar } from './cobrar.ts';
import { ponerCortesia } from './cortesia.ts';
import { devolverPago } from './devolver-pago.ts';
import { verCuenta } from './ver-cuenta.ts';

/** Cancelar una cuenta ya pagada: la comida deja de venderse, y de lo que salió del almacén se pregunta. Si se vuelve a cobrar, no. */

afterAll(cerrarDb);

const AGUA = 5_899;
const TACOS = 17_201;
const SOPA = 9_633;
const FONDO = 100_000;
const GERENCIA = { autoriza: 'Gerente' } as const;
const MOTIVO = 'Se arrepintió';

let s: Servicio;
let botella: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: FONDO });
  const queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
  botella = await insumo(s, 'Agua de medio litro', { unidad: 'pieza', hay: '24', costoCentavos: 12_000 });
  await receta(s, 'Tacos', [[queso, '50']]);
  await receta(s, 'Agua', [[botella, '1']]);
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const gerente = () => s.como('Gerente');
const hay = async (nombre: string) => llamado((await gerente().hace(verInventario, {})).insumos, nombre).existencia;
const losDos = async () => [await hay('Queso Oaxaca'), await hay('Agua de medio litro')];
const cuentaDe = (cuentaId: string) => cajero().hace(verCuenta, { cuentaId });
const pagar = (cuentaId: string, totalCentavos: number, mas: object = {}) =>
  cajero().hace(cobrar, { cuentaId, totalCentavos, pagos: [{ metodo: 'efectivo', montoCentavos: totalCentavos }], ...mas });
/** Una bolsa pagada: dos aguas, tres tacos y una sopa, que no lleva receta. */
async function bolsa(): Promise<string> {
  const { id } = await cajero().hace(abrirParaLlevar, { nombre: 'Ana' });
  const renglones = [['Agua', 2], ['Tacos', 3], ['Sopa', 1]] as const;
  await cajero().hace(guardarRenglones, {
    cuentaId: id,
    agregar: renglones.map(([nombre, cantidad]) => ({ productoId: s.platillo(nombre), cantidad })),
  });
  await cajero().hace(enviarACocina, { cuentaId: id });
  await pagar(id, 2 * AGUA + 3 * TACOS + SOPA);
  return id;
}
const suyo = async (cuentaId: string, nombre: string) => {
  const renglon = (await cuentaDe(cuentaId)).renglones.find((uno) => uno.nombre === nombre);
  if (renglon === undefined) throw new Error(`No hay ${nombre}.`);
  return renglon.id;
};
const digo = async (cuentaId: string, cuales: Readonly<Record<string, boolean>>) =>
  Promise.all(Object.entries(cuales).map(async ([nombre, si]) => ({ renglonId: await suyo(cuentaId, nombre), si })));
const cancelar = (cuentaId: string, mas: object = {}, senas: OtrasSenas = GERENCIA) =>
  cajero(senas).hace(cancelarCobro, { cuentaId, motivo: MOTIVO, ...mas });
/** Lo último de su historia en Ventas. */
const loUltimo = async (cuentaId: string) => (await gerente().hace(verVenta, { cuentaId })).historia.at(-1)?.dice;
const intenta = (cuentaId: string, mas: object = {}) => cajero(GERENCIA).intenta(cancelarCobro, { cuentaId, motivo: MOTIVO, ...mas });

describe('una bolsa ya pagada', () => {
  it('la cuenta dice de cuáles se pregunta: sólo de lo que salió del almacén', async () => {
    const { renglones } = await cuentaDe(await bolsa());
    expect(renglones.map((uno) => [uno.nombre, uno.delAlmacen])).toEqual([['Agua', 2], ['Tacos', 3], ['Sopa', 0]]);
  });

  it('lo que se puede volver a vender regresa al costo con que salió, y lo demás se pierde', async () => {
    const id = await bolsa();
    expect(await losDos()).toEqual(['850', '22']);
    const { cuenta } = await cancelar(id, { seVenden: await digo(id, { Agua: true, Tacos: false }) });
    expect(cuenta.estado).toBe('reembolsada');
    expect(cuenta.renglones.map((uno) => uno.delAlmacen)).toEqual([0, 0, 0]);
    expect(await losDos()).toEqual(['850', '24']);
    expect(await noCuadra(s)).toEqual([]);
    expect(await debeHaber(s)).toBe(FONDO);
    const { movimientos } = await gerente().hace(verMovimientos, { insumoId: botella });
    expect(movimientos[0]).toMatchObject({ tipo: 'devolucion', cantidad: '2', quedo: '24', valorCentavos: 1_000, de: { tipo: 'cuenta', id } });
    const vistos = await gerente().hace(verRegistros, {});
    const dicho = 'igual' in vistos ? undefined : vistos.hechos.find(({ que }) => que === 'cobro_cancelado');
    expect(dicho?.detalle).toMatch(/Volvió al almacén: 2.*Agua/);
    // En Ventas se lee lo mismo.
    expect(await loUltimo(id)).toBe(`${MOTIVO}. Volvió al almacén: 2 Agua`);
  });

  it('si falta decir uno no se cancela nada, y se dice de cuál', async () => {
    const id = await bolsa();
    const no = await intenta(id, { seVenden: await digo(id, { Agua: true }) });
    expect(no).toMatchObject({ ok: false, error: { mensaje: expect.stringContaining('Tacos') as string } });
    expect((await cuentaDe(id)).estado).toBe('pagada');
    expect(await losDos()).toEqual(['850', '22']);
    expect(await debeHaber(s)).toBe(FONDO + 2 * AGUA + 3 * TACOS + SOPA);
  });

  it('la app de antes no lo manda: se cancela como siempre, sin mover el almacén', async () => {
    const id = await bolsa();
    expect((await cancelar(id)).cuenta.estado).toBe('reembolsada');
    expect(await losDos()).toEqual(['850', '22']);
    expect(await loUltimo(id)).toBe(MOTIVO);
  });

  it('dos veces, o el mismo toque repetido, regresa una sola', async () => {
    const id = await bolsa();
    const seVenden = await digo(id, { Agua: true, Tacos: true });
    const senas = { ...GERENCIA, clave: randomUUID() };
    await Promise.all([cancelar(id, { seVenden }, senas), cancelar(id, { seVenden }, senas)]);
    await cancelar(id, { seVenden });
    expect(await losDos()).toEqual(['1000', '24']);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('dos respuestas para lo mismo no valen', async () => {
    const id = await bolsa();
    const [agua] = await digo(id, { Agua: true });
    expect(await intenta(id, { seVenden: [agua, { ...agua, si: false }] })).toMatchObject({ ok: false });
  });

  it('lo que se invitó también salió del almacén: se pregunta igual', async () => {
    const { id } = await atender(s, 1, [['Agua'], ['Tacos']]);
    await s.como('Mesera', GERENCIA).hace(ponerCortesia, { cuentaId: id, lineaId: await suyo(id, 'Agua'), cortesia: { motivo: 'Tardó mucho' } });
    await pagar(id, TACOS);
    expect(await intenta(id, { seVenden: await digo(id, { Tacos: false }) })).toMatchObject({
      ok: false, error: { mensaje: expect.stringContaining('Agua') as string },
    });
    await cancelar(id, { seVenden: await digo(id, { Tacos: false, Agua: true }) });
    expect(await losDos()).toEqual(['950', '24']);
    expect(await loUltimo(id)).toBe(`${MOTIVO}. Volvió al almacén: Agua`);
  });

  it('la de $0, toda invitada, no devuelve dinero; su historia dice quién la canceló y qué volvió', async () => {
    const { id, renglones } = await atender(s, 1, [['Agua', 2]]);
    await gerente().hace(ponerCortesia, { cuentaId: id, lineaId: renglones[0]?.id ?? '', cortesia: { motivo: 'Tardó mucho' } });
    await cajero().hace(cobrar, { cuentaId: id, totalCentavos: 0, pagos: [] });
    const seVenden = await digo(id, { Agua: true });
    await cancelar(id, { seVenden });
    // Otro toque no hace nada más, ni se cuenta otra vez.
    await cancelar(id, { seVenden });
    expect([await hay('Agua de medio litro'), await debeHaber(s)]).toEqual(['24', FONDO]);
    const { historia } = await gerente().hace(verVenta, { cuentaId: id });
    expect(historia).toMatchObject([{
      que: 'devolucion', dice: `${MOTIVO}. Volvió al almacén: 2 Agua`, centavos: 0, operacionId: null, deshacer: null, enLaTerminal: null,
    }]);
    const [{ quien, autorizo } = { quien: null, autorizo: null }] = historia;
    expect(quien).not.toBeNull();
    expect(autorizo).not.toBeNull();
    expect(quien).not.toBe(autorizo);
  });

  it('de lo que ya se había devuelto no se vuelve a preguntar', async () => {
    const id = await bolsa();
    const { version } = await gerente().hace(verVenta, { cuentaId: id });
    const renglonId = await suyo(id, 'Agua');
    await cajero(GERENCIA).hace(devolverVenta, {
      cuentaId: id, version, todo: false, propinaCentavos: 0, por: [], cajaId: null, motivo: MOTIVO,
      renglones: [{ renglonId, cantidad: 1, seGuarda: false }], seVenden: [{ renglonId, si: true }],
    });
    expect((await cuentaDe(id)).renglones.map((uno) => uno.delAlmacen)).toEqual([1, 3, 0]);
    await cancelar(id, { seVenden: await digo(id, { Agua: true, Tacos: true }) });
    expect(await losDos()).toEqual(['1000', '24']);
    expect(await noCuadra(s)).toEqual([]);
  });
});

describe('si la cuenta se vuelve a cobrar no se pregunta', () => {
  it('cancelar lo que ya había pagado una mesa abierta deja la comida vendida', async () => {
    const { id } = await atender(s, 1, [['Agua', 2]]);
    await pagar(id, 2 * AGUA, { abono: true, pagos: [{ metodo: 'efectivo', montoCentavos: 1_000 }] });
    const { cuenta } = await cancelar(id, { seVenden: [] });
    expect(cuenta).toMatchObject({ estado: 'cuenta_solicitada', faltaCentavos: 2 * AGUA });
    expect(await hay('Agua de medio litro')).toBe('22');
  });

  it('quitar un solo pago tampoco mueve el almacén', async () => {
    const { id } = await atender(s, 1, [['Agua', 2]]);
    await pagar(id, 2 * AGUA, { abono: true, pagos: [{ metodo: 'efectivo', montoCentavos: 1_000 }] });
    const [pago] = (await cuentaDe(id)).pagos;
    await cajero().hace(devolverPago, { cuentaId: id, pagoId: pago?.id ?? '' });
    expect(await hay('Agua de medio litro')).toBe('22');
    expect(await debeHaber(s)).toBe(FONDO);
  });
});

describe('con dos cajas abiertas', () => {
  const barra = () => s.como('Gerente', { aparato: 'barra' });
  async function enDos() {
    await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
    await barra().hace(abrirCaja, { fondoCentavos: 1_000 });
    const { id } = await atender(s, 1, [['Agua', 2]]);
    await barra().hace(cobrar, { cuentaId: id, totalCentavos: 2 * AGUA, abono: true, pagos: [{ metodo: 'efectivo', montoCentavos: 1_000 }] });
    return id;
  }

  it('cada pago dice en qué caja entró, y de ella se regresa', async () => {
    const id = await enDos();
    const [pago] = (await cuentaDe(id)).pagos;
    expect(pago).toMatchObject({ caja: { id: expect.any(String) as string, nombre: expect.any(String) as string }, sePuedeQuitar: 'permiso' });
    const pide = { cuentaId: id, pagoId: pago?.id ?? '', motivo: MOTIVO };
    expect(await cajero(GERENCIA).intenta(devolverPago, pide)).toMatchObject(regla('CAJA_SIN_ELEGIR'));
    const queda = await cajero(GERENCIA).hace(devolverPago, { ...pide, cajaId: pago?.caja?.id });
    expect(queda).toMatchObject({ estado: 'cuenta_solicitada', faltaCentavos: 2 * AGUA });
    expect([await debeHaber(s), await debeHaber(s, pago?.caja?.id)]).toEqual([FONDO, 1_000]);
  });

  it('la comida se pregunta con lo último, no antes', async () => {
    const id = await enDos();
    await pagar(id, 2 * AGUA - 1_000);
    const primero = await cancelar(id, { seVenden: [] });
    expect(primero.cuenta.estado).toBe('pagada');
    expect(primero.cuenta.renglones[0]?.delAlmacen).toBe(2);
    const cajaId = primero.enOtrasCajas[0]?.cajaId;
    expect(await intenta(id, { cajaId, seVenden: [] })).toMatchObject({ ok: false });
    await cancelar(id, { cajaId, seVenden: await digo(id, { Agua: true }) });
    expect(await hay('Agua de medio litro')).toBe('24');
    // La historia lo dice una vez: en la que acabó la cuenta.
    const { historia } = await gerente().hace(verVenta, { cuentaId: id });
    expect(historia.filter(({ que }) => que === 'devolucion').map(({ dice }) => dice)).toEqual([MOTIVO, `${MOTIVO}. Volvió al almacén: 2 Agua`]);
    expect([await debeHaber(s), await debeHaber(s, cajaId)]).toEqual([FONDO, 1_000]);
  });
});
