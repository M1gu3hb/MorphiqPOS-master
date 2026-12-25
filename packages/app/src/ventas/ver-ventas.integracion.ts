import { randomUUID } from 'node:crypto';

import type { VentaEnLista, VentasEnPantalla } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { diaAnterior } from '@morphiqpos/domain/tiempo';
import { sql } from 'kysely';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { liberarMesa } from '../mesas/soltar.ts';
import { sacarDelGrupo } from '../mesas/sacar-del-grupo.ts';
import { separarMesas, unirMesas } from '../mesas/unir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { atender } from '../pruebas/atender.ts';
import { servicioDePrueba, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { devolverPago } from '../venta/devolver-pago.ts';
import { verVentas } from './ver-ventas.ts';

afterAll(cerrarDb);

const SOPA = 9_633;
const AGUA = 5_899;
const TACOS = 17_201;
/** Lo de la mesa 1. */
const CONSUMO = TACOS + 2 * AGUA;

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
  await cajero().hace(abrirCaja, { fondoCentavos: 500_000 });
});

const cajero = () => s.como('Cajero', { aparato: 'caja' });
type Pide = Parameters<typeof verVentas.entrada.parse>[0] & object;

async function ver(pide: Pide = {}, quien: Quien = 'Gerente'): Promise<VentasEnPantalla> {
  const vistas = await s.como(quien).hace(verVentas, pide);
  if ('igual' in vistas) throw new Error('Contestó que sigue igual.');
  return vistas;
}
const cobrarla = async (
  cuentaId: string,
  montoCentavos: number,
  metodo: 'efectivo' | 'tarjeta' | 'transferencia' = 'efectivo',
  propinaCentavos = 0,
) =>
  (
    await cajero().hace(cobrar, {
      cuentaId,
      totalCentavos: montoCentavos,
      pagos: [{ metodo, montoCentavos, propinaCentavos }],
    })
  ).cuenta;
const moverA = (cuentaId: string, cuando: string) =>
  obtenerDb()
    .updateTable('ordenes')
    .set({ created_at: new Date(cuando), cerrada_en: new Date(cuando) })
    .where('id', '=', cuentaId)
    .execute();
const mesasDe = ({ ventas }: VentasEnPantalla) => ventas.flatMap(({ mesas }) => mesas);

/** Mesa 1, cobrada en efectivo con propina; mesa 2, con tarjeta; mesa 3, abierta; y un pedido para llevar. */
async function unDia() {
  const uno = await atender(s, 1, [['Agua', 2], ['Tacos']]);
  const dos = await atender(s, 2, [['Sopa']]);
  const tres = await atender(s, 3, [['Agua']]);
  const llevar = await cajero().hace(abrirParaLlevar, { nombre: 'José Peña', telefono: '993 123 4567' });
  await cajero().hace(guardarRenglones, {
    cuentaId: llevar.id,
    agregar: [{ productoId: s.platillo('Dulces'), cantidad: 1 }],
  });
  const primera = await cobrarla(uno.id, CONSUMO, 'efectivo', 5_000);
  const segunda = await cobrarla(dos.id, SOPA, 'tarjeta');
  return { uno: primera, dos: segunda, tres, llevar };
}

