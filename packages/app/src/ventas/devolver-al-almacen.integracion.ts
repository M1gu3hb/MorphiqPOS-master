import { randomUUID } from 'node:crypto';

import type { VentaEntera } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { guardarPlatillo } from '../carta/platillos.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { anotarConteo } from '../inventario/contar.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { registrarEntrada } from '../inventario/mermar.ts';
import { verMovimientos } from '../inventario/movimientos.ts';
import { unirInsumos } from '../inventario/unir.ts';
import { verInventario } from '../inventario/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { corregirPago } from './corregir.ts';
import { devolverVenta } from './devolver.ts';
import { verVenta } from './ver-venta.ts';

/** Al devolver un platillo que salió del almacén se dice si se puede volver a vender: con «Sí» regresa, con «No» se perdió. */

afterAll(cerrarDb);

const AGUA = 5_899;
const TACOS = 17_201;
const SOPA = 9_633;
const GERENCIA = { autoriza: 'Gerente' } as const;

let s: Servicio;
let queso: string;
let botella: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: 500_000 });
  queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
  botella = await insumo(s, 'Agua de medio litro', { unidad: 'pieza', hay: '24', costoCentavos: 12_000 });
  await receta(s, 'Tacos', [[queso, '50']]);
  await receta(s, 'Agua', [[botella, '1']]);
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const gerente = () => s.como('Gerente');
const ver = (cuentaId: string) => gerente().hace(verVenta, { cuentaId });
const hay = async (nombre = 'Queso Oaxaca') =>
  llamado((await gerente().hace(verInventario, {})).insumos, nombre).existencia;

async function cobrada(cuentaId: string, totalCentavos: number, aparato: 'caja' | 'barra' = 'caja'): Promise<VentaEntera> {
  const pagos = [{ metodo: 'efectivo' as const, montoCentavos: totalCentavos }];
  await s.como('Gerente', { aparato }).hace(cobrar, { cuentaId, totalCentavos, pagos });
  return ver(cuentaId);
}
/** Mesa 1: dos aguas y tres tacos. */
const vendida = async () =>
  cobrada((await atender(s, 1, [['Agua', 2], ['Tacos', 3]])).id, 2 * AGUA + 3 * TACOS);

const renglonDe = ({ cuenta }: VentaEntera, nombre: string): string => {
  const suyo = cuenta.renglones.find((uno) => uno.nombre === nombre);
  if (suyo === undefined) throw new Error(`No hay ${nombre}.`);
  return suyo.id;
};
type Cual = readonly [nombre: string, cantidad: number, seVende?: boolean];
type Pide = Partial<(typeof devolverVenta.entrada)['_input']>;
const pedir = (venta: VentaEntera, cuales: readonly Cual[], mas: Pide = {}) => ({
  todo: false, propinaCentavos: 0, por: [], cajaId: null, motivo: 'Salió mal',
  cuentaId: venta.cuenta.id,
  version: venta.version,
  renglones: cuales.map(([nombre, cantidad]) => ({ renglonId: renglonDe(venta, nombre), cantidad, seGuarda: false })),
  seVenden: cuales.flatMap(([nombre, , si]) => (si === undefined ? [] : [{ renglonId: renglonDe(venta, nombre), si }])),
  ...mas,
});
const devolver = (venta: VentaEntera, cuales: readonly Cual[], mas: Pide = {}, senas: OtrasSenas = {}) =>
  cajero({ ...GERENCIA, ...senas }).hace(devolverVenta, pedir(venta, cuales, mas));
const intenta = (venta: VentaEntera, cuales: readonly Cual[], mas: Pide = {}) =>
  cajero(GERENCIA).intenta(devolverVenta, pedir(venta, cuales, mas));
const deshacer = (operacionId: string) => cajero(GERENCIA).hace(deshacerOperacion, { operacionId });
const regresos = async () => {
  const { rows } = await sql<{ insumo: string; tipo: string; cantidad: string; costo: number | null; renglon: string; nota: string | null }>`
    select i.nombre as insumo, m.tipo, trim_scale(m.cantidad)::text as cantidad, m.costo_exacto_dmc::float8 as costo,
           m.renglon_id as renglon, m.nota
      from movimientos_stock m join insumos i on i.id = m.insumo_id join operaciones o on o.id = m.operacion_id
     where m.organizacion_id = ${s.negocio.organizacionId} and o.tipo = 'devolucion'
     order by m.created_at, i.nombre`.execute(obtenerDb());
  return rows;
};

