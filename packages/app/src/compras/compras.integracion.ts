import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { fijarReglas } from '../caja/reglas.ts';
import { deshacerMovimiento } from '../caja/mover.ts';
import { verCaja } from '../caja/ver.ts';
import { deshacerOperacion } from '../inventario/deshacer.ts';
import { unirInsumos } from '../inventario/unir.ts';
import { verInventario } from '../inventario/ver.ts';
import { insumo, llamado, noCuadra, receta } from '../pruebas/almacen.ts';
import { regla } from '../pruebas/atender.ts';
import { mientrasGuarda } from '../pruebas/cruce.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { verPorPagar } from './por-pagar.ts';
import { verProveedores } from './proveedores.ts';
import { registrarCompra } from './registrar.ts';
import { verComprasYGastos, verNotaPropuesta } from './ver.ts';

/** La nota del proveedor: lo que sube, lo que cuesta, de dónde sale el dinero y lo que se queda a deber. */

const AHORA = new Date('2026-03-10T18:00:00Z');
const HOY = '2026-03-10';
const NO = regla('INVENTARIO_INVALIDO');

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const como = (quien: Quien = 'Gerente', senas = {}) => s.como(quien, { ahora: AHORA, ...senas });
const abrir = (fondoCentavos = 100_000, senas = {}) =>
  como('Cajero', { aparato: 'caja', ...senas }).hace(abrirCaja, { fondoCentavos });
/** Una caja de la otra sucursal. */
const abrirAlla = () => como('Dueña', { aparato: 'alla' }).hace(abrirCaja, { fondoCentavos: 50_000 });
const decide = (reglas: { readonly pagan: 'ambos' | 'almacen' | 'gerencia'; readonly retiroCentavos?: number }) =>
  s.como('Dueña', { autoriza: 'Dueña' }).hace(fijarReglas, reglas);
const enLaCaja = async (cajaId: string) =>
  (await como('Dueña').hace(verCaja, { cajaId })).caja?.corte?.esperadoCentavos;
const renglon = (insumoId: string, cuantas: string, totalCentavos: number, presentacion: unknown = null) => ({
  de: { insumoId },
  presentacion,
  cuantas,
  totalCentavos,
});
const nota = (cambios = {}) => ({
  proveedor: { nuevo: 'La Huerta' },
  fecha: HOY,
  folio: null,
  renglones: [],
  descuentoCentavos: 0,
  pagos: [],
  venceEn: null,
  foto: null,
  ...cambios,
});
const comprar = (cambios = {}, quien: Quien = 'Gerente', senas = {}) =>
  como(quien, senas).intenta(registrarCompra, nota(cambios));
const compra = (cambios = {}) => como().hace(registrarCompra, nota(cambios));
const inventario = () => como().hace(verInventario, {});
const efectivo = (cajaId: string, centavos: number) => ({ forma: 'efectivo', cajaId, centavos }) as const;
const transferencia = (centavos: number) => ({ forma: 'transferencia', centavos, referencia: null }) as const;

