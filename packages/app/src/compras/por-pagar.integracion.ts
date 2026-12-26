import { cerrarDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { verCaja } from '../caja/ver.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { insumo } from '../pruebas/almacen.ts';
import { regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import {
  archivarGastoFijo,
  guardarCategoriaDeGasto,
  guardarGastoFijo,
  registrarGasto,
  verCategoriasDeGasto,
  verGastosFijos,
} from './gastos.ts';
import { moverVencimiento, pagar, verPorPagar } from './por-pagar.ts';
import { archivarProveedor, guardarProveedor, verProveedor, verProveedores } from './proveedores.ts';
import { registrarCompra } from './registrar.ts';
import { verComprasYGastos } from './ver.ts';

/** Lo que se debe, los pagos, los gastos y los proveedores. */

const AHORA = new Date('2026-03-10T18:00:00Z');
const HOY = '2026-03-10';
const NO = regla('INVENTARIO_INVALIDO');

let s: Servicio;
let tomate: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  tomate = await insumo(s, 'Jitomate');
});
afterAll(cerrarDb);

const como = (quien: Quien = 'Gerente', senas = {}) => s.como(quien, { ahora: AHORA, ...senas });
const porPagar = () => como().hace(verPorPagar, {});
const transferencia = (centavos: number) => ({ forma: 'transferencia', centavos, referencia: 'SPEI 12' }) as const;
const proveedor = (nombre: string, cambios = {}) =>
  como().hace(guardarProveedor, {
    id: null,
    version: null,
    nombre,
    telefono: null,
    contacto: null,
    vieneLos: [],
    diasDeCredito: 0,
    ...cambios,
  });
/** Una nota fiada. Devuelve su id. */
const fiado = async (proveedorId: string, folio: string, centavos: number, venceEn: string, fecha = '2026-03-02') =>
  (
    await como().hace(registrarCompra, {
      proveedor: { id: proveedorId },
      fecha,
      folio,
      renglones: [{ de: { insumoId: tomate }, presentacion: null, cuantas: '1000', totalCentavos: centavos }],
      descuentoCentavos: 0,
      pagos: [],
      venceEn,
      foto: null,
    })
  ).compraId;
const gasto = (cambios = {}) => ({
  concepto: 'Luz de marzo',
  categoriaId: null,
  totalCentavos: 120_000,
  fecha: HOY,
  pagos: [transferencia(120_000)],
  venceEn: null,
  foto: null,
  fijoId: null,
  ...cambios,
});