describe('preguntar si se puede volver a vender', () => {
  it('sólo pregunta por lo que salió del almacén', async () => {
    const { id } = await atender(s, 1, [['Agua'], ['Sopa'], ['Tacos']]);
    const venta = await cobrada(id, AGUA + SOPA + TACOS);
    expect(venta.porDevolver.map((uno) => uno.pregunta)).toEqual([true, false, true]);
    await devolver(venta, [['Sopa', 1]]);
    expect(await regresos()).toEqual([]);
  });

  it('si falta decirlo no se devuelve nada, y se dice de cuál', async () => {
    const venta = await vendida();
    const no = await intenta(venta, [['Agua', 1, true], ['Tacos', 1]]);
    expect(no).toMatchObject({ ok: false, error: { mensaje: expect.stringContaining('Tacos') as string } });
    expect(await intenta(venta, [], { todo: true })).toMatchObject({ ok: false });
    expect((await ver(venta.cuenta.id)).version).toBe(venta.version);
    expect([await hay(), await hay('Agua de medio litro')]).toEqual(['850', '22']);
  });

  it('la app de antes no lo manda: se devuelve como siempre, sin mover el almacén', async () => {
    const venta = await vendida();
    const { seVenden: _, ...deAntes } = pedir(venta, [['Agua', 1]]);
    await cajero(GERENCIA).hace(devolverVenta, { ...deAntes, renglones: deAntes.renglones.map((uno) => ({ ...uno, seGuarda: true })) });
    expect(await hay('Agua de medio litro')).toBe('22');
    expect(await regresos()).toEqual([]);
  });

  it('dos respuestas para lo mismo no valen', async () => {
    const venta = await vendida();
    const renglonId = renglonDe(venta, 'Agua');
    const seVenden = [{ renglonId, si: true }, { renglonId, si: false }];
    expect(await intenta(venta, [['Agua', 1]], { seVenden })).toMatchObject({ ok: false });
  });
});

