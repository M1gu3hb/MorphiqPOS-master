import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { archivarPlatillo, guardarPlatillo, volverPlatillo } from '../carta/platillos.ts';
import { verFichaDePlatillo } from '../carta/ver.ts';
import { moverPlatillos } from '../cocina/mover.ts';
import { verCocina } from '../cocina/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { unirMesas } from '../mesas/unir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { guardarReceta } from '../recetas/guardar.ts';
import { verReceta } from '../recetas/ver.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { verMovimientos } from './movimientos.ts';
import { unirInsumos } from './unir.ts';
import { verInventario } from './ver.ts';

/** Vender gasta del almacén: al mandarse a cocina, y vuelve si se cancela antes de empezarlo. */

let s: Servicio;
let cuentaId: string;
let queso: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ cuentaId } = await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 }));
  queso = await insumo(s, 'Queso Oaxaca', { hay: '1000', costoCentavos: 18_000 });
  await receta(s, 'Tacos', [[queso, '50']]);
});
afterAll(cerrarDb);

const mesera = () => s.como('Mesera');
const gerente = () => s.como('Gerente');
const hay = async (nombre = 'Queso Oaxaca') =>
  llamado((await gerente().hace(verInventario, {})).insumos, nombre).existencia;
const pedir = async (nombre: string, cantidad = 1, extra: object = {}, cual = cuentaId): Promise<string> => {
  const agregar = [{ productoId: s.platillo(nombre), cantidad, ...extra }];
  const { cuenta } = await mesera().hace(guardarRenglones, { cuentaId: cual, agregar });
  return cuenta.renglones.at(-1)?.id ?? '';
};
const enviar = (senas = {}, cual = cuentaId) => s.como('Mesera', senas).hace(enviarACocina, { cuentaId: cual });
const mandar = async (nombre: string, cantidad = 1, extra: object = {}) => {
  const lineaId = await pedir(nombre, cantidad, extra);
  await enviar();
  return lineaId;
};
const cancelar = (lineaId: string, piezas?: number, senas = {}) =>
  s.como('Gerente', senas).hace(cancelarRenglon, {
    cuentaId, lineaId, motivo: 'Se arrepintió', ...(piezas === undefined ? {} : { piezas }),
  });
const empezar = async () => {
  const { comandas } = await s.como('Cocinero').hace(verCocina, {});
  const platillos = comandas.flatMap((una) => una.platillos.map(({ id }) => id));
  await s.como('Cocinero').hace(moverPlatillos, { cuentaId, platillos, hacia: 'en_preparacion' });
};
type Lleva = readonly [insumoId: string, cantidad: string, cuando?: 'llevar'];
const otraReceta = async (nombre: string, lleva: readonly Lleva[]) => {
  const de = { tipo: 'platillo' as const, id: s.platillo(nombre) };
  const { version } = await gerente().hace(verReceta, de);
  const renglones = lleva.map(([id, cantidad, cuando = 'siempre']) => ({
    de: { tipo: 'insumo' as const, id }, cantidad, mermaPb: 0, cuando: cuando as 'siempre' | 'llevar',
  }));
  await gerente().hace(guardarReceta, { de, version, rinde: '1', renglones });
};
const venderPorPeso = async (nombre: string) => {
  const id = s.platillo(nombre);
  const { version } = await gerente().hace(verFichaDePlatillo, { id });
  const vende = { tipo: 'peso' as const, unidad: 'g' as const, minimo: '100', sugeridas: [] };
  await gerente().hace(guardarPlatillo, { id, version, cambio: { vende, precioCentavos: 42_000 } });
};
const gastaLaOpcion = (opcion: string, insumoId: string, cantidad: string) =>
  obtenerDb()
    .insertInto('opcion_gasta')
    .values({ opcion_id: s.opcion(opcion), insumo_id: insumoId, organizacion_id: s.negocio.organizacionId, cantidad })
    .execute();
const movimientosDe = (insumoId: string) =>
  obtenerDb()
    .selectFrom('movimientos_stock')
    .select(['tipo', 'renglon_id', 'referencia_id'])
    .where('insumo_id', '=', insumoId)
    .orderBy('created_at')
    .execute();