describe('lo que se debe', () => {
  it('dice lo vencido, lo de esta semana y cuánto en total', async () => {
    const { id } = await proveedor('Carnes del Norte');
    await fiado(id, '1', 30_000, '2026-03-08');
    await fiado(id, '2', 50_000, '2026-03-16');
    await fiado(id, '3', 20_000, '2026-03-17');
    await fiado(id, '4', 10_000, '2026-06-30');
    expect(await porPagar()).toMatchObject({
      hoy: HOY,
      debeCentavos: 110_000,
      vencidoCentavos: 30_000,
      estaSemanaCentavos: 50_000,
      documentos: [
        { concepto: 'Nota 1', faltanDias: -2 },
        { concepto: 'Nota 2', faltanDias: 6 },
        { concepto: 'Nota 3', faltanDias: 7 },
      ],
      pagadosEsteMes: [],
    });
  });

  it('un abono sin decir de cuál salda primero la que vence antes', async () => {
    const { id } = await proveedor('Carnes del Norte');
    const primera = await fiado(id, '1', 30_000, '2026-03-08');
    await fiado(id, '2', 50_000, '2026-03-16');
    const abonar = (centavos: number) =>
      como().intenta(pagar, { proveedorId: id, documentos: [], pago: transferencia(centavos) });
    expect(await abonar(80_001)).toMatchObject(NO);
    expect(await abonar(40_000)).toMatchObject({ ok: true, datos: { debeCentavos: 40_000, saldados: [primera] } });
    expect(await porPagar()).toMatchObject({
      debeCentavos: 40_000,
      documentos: [{ concepto: 'Nota 2', totalCentavos: 50_000, debeCentavos: 40_000 }],
      pagadosEsteMes: [{ proveedor: 'Carnes del Norte', fecha: HOY, centavos: 40_000, pago: 'transferencia', deshecho: false }],
    });
  });

  it('diciendo cuáles: ni de más, ni de otro proveedor, ni dos veces', async () => {
    const { id } = await proveedor('Carnes del Norte');
    const otro = await proveedor('La Huerta');
    const suya = await fiado(id, '1', 30_000, '2026-03-20');
    const ajena = await fiado(otro.id, '9', 30_000, '2026-03-20');
    const pago = (documentos: unknown, centavos: number, proveedorId: string | null = id) =>
      como().intenta(pagar, { proveedorId, documentos, pago: transferencia(centavos) });
    expect(await pago([{ id: suya, centavos: 30_001 }], 30_001)).toMatchObject(NO);
    expect(await pago([{ id: suya, centavos: 10_000 }], 9_000)).toMatchObject(NO);
    expect(await pago([{ id: ajena, centavos: 10_000 }], 10_000)).toMatchObject(NO);
    expect(await pago([{ id: suya, centavos: 5_000 }, { id: suya, centavos: 5_000 }], 10_000)).toMatchObject(NO);
    expect(await pago([], 10_000, null)).toMatchObject(NO);
    expect((await porPagar()).debeCentavos).toBe(60_000);
    expect(await pago([{ id: suya, centavos: 30_000 }], 30_000)).toMatchObject({ ok: true, datos: { debeCentavos: 0, saldados: [suya] } });
    expect(await pago([{ id: suya, centavos: 1 }], 1)).toMatchObject(NO);
  });

  it('dos que pagan lo mismo a la vez: sólo entra uno', async () => {
    const { id } = await proveedor('Carnes del Norte');
    const suya = await fiado(id, '1', 30_000, '2026-03-20');
    const lo = { proveedorId: id, documentos: [{ id: suya, centavos: 30_000 }], pago: transferencia(30_000) };
    const [uno, otro] = await mientrasGuarda(
      (antesDeGuardar) => como('Gerente', { antesDeGuardar }).intenta(pagar, lo),
      () => como('Dueña').intenta(pagar, lo),
    );
    expect([uno.ok, otro.ok]).toEqual([true, false]);
    expect((await porPagar()).pagadosEsteMes).toHaveLength(1);
  });

  it('el efectivo sale de la caja y se ve quién fue; deshacerlo regresa el dinero y la deuda', async () => {
    const { id } = await proveedor('Carnes del Norte');
    const suya = await fiado(id, '7', 30_000, '2026-03-20');
    const { cajaId } = await como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 50_000 });
    const hecho = await como().hace(pagar, {
      proveedorId: id,
      documentos: [{ id: suya, centavos: 30_000 }],
      pago: { forma: 'efectivo', cajaId, centavos: 30_000 },
    });
    const caja = async () => (await como('Dueña').hace(verCaja, { cajaId })).caja;
    expect(await caja()).toMatchObject({ corte: { esperadoCentavos: 20_000 } });
    expect(JSON.stringify(await caja())).toContain('Carnes del Norte, nota 7');

    // Con un abono encima la compra no se deshace: primero el pago.
    const { papeles } = await como().hace(verComprasYGastos, {});
    const operacionId = papeles[0]?.operacionId ?? '';
    expect(await como().intenta(deshacerOperacion, { operacionId })).toMatchObject(NO);
    await como().hace(deshacerOperacion, { operacionId: hecho.operacionId });
    expect(await caja()).toMatchObject({ corte: { esperadoCentavos: 50_000 } });
    expect(await porPagar()).toMatchObject({ debeCentavos: 30_000, pagadosEsteMes: [{ deshecho: true }] });
    expect(await como().intenta(deshacerOperacion, { operacionId })).toMatchObject({ ok: true });
    expect((await porPagar()).debeCentavos).toBe(0);
  });

  it('se queda en otra fecha con el proveedor', async () => {
    const { id } = await proveedor('Carnes del Norte');
    const suya = await fiado(id, '1', 30_000, '2026-03-08');
    const mover = (vence: string, quien: Quien = 'Gerente') =>
      como(quien).intenta(moverVencimiento, { documentoId: suya, vence });
    expect(await mover('2026-03-20', 'Cajero')).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    expect(await mover('2026-03-01')).toMatchObject(NO);
    expect(await mover('2026-03-20')).toMatchObject({ ok: true, datos: { vence: '2026-03-20', faltanDias: 10 } });
    expect((await porPagar()).vencidoCentavos).toBe(0);
  });

  it('si alguien más ya quedó en otro día, moverla no se le guarda encima', async () => {
    const { id } = await proveedor('Carnes del Norte');
    const suya = await fiado(id, '1', 30_000, '2026-03-08');
    const mover = (vence: string, antes?: string, quien: Quien = 'Gerente') =>
      como(quien).intenta(moverVencimiento, { documentoId: suya, vence, antes });
    expect(await mover('2026-03-20', '2026-03-08')).toMatchObject({ ok: true });
    expect(await mover('2026-03-25', '2026-03-08', 'Dueña')).toMatchObject({ error: { codigo: 'CONFLICTO_ESTADO' } });
    expect((await porPagar()).documentos).toMatchObject([{ vence: '2026-03-20' }]);
    expect(await mover('2026-03-25', '2026-03-20', 'Dueña')).toMatchObject({ ok: true });
  });

  it('lo que se paga de madrugada es de esa noche, como en el corte', async () => {
    const { id } = await proveedor('Carnes del Norte');
    await fiado(id, '1', 30_000, '2026-04-10');
    const aLas = (hora: string) => ({ ahora: new Date(hora) });
    const pagados = async (hora: string) =>
      (await como('Gerente', aLas(hora)).hace(verPorPagar, {})).pagadosEsteMes.map((uno) => uno.fecha);
    // Las 00:30 y las 05:00 del 1 de abril.
    for (const hora of ['2026-04-01T06:30:00Z', '2026-04-01T11:00:00Z']) {
      await como('Gerente', aLas(hora)).hace(pagar, { proveedorId: id, documentos: [], pago: transferencia(10_000) });
    }
    expect(await pagados('2026-04-01T10:59:00Z')).toEqual(['2026-04-01', '2026-03-31']);
    expect(await pagados('2026-04-01T18:00:00Z')).toEqual(['2026-04-01']);
  });
});