describe('con «Sí» vuelve al almacén, con «No» no', () => {
  it('cada renglón por su cuenta, y queda en el movimiento, en la auditoría y en la historia', async () => {
    const venta = await vendida();
    const hecha = await devolver(venta, [['Agua', 1, true], ['Tacos', 2, false]]);
    expect([await hay('Agua de medio litro'), await hay()]).toEqual(['23', '850']);
    expect(await regresos()).toEqual([
      { insumo: 'Agua de medio litro', tipo: 'devolucion', cantidad: '1', costo: 5_000_000, renglon: renglonDe(venta, 'Agua'), nota: 'Se puede volver a vender' },
    ]);
    const { payload } = await obtenerDb()
      .selectFrom('auditoria').select('payload')
      .where('accion', '=', 'ventas.devolver').where('entidad_id', '=', venta.cuenta.id)
      .executeTakeFirstOrThrow();
    expect(payload).toMatchObject({ platillos: [{ nombre: 'Agua', seVende: true }, { nombre: 'Tacos', seVende: false }] });
    expect(hecha.venta.historia.at(-1)?.dice).toBe('Agua, 2 Tacos. Salió mal. Volvió al almacén: Agua');
    const { regresa_al_inventario: regresa } = await obtenerDb()
      .selectFrom('devoluciones').select('regresa_al_inventario').where('orden_id', '=', venta.cuenta.id).executeTakeFirstOrThrow();
    expect(regresa).toBe(true);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('todo junto también pregunta por cada uno', async () => {
    const venta = await vendida();
    const seVenden = [{ renglonId: renglonDe(venta, 'Agua'), si: true }, { renglonId: renglonDe(venta, 'Tacos'), si: true }];
    await devolver(venta, [], { todo: true, seVenden });
    expect([await hay('Agua de medio litro'), await hay()]).toEqual(['24', '1000']);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('en partes suma justo lo que había salido, sin repetir', async () => {
    await receta(s, 'Sopa', [[queso, '33.3333']]);
    const { id } = await atender(s, 1, [['Sopa', 3]]);
    let venta = await cobrada(id, 3 * SOPA);
    const salio = 1000 - Number(await hay());
    for (const cantidad of [0.7, 1.15, 1.15]) ({ venta } = await devolver(venta, [['Sopa', cantidad, true]]));
    expect((await regresos()).reduce((suma, uno) => suma + Number(uno.cantidad), 0)).toBeCloseTo(salio, 4);
    expect(await hay()).toBe('1000');
    expect(await intenta(venta, [['Sopa', 1, true]])).toMatchObject({ ok: false });
    expect(await noCuadra(s)).toEqual([]);
  });

  it('de lo que se dijo que no, después sólo vuelve lo que falta', async () => {
    let venta = await vendida();
    ({ venta } = await devolver(venta, [['Tacos', 1, false]]));
    ({ venta } = await devolver(venta, [['Tacos', 2, true]]));
    expect(await hay()).toBe('950');
  });

  it('el mismo toque repetido regresa una sola vez', async () => {
    const venta = await vendida();
    const clave = randomUUID();
    await devolver(venta, [['Agua', 2, true]], {}, { clave });
    await devolver(venta, [['Agua', 2, true]], {}, { clave });
    expect(await hay('Agua de medio litro')).toBe('24');
  });

  it('por peso vuelve la parte que se devuelve', async () => {
    const id = s.platillo('Arrachera');
    const { version } = await gerente().hace(verFichaDePlatillo, { id });
    const vende = { tipo: 'peso' as const, unidad: 'g' as const, minimo: '100', sugeridas: [] };
    await gerente().hace(guardarPlatillo, { id, version, cambio: { vende, precioCentavos: 42_000 } });
    await receta(s, 'Arrachera', [[queso, '200']]);
    const mesera = s.como('Mesera');
    const { cuentaId } = await mesera.hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    const agregar = [{ productoId: id, cantidad: 1, peso: 350, opciones: [s.opcion('Término · Medio')] }];
    await mesera.hace(guardarRenglones, { cuentaId, agregar });
    await mesera.hace(enviarACocina, { cuentaId });
    let venta = await cobrada(cuentaId, 14_700);
    expect(await hay()).toBe('930');
    ({ venta } = await devolver(venta, [['Arrachera', 0.5, true]]));
    expect(await hay()).toBe('965');
    await devolver(venta, [['Arrachera', 0.5, true]]);
    expect(await hay()).toBe('1000');
  });

  it('lo que se canceló antes ya había vuelto: sólo cuenta lo que se cobró', async () => {
    const { id, renglones } = await atender(s, 1, [['Tacos', 3]]);
    await gerente().hace(cancelarRenglon, { cuentaId: id, lineaId: renglones[0]?.id ?? '', motivo: 'Se arrepintió', piezas: 1 });
    expect(await hay()).toBe('900');
    const venta = await cobrada(id, 2 * TACOS);
    await devolver(venta, [], { todo: true, seVenden: [{ renglonId: renglonDe(venta, 'Tacos'), si: true }] });
    expect(await hay()).toBe('1000');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('vuelve al costo con que salió, aunque ahora cueste otra cosa', async () => {
    const venta = await vendida();
    await gerente().hace(registrarEntrada, {
      insumoId: queso, cantidad: '1000', costoCentavos: 90_000, nota: null, hechoEn: new Date().toISOString(),
    });
    const { operacionId } = await devolver(venta, [['Tacos', 1, true]]);
    await deshacer(operacionId);
    expect((await regresos()).map((uno) => [uno.cantidad, uno.costo])).toEqual([['50', 180_000], ['-50', 180_000]]);
  });

  it('si no se sabía lo que costaba, tampoco al volver', async () => {
    const pan = await insumo(s, 'Pan', { unidad: 'pieza', hay: '10' });
    await receta(s, 'Sopa', [[pan, '1']]);
    const { id } = await atender(s, 1, [['Sopa']]);
    const venta = await cobrada(id, SOPA);
    await gerente().hace(registrarEntrada, {
      insumoId: pan, cantidad: '10', costoCentavos: 5_000, nota: null, hechoEn: new Date().toISOString(),
    });
    await devolver(venta, [['Sopa', 1, true]]);
    // En el movimiento, un costo en cero es que no se sabe; en pantalla no se inventa cuánto vale.
    expect(await regresos()).toMatchObject([{ insumo: 'Pan', cantidad: '1', costo: 0 }]);
    const { movimientos } = await gerente().hace(verMovimientos, { insumoId: pan });
    expect(movimientos.find((uno) => uno.tipo === 'devolucion')).toMatchObject({ cantidad: '1', valorCentavos: null });
  });

  it('si ese insumo ya se unió a otro, vuelve al que se quedó', async () => {
    const venta = await vendida();
    const quesillo = await insumo(s, 'Quesillo', { hay: '500' });
    await gerente().hace(unirInsumos, { seQueda: quesillo, seVa: queso });
    expect(await hay('Quesillo')).toBe('1350');
    const { operacionId } = await devolver(venta, [['Tacos', 3, true]]);
    expect(await hay('Quesillo')).toBe('1500');
    await deshacer(operacionId);
    expect(await hay('Quesillo')).toBe('1350');
    expect(await noCuadra(s)).toEqual([]);
  });
});

describe('deshacer y corregir', () => {
  it('se deshace y sale otra vez; se vuelve a devolver y vuelve otra vez', async () => {
    const venta = await vendida();
    const { operacionId } = await devolver(venta, [['Agua', 2, true], ['Tacos', 1, false]]);
    expect(await hay('Agua de medio litro')).toBe('24');
    await deshacer(operacionId);
    expect([await hay('Agua de medio litro'), await hay()]).toEqual(['22', '850']);
    await devolver(await ver(venta.cuenta.id), [['Agua', 2, true]]);
    expect(await hay('Agua de medio litro')).toBe('24');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('si después se contó, deshacerla no cambia lo contado', async () => {
    const venta = await vendida();
    const { operacionId } = await devolver(venta, [['Agua', 2, true]]);
    await gerente().hace(anotarConteo, {
      insumoId: botella, partes: [{ presentacionId: null, cuantas: '20' }], hechoEn: new Date().toISOString(),
    });
    await deshacer(operacionId);
    expect(await hay('Agua de medio litro')).toBe('20');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('corregir cómo se pagó no mueve el almacén', async () => {
    const venta = await vendida();
    const [pago] = venta.regresaPor;
    await cajero(GERENCIA).hace(corregirPago, {
      cuentaId: venta.cuenta.id, version: venta.version, pagoId: pago?.pagoId ?? '', metodo: 'tarjeta', propinaCentavos: 0,
    });
    const corregida = await ver(venta.cuenta.id);
    await devolver(corregida, [['Agua', 1, true]]);
    expect(await hay('Agua de medio litro')).toBe('23');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('en el almacén se ve de qué fue, y también cuando se deshace', async () => {
    const venta = await vendida();
    const { operacionId } = await devolver(venta, [['Agua', 1, true]]);
    const historia = async () => (await gerente().hace(verMovimientos, { insumoId: botella })).movimientos;
    expect((await historia())[0]).toMatchObject({
      operacionId, tipo: 'devolucion', cantidad: '1', quedo: '23', valorCentavos: 500, deshecho: false,
      de: { texto: 'Mesa 1', tipo: 'cuenta', id: venta.cuenta.id },
    });
    await deshacer(operacionId);
    expect((await historia()).slice(0, 2)).toMatchObject([
      { tipo: 'deshecho', cantidad: '-1', quedo: '22', de: { texto: 'Mesa 1', tipo: 'cuenta' } },
      { tipo: 'devolucion', deshecho: true },
    ]);
  });
});

it('pagada en dos cajas: los platillos se preguntan con lo último, no antes', async () => {
  await obtenerDb().updateTable('sucursales').set({ cajas_simultaneas: 2 }).where('id', '=', s.negocio.sucursalId).execute();
  await s.como('Gerente', { aparato: 'barra' }).hace(abrirCaja, { fondoCentavos: 1_000 });
  const { id } = await atender(s, 1, [['Agua', 2]]);
  const enLaBarra = s.como('Gerente', { aparato: 'barra' });
  const pagar = (centavos: number) => [{ metodo: 'efectivo' as const, montoCentavos: centavos }];
  await enLaBarra.hace(cobrar, { cuentaId: id, totalCentavos: 2 * AGUA, abono: true, pagos: pagar(1_000) });
  await cajero().hace(cobrar, { cuentaId: id, totalCentavos: 2 * AGUA - 1_000, pagos: pagar(2 * AGUA - 1_000) });
  const { venta } = await devolver(await ver(id), [], { todo: true, seVenden: [] });
  expect(await hay('Agua de medio litro')).toBe('22');
  const seVenden = [{ renglonId: renglonDe(venta, 'Agua'), si: true }];
  await enLaBarra.hace(devolverVenta, pedir(venta, [], { todo: true, seVenden }));
  expect(await hay('Agua de medio litro')).toBe('24');
});