describe('las ventas de hoy', () => {
  it('las abiertas primero y luego la más reciente, con lo justo para reconocerlas', async () => {
    const { uno, dos, tres, llevar } = await unDia();
    const { ventas, ...lista } = await ver();
    expect(ventas.map((una) => una.cuentaId)).toEqual([llevar.id, tres.id, dos.id, uno.id]);
    expect(ventas.at(-1)).toEqual({
      cuentaId: uno.id,
      folio: uno.folio,
      estado: 'cobrada',
      mesas: [1],
      paraLlevar: null,
      cuando: expect.stringMatching(/^\d{4}-.*Z$/),
      atiende: 'Mesera',
      cobro: 'Cajero',
      totalCentavos: CONSUMO,
      propinaCentavos: 5_000,
      faltaCentavos: 0,
      devueltoCentavos: 0,
      propinaDevueltaCentavos: 0,
      metodos: ['efectivo'],
      dice: '2 Agua, Tacos',
      coincide: [],
    } satisfies VentaEnLista);
    expect(uno.folio).not.toBe('');
    // Sin cobrar no tiene folio, ni quién la cobró.
    expect(ventas[0]).toMatchObject({
      folio: '',
      estado: 'abierta',
      mesas: [],
      paraLlevar: { numero: 1, nombre: 'José Peña' },
      cobro: null,
      faltaCentavos: 1_500,
    });
    expect(lista).toMatchObject({
      alcance: 'todas',
      dia: expect.stringMatching(/^\d{4}-\d\d-\d\d$/),
      siguiente: null,
      suman: {
        cuantas: 4,
        cobradoCentavos: CONSUMO + SOPA,
        propinaCentavos: 5_000,
        devueltoCentavos: 0,
        propinaDevueltaCentavos: 0,
        porCobrarCentavos: AGUA + 1_500,
        porEstado: { abierta: 2, cobrada: 2, parte: 0, devuelta: 0, cancelada: 0 },
      },
    });
  });

  it('una mesa sin nada pedido no es una venta; la que se canceló con lo que tenía, sí', async () => {
    await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(4), personas: 2 });
    const { id, renglones } = await atender(s, 5, [['Sopa']]);
    await s.como('Mesera', { autoriza: 'Gerente' }).hace(cancelarRenglon, {
      cuentaId: id,
      lineaId: renglones[0]?.id ?? '',
      motivo: 'Se fueron',
    });
    expect((await ver()).ventas).toEqual([]);
    await s.como('Mesera').hace(liberarMesa, { mesaId: s.mesa(5) });
    const { ventas, suman } = await ver();
    expect(ventas).toMatchObject([{ cuentaId: id, estado: 'cancelada', dice: 'Sopa', faltaCentavos: 0 }]);
    expect(suman).toMatchObject({ cuantas: 1, cobradoCentavos: 0, porCobrarCentavos: 0 });
  });

  it('de dos mesas unidas dice las dos, y se encuentra por cualquiera', async () => {
    await atender(s, 1, [['Sopa']]);
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    for (const busca of ['', 'mesa 1', 'mesa 2']) expect(mesasDe(await ver({ busca }))).toEqual([1, 2]);
  });

  it('ya cobrada sigue diciendo con cuáles iba: primero la de la cuenta, y no la que ya se había separado', async () => {
    const mesera = s.como('Mesera');
    const { id, totalCentavos } = await atender(s, 3, [['Sopa']]);
    for (const otra of [1, 2, 4]) await mesera.hace(unirMesas, { mesas: [s.mesa(3), s.mesa(otra)] });
    await mesera.hace(sacarDelGrupo, { mesaId: s.mesa(2) });
    await cobrarla(id, totalCentavos);
    for (const busca of ['', 'mesa 3', 'mesa 4']) expect(mesasDe(await ver({ busca }))).toEqual([3, 1, 4]);
    expect((await ver({ busca: 'mesa 2' })).ventas).toEqual([]);

    const sola = await atender(s, 5, [['Agua']]);
    await mesera.hace(unirMesas, { mesas: [s.mesa(5), s.mesa(2)] });
    await mesera.hace(separarMesas, { mesaId: s.mesa(5) });
    await cobrarla(sola.id, sola.totalCentavos);
    expect((await ver({})).ventas[0]?.mesas).toEqual([5]);
  });

  it('las pestañas: sólo las de un estado, sin que cambien los números de las otras', async () => {
    await unDia();
    const { ventas, suman } = await ver({ estado: 'cobrada' });
    expect(ventas.map(({ mesas }) => mesas)).toEqual([[2], [1]]);
    expect(suman).toMatchObject({ cuantas: 2, porCobrarCentavos: 0, porEstado: { abierta: 2, cobrada: 2 } });
  });

  it('con la última huella contesta que sigue igual, hasta que algo cambia', async () => {
    const { tres } = await unDia();
    const { huella } = await ver();
    expect(await s.como('Gerente').hace(verVentas, { huella })).toEqual({ igual: true });
    await cobrarla(tres.id, AGUA);
    expect((await ver({ huella })).suman.cuantas).toBe(4);
  });
});