describe('los gastos', () => {
  it('no mueven inventario; lo que falta de pagar se debe aunque no haya proveedor', async () => {
    const { gastoId, quedaADeberCentavos } = await como().hace(
      registrarGasto,
      gasto({ pagos: [transferencia(20_000)], venceEn: '2026-03-15' }),
    );
    expect(quedaADeberCentavos).toBe(100_000);
    expect(await porPagar()).toMatchObject({
      documentos: [{ proveedor: null, concepto: 'Luz de marzo', origen: { tipo: 'gasto' }, debeCentavos: 100_000 }],
    });
    expect(
      await como().intenta(pagar, {
        proveedorId: null,
        documentos: [{ id: gastoId, centavos: 100_000 }],
        pago: { forma: 'de_su_bolsa', centavos: 100_000, quien: 'Miguel' },
      }),
    ).toMatchObject({ ok: true, datos: { debeCentavos: 0, saldados: [gastoId] } });
    expect(await como().hace(verComprasYGastos, {})).toMatchObject({
      esteMes: { comprasCentavos: 0, gastosCentavos: 120_000 },
      papeles: [{ tipo: 'gasto', titulo: 'Luz de marzo', detalle: 'Gasto', debeCentavos: 0 }],
    });
  });

  it('las categorías no se repiten, y se ven en el gasto', async () => {
    const guardar = (nombre: string, id: string | null = null) =>
      como().intenta(guardarCategoriaDeGasto, { id, nombre });
    const { id } = await como().hace(guardarCategoriaDeGasto, { id: null, nombre: 'Servicios' });
    expect(await guardar('servicios')).toMatchObject(NO);
    expect(await guardar('Luz y agua', id)).toMatchObject({ ok: true });
    expect(await como('Cajero').hace(verCategoriasDeGasto, {})).toEqual({ categorias: [{ id, nombre: 'Luz y agua' }] });
    await como().hace(registrarGasto, gasto({ categoriaId: id }));
    expect((await como().hace(verComprasYGastos, {})).papeles[0]).toMatchObject({ detalle: 'Luz y agua' });
    expect(await como().intenta(registrarGasto, gasto({ categoriaId: tomate }))).toMatchObject(NO);
  });

  it('los fijos tocan hasta que se anotan, y si se deshace vuelven a tocar', async () => {
    const febrero = new Date('2026-02-20T18:00:00Z');
    const renta = await como('Gerente', { ahora: febrero }).hace(guardarGastoFijo, {
      id: null,
      concepto: 'Renta',
      categoriaId: null,
      ultimoCentavos: 1_500_000,
      cada: { tipo: 'mes', dia: 1 },
    });
    const tocan = async () => (await como().hace(verComprasYGastos, {})).tocanHoy;
    expect(await tocan()).toMatchObject([{ concepto: 'Renta', ultimoCentavos: 1_500_000 }]);
    const { operacionId } = await como().hace(
      registrarGasto,
      gasto({ concepto: 'Renta de marzo', totalCentavos: 1_600_000, pagos: [transferencia(1_600_000)], fijoId: renta.id }),
    );
    expect(await tocan()).toEqual([]);
    expect((await como().hace(verGastosFijos, {})).fijos).toMatchObject([{ ultimoCentavos: 1_600_000 }]);
    await como().hace(deshacerOperacion, { operacionId });
    expect(await tocan()).toMatchObject([{ ultimoCentavos: 1_500_000 }]);
    await como().hace(archivarGastoFijo, { id: renta.id });
    expect(await tocan()).toEqual([]);
    expect(await como().intenta(archivarGastoFijo, { id: renta.id })).toMatchObject(NO);
  });
});