describe('la nota del proveedor', () => {
  it('sube lo que llegó, promedia el costo, saca el efectivo y deja anotado lo que se debe', async () => {
    const tomate = await insumo(s, 'Jitomate', { hay: '5000', costoCentavos: 10_000 });
    const { cajaId } = await abrir();
    const caja = { id: null, nombre: 'Caja', trae: '10000' };
    const hecha = await compra({
      folio: 'A-31',
      renglones: [renglon(tomate, '2', 50_000, caja), { ...renglon('', '3', 9_000), de: { nuevo: 'Cilantro', unidad: 'pieza' } }],
      descuentoCentavos: 5_900,
      pagos: [efectivo(cajaId, 20_000), transferencia(10_000)],
      venceEn: '2026-03-25',
    });
    expect(hecha).toMatchObject({ totalCentavos: 53_100, quedaADeberCentavos: 23_100 });

    const { insumos } = await inventario();
    // 5 kg a $20 y 20 kg a $22.50 (la nota menos su parte del descuento): 25 kg por $550.
    expect(llamado(insumos, 'Jitomate')).toMatchObject({
      existencia: '25000',
      costo: 22_000,
      proveedor: { nombre: 'La Huerta' },
      presentaciones: [{ nombre: 'Caja', trae: '10000' }],
    });
    expect(llamado(insumos, 'Cilantro')).toMatchObject({ existencia: '3', valorCentavos: 8_100 });
    expect(await enLaCaja(cajaId)).toBe(80_000);
    expect(await noCuadra(s)).toEqual([]);

    const vista = await como().hace(verComprasYGastos, {});
    expect(vista).toMatchObject({
      esteMes: { comprasCentavos: 53_100, gastosCentavos: 0, mesPasadoCentavos: null },
      papeles: [
        { titulo: 'La Huerta', detalle: 'Nota A-31', fecha: HOY, totalCentavos: 53_100, debeCentavos: 23_100, pago: 'varios' },
      ],
      sigue: null,
    });
    expect(await como().hace(verPorPagar, {})).toMatchObject({
      debeCentavos: 23_100,
      estaSemanaCentavos: 0,
      documentos: [{ concepto: 'Nota A-31', debeCentavos: 23_100, vence: '2026-03-25', faltanDias: 15 }],
    });
  });

  it('si no cuadra, no guarda nada', async () => {
    const tomate = await insumo(s, 'Jitomate', { hay: '1000', costoCentavos: 2_000 });
    const { cajaId } = await abrir(10_000);
    const renglones = [renglon(tomate, '1000', 30_000)];
    expect(await comprar({ renglones })).toMatchObject(NO);
    expect(await comprar({ renglones, pagos: [transferencia(30_001)] })).toMatchObject(NO);
    expect(await comprar({ renglones, descuentoCentavos: 30_001 })).toMatchObject(NO);
    expect(await comprar({ renglones, venceEn: '2026-03-09' })).toMatchObject(NO);
    expect(await comprar({ renglones, fecha: '2026-03-11', pagos: [transferencia(30_000)] })).toMatchObject(NO);
    expect(await comprar({ renglones, proveedor: { id: tomate }, venceEn: HOY })).toMatchObject(NO);
    // No hay tanto en el cajón.
    expect(await comprar({ renglones, pagos: [efectivo(cajaId, 30_000)] })).toMatchObject({ ok: false });
    expect(await enLaCaja(cajaId)).toBe(10_000);
    expect(llamado((await inventario()).insumos, 'Jitomate')).toMatchObject({ existencia: '1000', costo: 20_000 });
    const { rows } = await sql`select 1 from proveedores where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    expect(rows).toEqual([]);
  });

  it('pasada la medianoche, la nota de hoy entra aunque el día de trabajo siga siendo el de ayer', async () => {
    const jitomate = await insumo(s, 'Jitomate', { hay: '5000' });
    const deMadrugada = { ahora: new Date('2026-03-11T06:30:00Z') }; // Las 00:30 del 11.
    const llega = (fecha: string) =>
      comprar({ fecha, renglones: [renglon(jitomate, '1000', 3_000)], pagos: [transferencia(3_000)] }, 'Gerente', deMadrugada);
    expect(await llega(HOY)).toMatchObject({ ok: true });
    expect(await llega('2026-03-11')).toMatchObject({ ok: true });
    expect(await llega('2026-03-12')).toMatchObject(NO);
  });

  it('de madrugada la nota con la fecha del calendario ya cuenta en su mes; la del mes que empieza, en el que empieza', async () => {
    const jitomate = await insumo(s, 'Jitomate', { hay: '5000' });
    const aLas = (hora: string) => ({ ahora: new Date(hora) });
    const llega = (fecha: string, centavos: number, hora: string) =>
      comprar({ fecha, renglones: [renglon(jitomate, '1000', centavos)], pagos: [transferencia(centavos)] }, 'Gerente', aLas(hora));
    const van = async (hora: string) => (await como('Gerente', aLas(hora)).hace(verComprasYGastos, {})).esteMes;
    await llega('2026-03-11', 3_000, '2026-03-11T06:30:00Z'); // Las 00:30 del 11: el día de trabajo es el 10.
    for (const hora of ['06:31', '10:59', '11:00']) {
      expect((await van(`2026-03-11T${hora}:00Z`)).comprasCentavos).toBe(3_000);
    }
    // Las 00:30 del 1 de abril, dentro de la noche del 31.
    await llega('2026-03-31', 500, '2026-04-01T06:30:00Z');
    await llega('2026-04-01', 7_000, '2026-04-01T06:30:00Z');
    expect(await van('2026-04-01T10:59:00Z')).toMatchObject({ comprasCentavos: 3_500, mesPasadoCentavos: null });
    expect(await van('2026-04-01T11:00:00Z')).toMatchObject({ comprasCentavos: 7_000, mesPasadoCentavos: 3_500 });
  });

  it('la misma nota dos veces avisa, y se puede seguir', async () => {
    const tomate = await insumo(s, 'Jitomate');
    const cambios = { folio: 'B 7', renglones: [renglon(tomate, '1000', 3_000)], pagos: [transferencia(3_000)] };
    const { compraId } = await compra(cambios);
    expect(await comprar({ ...cambios, folio: 'b 7' })).toMatchObject({
      ok: false,
      error: { datos: { motivo: 'folio_repetido', compraId, fecha: HOY, totalCentavos: '3000' } },
    });
    expect(await comprar({ ...cambios, aunqueSeRepita: true })).toMatchObject({ ok: true });
    expect(await comprar({ ...cambios, proveedor: { nuevo: 'Otro' } })).toMatchObject({ ok: true });
  });

  it('el nombre de uno que ya se unió es el del que se quedó', async () => {
    const jitomate = await insumo(s, 'Jitomate', { hay: '1000', costoCentavos: 2_000 });
    const rojo = await insumo(s, 'Tomate rojo', { hay: '500', costoCentavos: 1_000 });
    await como().hace(unirInsumos, { seQueda: jitomate, seVa: rojo });
    const escrito = { de: { nuevo: 'tomate rojo', unidad: 'g' }, presentacion: null, cuantas: '3000', totalCentavos: 6_000 };
    await compra({ renglones: [escrito], pagos: [transferencia(6_000)] });
    const { insumos } = await inventario();
    expect(insumos).toMatchObject([{ id: jitomate, nombre: 'Jitomate', existencia: '4500' }]);
    expect(await noCuadra(s)).toEqual([]);
  });

  it('dos notas a la vez con el mismo insumo nuevo lo dan de alta una vez', async () => {
    const nueva = () =>
      comprar({
        proveedor: null,
        renglones: [{ de: { nuevo: 'Cebolla', unidad: 'g' }, presentacion: null, cuantas: '1000', totalCentavos: 1_000 }],
        pagos: [transferencia(1_000)],
      });
    const [una, otra] = await mientrasGuarda(
      (antesDeGuardar) =>
        comprar(
          {
            proveedor: null,
            renglones: [{ de: { nuevo: 'cebolla', unidad: 'g' }, presentacion: null, cuantas: '500', totalCentavos: 500 }],
            pagos: [transferencia(500)],
          },
          'Gerente',
          { antesDeGuardar },
        ),
      nueva,
    );
    expect([una, otra]).toMatchObject([{ ok: true }, { ok: true }]);
    expect((await inventario()).insumos).toMatchObject([{ existencia: '1500' }]);
  });

  it('dos a la vez con la misma nota de un proveedor nuevo: la segunda avisa y no lo repite', async () => {
    const masa = await insumo(s, 'Masa');
    const la = (nuevo: string, quien: Quien, senas = {}) =>
      comprar(
        { proveedor: { nuevo }, folio: '1182', renglones: [renglon(masa, '1000', 1_000)], pagos: [transferencia(1_000)] },
        quien,
        senas,
      );
    const [una, otra] = await mientrasGuarda(
      (antesDeGuardar) => la('La Huerta', 'Gerente', { antesDeGuardar }),
      () => la('la huerta', 'Dueña'),
    );
    expect(una).toMatchObject({ ok: true });
    expect(otra).toMatchObject({ error: { datos: { motivo: 'folio_repetido' } } });
    expect((await como().hace(verProveedores, {})).proveedores).toHaveLength(1);
  });

  it('una cantidad que no cabe se rechaza con su motivo', async () => {
    const azafran = await insumo(s, 'Azafrán');
    const deCaja = (cuantas: string, trae: string) =>
      comprar({ renglones: [renglon(azafran, cuantas, 100, { id: null, nombre: 'Caja', trae })], pagos: [transferencia(100)] });
    expect(await deCaja('0.0001', '0.0001')).toMatchObject(NO);
    expect(await deCaja('99999999', '12000')).toMatchObject(NO);
  });

  it('dice qué subió y a qué platillo le pega', async () => {
    const carne = await insumo(s, 'Arrachera', { hay: '1000', costoCentavos: 20_000 });
    await receta(s, 'Arrachera', [[carne, '300']]);
    const de = (centavos: number) => ({ renglones: [renglon(carne, '1000', centavos)], pagos: [transferencia(centavos)] });
    // Contra el costo que se puso a mano. Un peso arriba no se avisa.
    expect((await compra(de(20_100))).cambios).toEqual([]);
    const { cambios } = await compra(de(30_000));
    expect(cambios).toMatchObject([
      { nombre: 'Arrachera', antesCentavos: 20_100, ahoraCentavos: 30_000, por: '1000', platillos: [{ nombre: 'Arrachera' }] },
    ]);
    const [platillo] = cambios[0]?.platillos ?? [];
    expect(platillo?.margenAhoraPb).toBeLessThan(platillo?.margenAntesPb ?? 0);
    expect(platillo?.precioParaQuedarIgualCentavos).toBeGreaterThan(38_500);
  });

  it('el efectivo lo saca quien diga el negocio; a los demás se les pide el PIN', async () => {
    const tomate = await insumo(s, 'Jitomate');
    const { cajaId } = await abrir();
    const cambios = { renglones: [renglon(tomate, '1000', 3_000)], pagos: [efectivo(cajaId, 3_000)] };
    const PIDE_PIN = regla('PIN_DE_GERENCIA_REQUERIDO');
    await decide({ pagan: 'gerencia' });
    expect(await comprar(cambios, 'Mesera')).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    expect(await comprar(cambios, 'Almacenista')).toMatchObject(PIDE_PIN);
    expect(await comprar(cambios, 'Cajero', { aparato: 'caja' })).toMatchObject(PIDE_PIN);
    expect(await comprar({ ...cambios, pagos: [transferencia(3_000)] }, 'Almacenista')).toMatchObject({ ok: true });
    await decide({ pagan: 'almacen' });
    expect(await comprar(cambios, 'Almacenista')).toMatchObject({ ok: true });
    expect(await comprar(cambios, 'Cajero', { aparato: 'caja' })).toMatchObject(PIDE_PIN);
    expect(await enLaCaja(cajaId)).toBe(97_000);
  });

  it('si pagan los dos, cuenta para el límite de retiros de esa caja, y dos a la vez no se lo brincan', async () => {
    const tomate = await insumo(s, 'Jitomate');
    const { cajaId } = await abrir();
    await decide({ pagan: 'ambos', retiroCentavos: 10_000 });
    const PIDE_PIN = regla('PIN_DE_GERENCIA_REQUERIDO');
    const pagan = (centavos: number, quien: Quien = 'Cajero', senas = {}) =>
      comprar(
        { renglones: [renglon(tomate, '1000', centavos)], pagos: [efectivo(cajaId, centavos)] },
        quien,
        { aparato: 'caja', ...senas },
      );
    expect(await pagan(10_000)).toMatchObject(PIDE_PIN);
    expect(await pagan(10_000, 'Cajero', { autoriza: 'Gerente' })).toMatchObject({ ok: true });
    expect(await pagan(4_000, 'Almacenista')).toMatchObject({ ok: true });
    const dos = await Promise.all([pagan(3_000), pagan(3_000)]);
    expect(dos.filter((uno) => uno.ok)).toHaveLength(1);
    expect(dos.filter((uno) => !uno.ok)).toMatchObject([PIDE_PIN]);
    // En dos partes de la misma caja es lo mismo que en una.
    const enPartes = { renglones: [renglon(tomate, '1000', 4_000)], pagos: [efectivo(cajaId, 2_000), efectivo(cajaId, 2_000)] };
    expect(await comprar(enPartes, 'Cajero', { aparato: 'caja' })).toMatchObject(PIDE_PIN);
    expect(await enLaCaja(cajaId)).toBe(83_000);
  });

  it('el límite se cuenta con lo que otro está por guardar', async () => {
    const { cajaId } = await abrir();
    await decide({ pagan: 'ambos', retiroCentavos: 5_000 });
    const paga = async (insumoId: string, senas = {}) =>
      comprar(
        { proveedor: null, renglones: [renglon(insumoId, '1000', 3_000)], pagos: [efectivo(cajaId, 3_000)] },
        'Cajero',
        { aparato: 'caja', ...senas },
      );
    const [tomate, cebolla] = [await insumo(s, 'Jitomate'), await insumo(s, 'Cebolla')];
    const [una, otra] = await mientrasGuarda(
      (antesDeGuardar) => paga(tomate, { antesDeGuardar }),
      () => paga(cebolla),
    );
    expect(una).toMatchObject({ ok: true });
    expect(otra).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await enLaCaja(cajaId)).toBe(97_000);
  });

  it('no sale de la caja de otro aparato sin PIN, ni de una cerrada, ni de la de otra sucursal', async () => {
    const tomate = await insumo(s, 'Jitomate');
    const { cajaId } = await abrir();
    await decide({ pagan: 'ambos', retiroCentavos: 50_000 });
    const cambios = { renglones: [renglon(tomate, '1000', 3_000)], pagos: [efectivo(cajaId, 3_000)] };
    const enBarra = { aparato: 'barra' };
    expect(await comprar(cambios, 'Cajero', enBarra)).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await comprar(cambios, 'Cajero', { ...enBarra, autoriza: 'Gerente' })).toMatchObject({ ok: true });
    expect(await enLaCaja(cajaId)).toBe(97_000);

    const CERRADA = regla('CAJA_CERRADA');
    const alla = await abrirAlla();
    expect(await comprar({ ...cambios, pagos: [efectivo(alla.cajaId, 3_000)] })).toMatchObject(CERRADA);
    await como('Gerente', { aparato: 'caja' }).hace(cerrarCaja, { cajaId, contadoCentavos: 97_000, fondoDeMananaCentavos: 0 });
    expect(await comprar(cambios)).toMatchObject(CERRADA);
  });

  it('si se cuenta a ciegas, a la caja no se le dice cuánto hay en la suya', async () => {
    const { cajaId } = await abrir();
    const cajas = async (quien: Quien) => (await como(quien, { aparato: 'caja' }).hace(verPorPagar, {})).cajas;
    expect(await cajas('Cajero')).toMatchObject([{ id: cajaId, efectivoCentavos: 100_000 }]);
    await s.como('Dueña').hace(fijarReglas, { aCiegas: true });
    expect(await cajas('Cajero')).toMatchObject([{ id: cajaId, efectivoCentavos: null }]);
    expect(await cajas('Dueña')).toMatchObject([{ id: cajaId, efectivoCentavos: 100_000 }]);
  });
});

describe('deshacer una compra', () => {
  const llena = async (cajaId: string) => {
    const tomate = await insumo(s, 'Jitomate', { hay: '5000', costoCentavos: 10_000 });
    return compra({
      renglones: [renglon(tomate, '20000', 45_000)],
      pagos: [efectivo(cajaId, 20_000)],
      venceEn: '2026-03-25',
    });
  };

  it('regresa la existencia, el costo, el dinero y lo que se debía', async () => {
    const { cajaId } = await abrir();
    const { operacionId } = await llena(cajaId);
    expect(await como().hace(deshacerOperacion, { operacionId })).toMatchObject({ dineroEn: null, seQuedaron: [] });
    expect(llamado((await inventario()).insumos, 'Jitomate')).toMatchObject({ existencia: '5000', costo: 20_000 });
    expect(await enLaCaja(cajaId)).toBe(100_000);
    expect(await noCuadra(s)).toEqual([]);
    expect(await como().hace(verPorPagar, {})).toMatchObject({ debeCentavos: 0, documentos: [] });
    expect(await como().hace(verComprasYGastos, {})).toMatchObject({
      esteMes: { comprasCentavos: 0 },
      papeles: [{ deshecho: true, debeCentavos: 0 }],
    });
    expect(await como().intenta(deshacerOperacion, { operacionId })).toMatchObject({ ok: false });
  });

  it('dice de qué insumo no regresó el costo, porque otra compra ya lo cambió', async () => {
    const { cajaId } = await abrir();
    const { operacionId } = await llena(cajaId);
    const { id } = llamado((await inventario()).insumos, 'Jitomate');
    await compra({ proveedor: { nuevo: 'El Campo' }, renglones: [renglon(id, '1000', 9_000)], pagos: [transferencia(9_000)] });
    const { costo } = llamado((await inventario()).insumos, 'Jitomate');
    expect(await como().hace(deshacerOperacion, { operacionId })).toMatchObject({
      seQuedaron: [{ id, nombre: 'Jitomate', porque: 'cambio' }],
    });
    expect(llamado((await inventario()).insumos, 'Jitomate')).toMatchObject({ existencia: '6000', costo });
  });

  it('deshechas al revés de como entraron, el costo vuelve al de antes de las dos', async () => {
    const queso = await insumo(s, 'Queso', { hay: '100', costoCentavos: 1_000 });
    const alRato = (minutos: number) => ({ ahora: new Date(AHORA.getTime() + minutos * 60_000) });
    const llega = async (centavos: number, minutos: number) =>
      (
        await como('Gerente', alRato(minutos)).hace(
          registrarCompra,
          nota({ renglones: [renglon(queso, '100', centavos)], pagos: [transferencia(centavos)] }),
        )
      ).operacionId;
    const deshace = (operacionId: string, minutos: number) =>
      como('Gerente', alRato(minutos)).hace(deshacerOperacion, { operacionId });
    const costo = async () => llamado((await inventario()).insumos, 'Queso').costo;
    const [una, dos, tres] = [await llega(2_000, 1), await llega(3_000, 2), await llega(9_000, 3)];
    const conLasTres = await costo();
    await deshace(una, 4);
    await deshace(dos, 5);
    expect(await costo()).toBe(conLasTres);
    await deshace(tres, 6);
    expect(await costo()).toBe(100_000);
    // La que sigue valiendo se queda con el suyo.
    const cuatro = await llega(2_000, 7);
    const conCuatro = await costo();
    await deshace(await llega(5_000, 8), 9);
    expect(await costo()).toBe(conCuatro);
    await deshace(cuatro, 10);
    expect(llamado((await inventario()).insumos, 'Queso')).toMatchObject({ existencia: '100', costo: 100_000 });
  });

  it('si su caja ya se cortó, el dinero entra a la que está abierta y se dice cuál', async () => {
    const { cajaId } = await abrir();
    const { operacionId } = await llena(cajaId);
    await como('Gerente', { aparato: 'caja' }).hace(cerrarCaja, { cajaId, contadoCentavos: 80_000, fondoDeMananaCentavos: 0 });
    expect(await como().intenta(deshacerOperacion, { operacionId })).toMatchObject(regla('CAJA_CERRADA'));
    const otra = await abrir(50_000);
    const { dineroEn } = await como().hace(deshacerOperacion, { operacionId });
    expect(dineroEn).toEqual(expect.any(String));
    expect(await enLaCaja(otra.cajaId)).toBe(70_000);
    // Ahí es dinero que entra: no corrige un gasto que esa caja nunca tuvo.
    const { caja } = await como('Dueña').hace(verCaja, { cajaId: otra.cajaId });
    expect(caja?.movimientos).toMatchObject([{ tipo: 'deposito' }]);
  });

  it('el dinero no entra a la caja de otra sucursal, aunque la digan', async () => {
    const { cajaId } = await abrir();
    const { operacionId } = await llena(cajaId);
    await como('Gerente', { aparato: 'caja' }).hace(cerrarCaja, { cajaId, contadoCentavos: 80_000, fondoDeMananaCentavos: 0 });
    const alla = await abrirAlla();
    const pedido = { operacionId, cajaId: alla.cajaId };
    expect(await como().intenta(deshacerOperacion, pedido)).toMatchObject(regla('CAJA_CERRADA'));
    expect(await como('Dueña').intenta(deshacerOperacion, pedido)).toMatchObject(regla('CAJA_CERRADA'));
    const { caja } = await como('Dueña', { aparato: 'alla' }).hace(verCaja, { cajaId: alla.cajaId });
    expect(caja).toMatchObject({ movimientos: [], corte: { esperadoCentavos: 50_000 } });
  });

  it('desde la caja no se saca el dinero que regresó una nota', async () => {
    const { cajaId } = await abrir();
    const { operacionId } = await llena(cajaId);
    const enLaCajaDel = como('Gerente', { aparato: 'caja' });
    await enLaCajaDel.hace(cerrarCaja, { cajaId, contadoCentavos: 80_000, fondoDeMananaCentavos: 0 });
    const otra = await abrir(50_000);
    await como().hace(deshacerOperacion, { operacionId });
    const { caja } = await como('Dueña').hace(verCaja, { cajaId: otra.cajaId });
    const pedido = { cajaId: otra.cajaId, movimientoId: caja?.movimientos[0]?.id };
    expect(await enLaCajaDel.intenta(deshacerMovimiento, pedido)).toMatchObject(regla('MOVIMIENTO_NO_PERMITIDO'));
    expect(await enLaCaja(otra.cajaId)).toBe(70_000);
  });

  it('desde la caja no se deshace el pago solo: la nota se quedaría pagada', async () => {
    const { cajaId } = await abrir();
    await llena(cajaId);
    const { rows } = await sql<{ id: string }>`
      select id from movimientos_caja where sesion_caja_id = ${cajaId} and tipo = 'gasto'`.execute(obtenerDb());
    const movimientoId = rows[0]?.id;
    expect(
      await como('Gerente', { aparato: 'caja' }).intenta(deshacerMovimiento, { movimientoId }),
    ).toMatchObject({ ok: false });
    expect(await enLaCaja(cajaId)).toBe(80_000);
  });
});

describe('la nota casi llena', () => {
  it('trae lo de siempre con su último precio, y no lo que vino una vez', async () => {
    const tomate = await insumo(s, 'Jitomate');
    const lechuga = await insumo(s, 'Lechuga', { unidad: 'pieza' });
    const caja = { id: null, nombre: 'Caja', trae: '10000' };
    const renglones = [renglon(tomate, '2', 40_000, caja)];
    const pagos = [transferencia(40_000)];
    await compra({ fecha: '2026-03-02', renglones: [...renglones, renglon(lechuga, '4', 8_000)], pagos: [transferencia(48_000)] });
    await compra({ fecha: '2026-03-05', renglones, pagos });
    await compra({ fecha: '2026-03-09', renglones: [renglon(tomate, '3', 66_000, caja)], pagos: [transferencia(66_000)] });
    const [suyo] = (await como().hace(verComprasYGastos, {})).papeles;
    const { rows } = await sql<{ id: string }>`
      select id from proveedores where organizacion_id = ${s.negocio.organizacionId}`.execute(obtenerDb());
    const propuesta = await como().hace(verNotaPropuesta, { proveedorId: rows[0]?.id ?? '' });
    expect(suyo?.fecha).toBe('2026-03-09');
    expect(propuesta).toMatchObject({
      proveedor: { nombre: 'La Huerta', diasDeCredito: 0 },
      renglones: [{ nombre: 'Jitomate', cuantas: '3', ultimoCentavos: 22_000, presentaciones: [{ nombre: 'Caja' }] }],
      cajas: [],
    });
    expect(propuesta.renglones[0]?.presentacionId).toBe(propuesta.renglones[0]?.presentaciones[0]?.id);
  });
});