describe('lo que se devolvió', () => {
  it('la que se canceló ya cobrada: cuánto se regresó, aparte la propina', async () => {
    const { uno } = await unDia();
    await s.como('Cajero', { aparato: 'caja', autoriza: 'Gerente' }).hace(cancelarCobro, {
      cuentaId: uno.id,
      motivo: 'No era su mesa',
    });
    const { ventas, suman } = await ver({ estado: 'devuelta' });
    expect(ventas).toMatchObject([
      {
        cuentaId: uno.id,
        totalCentavos: CONSUMO,
        propinaCentavos: 5_000,
        devueltoCentavos: CONSUMO,
        propinaDevueltaCentavos: 5_000,
        metodos: ['efectivo'],
      },
    ]);
    expect(suman).toMatchObject({
      cobradoCentavos: CONSUMO,
      propinaCentavos: 5_000,
      devueltoCentavos: CONSUMO,
      propinaDevueltaCentavos: 5_000,
    });
  });

  it('lo que se regresó ese día va aparte, de quien pregunta; buscando o filtrando no se dice', async () => {
    const { uno } = await unDia();
    await s.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId: uno.id, motivo: 'Se cobró mal' });
    const todo = { consumoCentavos: CONSUMO, propinaCentavos: 5_000 };
    const nada = { consumoCentavos: 0, propinaCentavos: 0 };
    const { dia, suman } = await ver();
    expect(suman.regresadoEseDia).toEqual(todo);
    expect((await ver({}, 'Mesera')).suman.regresadoEseDia).toEqual(todo);
    expect((await ver({}, 'Otro mesero')).suman.regresadoEseDia).toEqual(nada);
    expect((await ver({ dia: diaAnterior(dia ?? '') })).suman.regresadoEseDia).toEqual(nada);
    for (const pide of [{ busca: 'tacos' }, { busca: 'hoy tacos' }, { estado: 'devuelta' }] as const) {
      expect((await ver(pide)).suman.regresadoEseDia).toBeNull();
    }
  });

  it('un abono que se quitó y se volvió a cobrar no es una devolución, ni cuenta su forma de pago', async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    const { cuenta } = await cajero().hace(cobrar, {
      cuentaId: id,
      totalCentavos: SOPA,
      pagos: [{ metodo: 'efectivo', montoCentavos: 1_000, propinaCentavos: 300 }],
      abono: true,
    });
    expect((await ver()).ventas).toMatchObject([{ estado: 'abierta', faltaCentavos: SOPA - 1_000, cobro: null }]);
    await cajero().hace(devolverPago, { cuentaId: id, pagoId: cuenta.pagos[0]?.id ?? '' });
    expect((await ver()).ventas).toMatchObject([{ faltaCentavos: SOPA, propinaCentavos: 0, metodos: [] }]);
    await cobrarla(id, SOPA, 'tarjeta');
    expect((await ver()).ventas).toMatchObject([
      { estado: 'cobrada', propinaCentavos: 0, devueltoCentavos: 0, propinaDevueltaCentavos: 0, metodos: ['tarjeta'] },
    ]);
  });
});