describe('un gasto fijo no se paga dos veces', () => {
  const YA = { ok: false, error: { datos: { motivo: 'fijo_repetido' } } };
  const renta = async () => {
    const { id } = await como('Gerente', { ahora: new Date('2026-01-05T18:00:00Z') }).hace(guardarGastoFijo, {
      id: null,
      concepto: 'Renta',
      categoriaId: null,
      ultimoCentavos: 300_000,
      cada: { tipo: 'mes', dia: 10 },
    });
    return (quien: Quien, cambios = {}, senas = {}) =>
      como(quien, senas).intenta(
        registrarGasto,
        gasto({ concepto: 'Renta', totalCentavos: 300_000, pagos: [transferencia(300_000)], fijoId: id, ...cambios }),
      );
  };

  it('dos a la vez: el segundo se entera, y si de verdad es otro, puede seguir', async () => {
    const paga = await renta();
    const [una, otra] = await mientrasGuarda(
      (antesDeGuardar) => paga('Gerente', {}, { antesDeGuardar }),
      () => paga('Dueña'),
    );
    expect([una, otra]).toMatchObject([{ ok: true }, YA]);
    expect(await paga('Dueña')).toMatchObject(YA);
    expect(await paga('Dueña', { aunqueSeRepita: true })).toMatchObject({ ok: true });
  });

  it('el del mes pasado sí entra, y el que se deshizo se vuelve a anotar', async () => {
    const paga = await renta();
    const hecho = await paga('Gerente');
    expect(await paga('Gerente', { fecha: '2026-02-10' })).toMatchObject({ ok: true });
    expect(await paga('Gerente', { fecha: '2026-03-03' })).toMatchObject(YA);
    if (!hecho.ok) throw new Error('El primero no entró.');
    await como().hace(deshacerOperacion, { operacionId: hecho.datos.operacionId });
    expect(await paga('Gerente')).toMatchObject({ ok: true });
  });
});

describe('los proveedores', () => {
  it('se guardan una vez, y el que lo abrió antes no le quita lo nuevo al otro', async () => {
    const { id, version } = await proveedor('La Huerta', { vieneLos: [4, 1, 4], telefono: '55 1234 5678' });
    expect(await como().hace(verProveedor, { id })).toMatchObject({ vieneLos: [1, 4], telefono: '55 1234 5678', trae: [] });
    const datos = { id, nombre: 'La Huerta', telefono: null, contacto: 'Rosa', vieneLos: [], diasDeCredito: 15 };
    expect(await como().intenta(guardarProveedor, { ...datos, id: null, version: null, nombre: 'la huerta' })).toMatchObject(NO);
    expect(await como().intenta(guardarProveedor, { ...datos, version })).toMatchObject({ ok: true, datos: { contacto: 'Rosa' } });
    expect(await como().intenta(guardarProveedor, { ...datos, version })).toMatchObject({ ok: false });
    expect(await como('Cajero').intenta(verProveedor, { id })).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
  });

  it('su ficha dice qué trae, a cómo ha estado y cuánto se le debe', async () => {
    const { id } = await proveedor('La Huerta');
    await fiado(id, '1', 3_000, '2026-03-20', '2026-03-02');
    await fiado(id, '2', 3_600, '2026-03-20', '2026-03-09');
    expect(await como().hace(verProveedor, { id })).toMatchObject({
      debeCentavos: 6_600,
      compradoEnNoventaDiasCentavos: 6_600,
      trae: [
        {
          nombre: 'Jitomate',
          presentacion: null,
          precios: [
            { fecha: '2026-03-09', centavos: 3_600 },
            { fecha: '2026-03-02', centavos: 3_000 },
          ],
        },
      ],
    });
    expect((await como().hace(verProveedores, {})).proveedores).toMatchObject([{ nombre: 'La Huerta', debeCentavos: 6_600 }]);
  });

  it('al que se le debe no se archiva; archivado, vuelve con su nombre', async () => {
    const { id } = await proveedor('La Huerta');
    const suya = await fiado(id, '1', 3_000, '2026-03-20');
    expect(await como().intenta(archivarProveedor, { id })).toMatchObject(NO);
    await como().hace(pagar, { proveedorId: id, documentos: [{ id: suya, centavos: 3_000 }], pago: transferencia(3_000) });
    await como().hace(archivarProveedor, { id });
    expect((await como().hace(verProveedores, {})).proveedores).toEqual([]);
    expect((await proveedor('la huerta')).id).toBe(id);
  });
});