describe('mandar a cocina', () => {
  it('descuenta la receta por cada pieza; pedirlo todavía no', async () => {
    await pedir('Tacos', 3);
    expect(await hay()).toBe('1000');
    await enviar();
    expect(await hay()).toBe('850');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('una sola vez: ni el mismo toque repetido, ni otro después', async () => {
    await pedir('Tacos', 2);
    const clave = crypto.randomUUID();
    await enviar({ clave });
    await enviar({ clave });
    await enviar();
    expect(await hay()).toBe('900');
    await mandar('Tacos', 1);
    expect(await hay()).toBe('850');
  });

  it('dos cuentas a la vez con lo mismo: se descuentan las dos', async () => {
    const otra = (await mesera().hace(abrirMesa, { mesaId: s.mesa(2), personas: 2 })).cuentaId;
    await pedir('Tacos', 2);
    await pedir('Tacos', 3, {}, otra);
    await Promise.all([enviar(), enviar({}, otra)]);
    expect(await hay()).toBe('750');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('no se detiene porque falte: queda en negativo, y sin receta o sin llevarle cuenta no mueve nada', async () => {
    const sal = await insumo(s, 'Sal', { llevaCuenta: false });
    await otraReceta('Sopa', [[sal, '5']]);
    await mandar('Tacos', 21);
    await mandar('Sopa');
    await mandar('Agua');
    expect(await hay()).toBe('-50');
    expect(await hay('Sal')).toBeNull();
    expect(await movimientosDe(sal)).toEqual([]);
  });

  it('con medidas, gasta la parte de la receta de la que se pidió, aunque ya no esté en la carta; sin decirla, de la primera', async () => {
    const grande = crypto.randomUUID();
    const comun = { producto_id: s.platillo('Tacos'), organizacion_id: s.negocio.organizacionId, precio_centavos: 9_000n };
    await obtenerDb()
      .insertInto('producto_medidas')
      .values([
        { ...comun, nombre: 'Doble', receta_pb: 20_000, orden: 0, activa: false },
        { ...comun, nombre: 'Media', receta_pb: 5_000, orden: 1 },
        { ...comun, id: grande, nombre: 'Grande', receta_pb: 15_000, orden: 2 },
      ])
      .execute();
    await mandar('Tacos', 2);
    expect(await hay()).toBe('950');
    const lineaId = await pedir('Tacos', 2, { medidaId: grande });
    await obtenerDb().updateTable('producto_medidas').set({ activa: false }).where('id', '=', grande).execute();
    await enviar();
    expect(await hay()).toBe('800');
    await cancelar(lineaId, 1);
    expect(await hay()).toBe('875');
  });

  it('por peso, la receta es de un kilo: gasta la parte que pesó, y al cancelarlo vuelve', async () => {
    await venderPorPeso('Arrachera');
    await otraReceta('Arrachera', [[queso, '200']]);
    const lineaId = await mandar('Arrachera', 1, { peso: 350, opciones: [s.opcion('Término · Medio')] });
    expect(await hay()).toBe('930');
    await cancelar(lineaId);
    expect(await hay()).toBe('1000');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('las opciones ponen o quitan, y quitar no devuelve más de lo que llevaba', async () => {
    const aguacate = await insumo(s, 'Aguacate', { unidad: 'pieza', hay: '10' });
    await otraReceta('Arrachera', [[queso, '30']]);
    await gastaLaOpcion('Extras · Aguacate', aguacate, '0.5');
    await gastaLaOpcion('Extras · Queso', queso, '40');
    await gastaLaOpcion('Término · Medio', queso, '-100');
    const con = (...extras: string[]) => ({ opciones: ['Término · Medio', ...extras].map((una) => s.opcion(una)) });
    await mandar('Arrachera', 2, con('Extras · Aguacate'));
    expect([await hay('Aguacate'), await hay()]).toEqual(['9', '1000']);
    await gastaLaOpcion('Término · Bien cocido', queso, '-10');
    await mandar('Arrachera', 1, { opciones: ['Término · Bien cocido', 'Extras · Queso'].map((una) => s.opcion(una)) });
    expect(await hay()).toBe('940');
  });

  it('el empaque sólo si se lo llevan, y al cobrarlo sin haberlo mandado también se descuenta', async () => {
    const caja = await insumo(s, 'Caja', { unidad: 'pieza', hay: '20' });
    const de = { tipo: 'platillo' as const, id: s.platillo('Sopa') };
    const deCaja = { de: { tipo: 'insumo' as const, id: caja }, cantidad: '1', mermaPb: 0, cuando: 'llevar' as const };
    await gerente().hace(guardarReceta, { de, version: 1, rinde: '1', renglones: [deCaja] });
    await mandar('Sopa');
    expect(await hay('Caja')).toBe('20');
    // En la mesa, sólo la que se empaca.
    await mandar('Sopa', 1, { paraLlevar: true });
    expect(await hay('Caja')).toBe('19');
    const cajero = s.como('Cajero', { aparato: 'caja' });
    await cajero.hace(abrirCaja, { fondoCentavos: 0 });
    const { id } = await cajero.hace(abrirParaLlevar, {});
    await pedir('Sopa', 2, {}, id);
    const pagos = [{ metodo: 'efectivo' as const, montoCentavos: 19_266 }];
    await cajero.hace(cobrar, { cuentaId: id, totalCentavos: 19_266, pagos });
    expect(await hay('Caja')).toBe('17');
    // Regresar el dinero no regresa la comida.
    await gerente().hace(cancelarCobro, { cuentaId: id, motivo: 'Se equivocó' });
    expect(await hay('Caja')).toBe('17');
  });

  it('el empaque va entero, pese lo que pese y sea la medida que sea', async () => {
    const caja = await insumo(s, 'Caja', { unidad: 'pieza', hay: '20' });
    await otraReceta('Arrachera', [[queso, '1000'], [caja, '1', 'llevar']]);
    await otraReceta('Sopa', [[caja, '1', 'llevar']]);
    await venderPorPeso('Arrachera');
    const chica = crypto.randomUUID();
    const comun = { producto_id: s.platillo('Sopa'), organizacion_id: s.negocio.organizacionId, precio_centavos: 5_000n };
    await obtenerDb()
      .insertInto('producto_medidas')
      .values([{ ...comun, id: chica, nombre: 'Chica', receta_pb: 3_333, orden: 0 }, { ...comun, nombre: 'Grande', receta_pb: 15_000, orden: 1 }])
      .execute();
    await mandar('Arrachera', 1, { peso: 737, paraLlevar: true, opciones: [s.opcion('Término · Medio')] });
    expect([await hay(), await hay('Caja')]).toEqual(['263', '19']);
    const lineaId = await mandar('Sopa', 7, { medidaId: chica, paraLlevar: true });
    expect(await hay('Caja')).toBe('12');
    await cancelar(lineaId, 2);
    expect(await hay('Caja')).toBe('14');
  });

  it('pedido sin medida, gasta la receta completa aunque después se las pongan', async () => {
    await pedir('Tacos', 2);
    const comun = { producto_id: s.platillo('Tacos'), organizacion_id: s.negocio.organizacionId, precio_centavos: 9_000n };
    await obtenerDb()
      .insertInto('producto_medidas')
      .values([{ ...comun, nombre: 'Media', receta_pb: 5_000, orden: 0 }, { ...comun, nombre: 'Completa', receta_pb: 10_000, orden: 1 }])
      .execute();
    await enviar();
    expect(await hay()).toBe('900');
  });

  it.each([
    ['0.35', 'kg', 42_000n],
    ['350', 'g', 42n],
  ])('lo que dejó pedido el motor viejo, %s %s: gasta lo que pesó, y se le puede cambiar la nota', async (cantidad, unidad, porUnidad) => {
    await otraReceta('Arrachera', [[queso, '1000']]);
    await venderPorPeso('Arrachera');
    const lineaId = await pedir('Arrachera', 1, { peso: 350, opciones: [s.opcion('Término · Medio')] });
    await obtenerDb()
      .updateTable('orden_lineas')
      .set({
        cantidad, unidad, cantidad_variable: cantidad, unidad_variable: unidad, precio_unitario_centavos: porUnidad,
        precio_por_unidad_centavos: porUnidad, subtotal_centavos: 14_700n, total_centavos: 14_700n,
      })
      .where('id', '=', lineaId)
      .execute();
    // Fuera de la carta no hay de dónde volver a cotizarlo: vale lo que valía, y el kilo se dice por kilo.
    await gerente().hace(archivarPlatillo, { id: s.platillo('Arrachera') });
    const { cuenta } = await mesera().hace(guardarRenglones, { cuentaId, cambiar: [{ lineaId, nota: 'jugosa' }] });
    const peso = { cuanto: 350, unidad: 'g' };
    expect(cuenta.renglones).toMatchObject([
      { nota: 'jugosa', cantidad: 1, precioCentavos: 14_700, importeCentavos: 14_700, peso },
    ]);
    // Ya es una pieza: el motor viejo tampoco la lee como un kilo.
    const guardado = await obtenerDb()
      .selectFrom('orden_lineas')
      .select(['unidad', 'precio_por_unidad_centavos as porKilo'])
      .where('id', '=', lineaId)
      .executeTakeFirstOrThrow();
    expect(guardado).toEqual({ unidad: 'pieza', porKilo: 42_000n });
    await gerente().hace(volverPlatillo, { id: s.platillo('Arrachera') });
    await enviar();
    expect(await hay()).toBe('650');
    await cancelar(lineaId);
    expect(await hay()).toBe('1000');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('en la historia del insumo sale como venta', async () => {
    const lineaId = await mandar('Tacos', 2);
    const { movimientos } = await gerente().hace(verMovimientos, { insumoId: queso });
    expect(movimientos[0]).toMatchObject({ tipo: 'venta', cantidad: '-100', quedo: '900' });
    expect((await movimientosDe(queso)).at(-1)).toEqual({ tipo: 'salida_venta', renglon_id: lineaId, referencia_id: cuentaId });
  });
});

describe('cancelar', () => {
  it('antes de que la cocina empiece vuelve lo que salió, aunque la receta ya sea otra', async () => {
    const lineaId = await mandar('Tacos', 3);
    await otraReceta('Tacos', [[queso, '200']]);
    await cancelar(lineaId, 1);
    expect(await hay()).toBe('900');
    await cancelar(lineaId);
    expect(await hay()).toBe('1000');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('ya empezado no vuelve, ni lo que no se ha mandado', async () => {
    const lineaId = await mandar('Tacos', 2);
    await empezar();
    await cancelar(lineaId, 1);
    await cancelar(lineaId);
    expect(await hay()).toBe('900');
    await cancelar(await pedir('Tacos', 1));
    expect(await hay()).toBe('900');
  });

  it('una sola vez, con el mismo toque', async () => {
    const lineaId = await mandar('Tacos', 2);
    const clave = crypto.randomUUID();
    await cancelar(lineaId, undefined, { clave });
    await cancelar(lineaId, undefined, { clave });
    expect(await hay()).toBe('1000');
  });

  it('lo que no pasa por cocina también vuelve', async () => {
    const dulce = await insumo(s, 'Obleas', { unidad: 'pieza', hay: '40' });
    await otraReceta('Dulces', [[dulce, '4']]);
    const lineaId = await mandar('Dulces', 2);
    expect(await hay('Obleas')).toBe('32');
    await cancelar(lineaId);
    expect(await hay('Obleas')).toBe('40');
  });

  it('si apenas después se le empezó a llevar cuenta, no vuelve lo que nunca salió', async () => {
    const sal = await insumo(s, 'Sal', { llevaCuenta: false });
    await otraReceta('Sopa', [[sal, '5']]);
    const lineaId = await mandar('Sopa');
    await obtenerDb().updateTable('insumos').set({ lleva_cuenta: true }).where('id', '=', sal).execute();
    await cancelar(lineaId);
    expect(await movimientosDe(sal)).toEqual([]);
  });

  it('si su insumo se unió a otro, vuelve al que se quedó', async () => {
    const lineaId = await mandar('Tacos', 2);
    const quesillo = await insumo(s, 'Quesillo', { hay: '500', costoCentavos: 9_000 });
    await gerente().hace(unirInsumos, { seQueda: quesillo, seVa: queso });
    expect(await hay('Quesillo')).toBe('1400');
    await cancelar(lineaId);
    expect(await hay('Quesillo')).toBe('1500');
    expect(await noCuadra(s)).toEqual([]);
  });

  it('en mesas unidas, lo que pidió la otra vuelve igual', async () => {
    // La cuenta que queda es la de la mesa 1: ya tenía algo.
    await mandar('Agua');
    const otra = (await mesera().hace(abrirMesa, { mesaId: s.mesa(2), personas: 2 })).cuentaId;
    const lineaId = await pedir('Tacos', 2, {}, otra);
    await enviar({}, otra);
    expect(await hay()).toBe('900');
    await mesera().hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    await cancelar(lineaId);
    expect(await hay()).toBe('1000');
  });
});