describe('encontrar una', () => {
  it('por lo que se recuerde de ella, y dice en qué coincidió', async () => {
    const { uno, dos } = await unDia();
    const casos: readonly (readonly [string, readonly (number | 'llevar')[], readonly string[]])[] = [
      // Es también el número de la bolsa: primero va el folio.
      [uno.folio, [1, 'llevar'], ['folio']],
      ['mesa 1', [1], ['mesa']],
      ['289.99', [1], ['monto']],
      ['$289', [1], ['monto']],
      // Con su propina.
      ['339.99', [1], ['monto']],
      ['taco', [1], ['platillo']],
      ['TACOS agua', [1], ['platillo']],
      ['tarjeta', [2], ['forma']],
      ['cajero sopa', [2], ['persona', 'platillo']],
      ['mesera agua', [1, 3], ['persona', 'platillo']],
      ['pena', ['llevar'], ['persona']],
      ['josé peña dulces', ['llevar'], ['persona', 'platillo']],
      ['bolsa 1', ['llevar'], ['mesa']],
      ['993 123 4567', ['llevar'], ['telefono']],
      ['4567', ['llevar'], ['telefono']],
      ['mesa 1 tarjeta', [], []],
      ['mesa 9', [], []],
      ['acos', [], []],
      ['t', [], []],
      ['%', [1, 2, 3, 'llevar'], []],
      ['nadie', [], []],
    ];
    for (const [busca, mesas, coincide] of casos) {
      const { ventas } = await ver({ busca });
      const halladas = ventas.flatMap<number | string>((una) => (una.paraLlevar === null ? una.mesas : ['llevar']));
      expect([busca, halladas.toSorted()]).toEqual([busca, mesas]);
      expect([busca, ventas[0]?.coincide ?? []]).toEqual([busca, coincide]);
    }
    expect(dos.folio).not.toBe(uno.folio);
  });

  it('el platillo que se buscó va primero, y no cuenta el que se canceló', async () => {
    const { id, renglones } = await atender(s, 1, [['Agua'], ['Sopa'], ['Dulces'], ['Tacos']]);
    expect((await ver({ busca: 'tacos' })).ventas).toMatchObject([{ dice: 'Tacos, Agua, Sopa y 1 más' }]);
    await s.como('Mesera', { autoriza: 'Gerente' }).hace(cancelarRenglon, {
      cuentaId: id,
      lineaId: renglones.find(({ nombre }) => nombre === 'Tacos')?.id ?? '',
      motivo: 'Ya no quiso',
    });
    expect((await ver({ busca: 'tacos' })).ventas).toEqual([]);
    expect((await ver({ busca: 'dulces' })).ventas).toMatchObject([{ cuentaId: id, dice: 'Dulces, Agua, Sopa' }]);
  });

  it('un número suelto: primero el folio, luego la mesa, luego el monto', async () => {
    const mesa1 = await atender(s, 1, [['Sopa']]);
    const mesa2 = await atender(s, 2, [['Sopa']]);
    const mesa3 = await atender(s, 3, [['Agua']]);
    const db = obtenerDb();
    await db.updateTable('mesas').set({ numero: 96 }).where('id', '=', s.mesa(3)).execute();
    for (const [{ id }, monto] of [[mesa1, SOPA], [mesa2, SOPA], [mesa3, AGUA]] as const) await cobrarla(id, monto);
    await db.updateTable('ordenes').set({ folio: 96n }).where('id', '=', mesa2.id).execute();
    const { ventas } = await ver({ busca: '96' });
    expect(ventas.map(({ cuentaId, coincide }) => [cuentaId, coincide])).toEqual([
      [mesa2.id, ['folio']],
      [mesa3.id, ['mesa']],
      [mesa1.id, ['monto']],
    ]);
    // De dos cifras, sólo el folio completo: si no, saldría en uno de cada cien.
    await db.updateTable('ordenes').set({ folio: 1096n }).where('id', '=', mesa2.id).execute();
    expect((await ver({ busca: '96' })).ventas[0]?.coincide).toEqual(['mesa']);
    for (const busca of ['1096', 'mp-1096']) {
      const [primera] = (await ver({ busca })).ventas;
      expect([busca, primera?.cuentaId, primera?.coincide]).toEqual([busca, mesa2.id, ['folio']]);
    }
  });

  it('sin día busca en todo lo que ha habido; con «ayer», sólo en ayer', async () => {
    const { uno, dos } = await unDia();
    await moverA(uno.id, '2026-03-14T18:00:00Z');
    await moverA(dos.id, new Date(Date.now() - 24 * 3_600_000).toISOString());
    expect(mesasDe(await ver())).toEqual([3]);
    expect(mesasDe(await ver({ busca: 'tacos' }))).toEqual([1]);
    expect(await ver({ busca: 'tacos' })).toMatchObject({ dia: null });
    expect(mesasDe(await ver({ busca: 'ayer' }))).toEqual([2]);
    expect(mesasDe(await ver({ busca: 'tacos ayer' }))).toEqual([]);
    expect(mesasDe(await ver({ busca: 'tacos', dia: '2026-03-14' }))).toEqual([1]);
    expect(mesasDe(await ver({ busca: 'tacos', dia: '2026-03-13' }))).toEqual([]);
  });

  it('el día empieza a la hora del negocio, no a medianoche', async () => {
    const { uno, dos } = await unDia();
    // Tabasco va seis horas atrás: son las 04:59 y las 05:00 del 15.
    await moverA(uno.id, '2026-03-15T10:59:59.999Z');
    await moverA(dos.id, '2026-03-15T11:00:00Z');
    expect(mesasDe(await ver({ dia: '2026-03-14' }))).toEqual([1]);
    expect(mesasDe(await ver({ dia: '2026-03-15' }))).toEqual([2]);
  });
});

describe('de cuarenta en cuarenta', () => {
  it('cada página sigue donde se quedó la otra, sin repetir ni saltarse ninguna', async () => {
    const { uno } = await unDia();
    // Tres por cada instante: el desempate también tiene que seguir donde iba.
    await sql`
      with copia as (
        insert into ordenes (id, organizacion_id, sucursal_id, serie, folio, estrategia_captura, estrategia_cumplimiento,
                             estado, total_centavos, canal, created_at, cerrada_en)
        select gen_random_uuid(), o.organizacion_id, o.sucursal_id, o.serie, 1000 + n, o.estrategia_captura,
               o.estrategia_cumplimiento, 'pagada', 100, o.canal, o.created_at,
               o.created_at + interval '1 microsecond' * (n / 3)
          from ordenes o, generate_series(1, 85) n where o.id = ${uno.id}
        returning id, organizacion_id)
      insert into orden_lineas (orden_id, organizacion_id, producto_nombre, cantidad, unidad,
                                precio_unitario_centavos, subtotal_centavos, total_centavos)
      select id, organizacion_id, 'Copia', 1, 'pieza', 100, 100, 100 from copia
    `.execute(obtenerDb());
    const vistas: string[] = [];
    const tamanos: number[] = [];
    let despuesDe: string | null = null;
    do {
      const { ventas, siguiente, suman }: VentasEnPantalla = await ver(despuesDe === null ? {} : { despuesDe });
      vistas.push(...ventas.map((una) => una.cuentaId));
      tamanos.push(ventas.length);
      expect(suman).toMatchObject({ cuantas: 89, porEstado: { cobrada: 87, abierta: 2 } });
      despuesDe = siguiente;
    } while (despuesDe !== null && tamanos.length < 5);
    expect(tamanos).toEqual([40, 40, 9]);
    expect(new Set(vistas).size).toBe(89);
  });

  it('desde un lugar que no se entiende, no', async () => {
    for (const despuesDe of ['', 'algo', `1_2026-13-45T99:00:00.000000Z_${randomUUID()}`, `1_x_${randomUUID()}`]) {
      expect(await s.como('Gerente').intenta(verVentas, { despuesDe })).toMatchObject({
        ok: false,
        error: { codigo: 'ENTRADA_INVALIDA' },
      });
    }
  });
});

describe('quién ve qué', () => {
  it('cada mesero, las que atendió o cobró', async () => {
    await unDia();
    expect(await ver({}, 'Mesera')).toMatchObject({ alcance: 'suyas', suman: { cuantas: 3 } });
    const { ventas, suman } = await ver({ busca: 'sopa' }, 'Otro mesero');
    expect(ventas).toEqual([]);
    expect(suman).toMatchObject({ cuantas: 0, cobradoCentavos: 0, porEstado: { cobrada: 0 } });
  });

  it('la caja, sólo lo de hoy, aunque busque otra cosa', async () => {
    const { uno } = await unDia();
    await moverA(uno.id, '2026-03-14T18:00:00Z');
    expect(await ver({}, 'Cajero')).toMatchObject({ alcance: 'hoy', suman: { cuantas: 3 } });
    for (const pide of [{ busca: 'tacos' }, { busca: 'tacos ayer' }, { dia: '2026-03-14' }]) {
      expect(await ver(pide, 'Cajero')).toMatchObject({ ventas: [], siguiente: null, suman: { cuantas: 0 } });
    }
    expect(mesasDe(await ver({ dia: '2026-03-14' }, 'Dueña'))).toEqual([1]);
  });

  it('la cocina no entra', async () => {
    expect(await s.como('Cocinero').intenta(verVentas, {})).toMatchObject({
      ok: false,
      error: { codigo: 'SIN_PERMISO' },
    });
  });

  it('nada de otra sucursal ni de otro negocio', async () => {
    const { uno } = await unDia();
    const otro = await servicioDePrueba();
    expect((await otro.como('Dueña').hace(verVentas, { busca: 'tacos' })) as VentasEnPantalla).toMatchObject({
      ventas: [],
      suman: { cuantas: 0 },
    });
    await obtenerDb()
      .updateTable('ordenes')
      .set({ sucursal_id: s.ajena.sucursalId, mesa_id: null })
      .where('id', '=', uno.id)
      .execute();
    expect((await ver({ busca: 'tacos' }, 'Dueña')).ventas).toEqual([]);
  });

  it('las de una caja, y no las de otra', async () => {
    await unDia();
    const { id: cajaId } = await obtenerDb()
      .selectFrom('sesiones_caja')
      .select('id')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .executeTakeFirstOrThrow();
    expect(mesasDe(await ver({ cajaId }))).toEqual([2, 1]);
    const otro = await servicioDePrueba();
    expect(await otro.como('Dueña').hace(verVentas, { cajaId })).toMatchObject({ ventas: [], suman: { cuantas: 0 } });
  });
});
