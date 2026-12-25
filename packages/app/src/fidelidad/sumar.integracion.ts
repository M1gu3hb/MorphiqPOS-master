import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { atender } from '../pruebas/atender.ts';
import { cobrada, encender, leer, loQueEnsena, noPorque, ponerTarjeta, type TarjetaDePrueba } from '../pruebas/fidelidad.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { descontar } from '../venta/descuento.ts';
import { ponerDelEquipo } from './de-quien-es.ts';
import { DE_FABRICA } from './programa.ts';
import { sumar, sumarAMano, verCuentasPorSumar } from './sumar.ts';
import { verTarjeta } from './ver.ts';

const [SOPA, TACOS, AGUA] = [9_633, 17_201, 5_899];
const DIA = 86_400_000;

let s: Servicio;
let ana: TarjetaDePrueba;
beforeEach(async () => {
  s = await servicioDePrueba();
  ana = await ponerTarjeta(s);
  await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
});
afterAll(cerrarDb);

const suma = (cuentaId: string, { quien = 'Mesera', tarjeta = ana.id, lectura, ...senas }: OtrasSenas & {
  readonly quien?: Quien;
  readonly tarjeta?: string;
  readonly lectura?: string;
} = {}) => s.como(quien, senas).intenta(sumar, { tarjeta, cuentaId, ...(lectura !== undefined && { lectura }) });
const saldoDe = async (tarjeta = ana.id) => (await s.como('Dueña').hace(verTarjeta, { tarjeta })).avance.saldo;
const movimientos = (tarjeta = ana.id) =>
  obtenerDb().selectFrom('fidelidad_movimientos').selectAll().where('tarjeta_id', '=', tarjeta).orderBy('orden').execute();
const PIN = { ok: false, error: { datos: { regla: 'PIN_DE_GERENCIA_REQUERIDO' } } };
const visitas = (minimo: number) => ({ visitas: { ...DE_FABRICA.visitas, minimo } });

describe('sumar una cuenta', () => {
  it('cobrada suma una visita, con lo que se consumió y la regla de ese día', async () => {
    await encender(s, visitas(5_000));
    const cuentaId = await cobrada(s, 1, [['Sopa', 2]]);
    expect(await suma(cuentaId)).toMatchObject({ datos: { cuanto: 1, saldo: 1, gano: [] } });
    expect(await movimientos()).toMatchObject([
      {
        que: 'visita', de: 'visitas', cuanto: 1, cuenta_id: cuentaId, consumo_centavos: BigInt(SOPA * 2),
        regla: { minimo: 5_000 }, como: 'telefono', empleado_id: s.empleo('Mesera'), autoriza_id: null,
        sucursal_id: s.negocio.sucursalId,
      },
    ]);
  });

  it('una cuenta suma una vez: ni en otra tarjeta, ni con dos aparatos a la vez, ni con la misma clave', async () => {
    await encender(s, { topes: { porDia: 5 } });
    const beto = await ponerTarjeta(s, { nombre: 'Beto' });
    const una = await cobrada(s, 1, [['Sopa']]);
    const juntos = await Promise.all([suma(una), suma(una, { tarjeta: beto.id, quien: 'Otro mesero' })]);
    expect(juntos.map((uno) => uno.ok).toSorted()).toEqual([false, true]);
    expect(juntos.find((uno) => !uno.ok)).toMatchObject(noPorque('cuenta-usada'));
    expect((await saldoDe()) + (await saldoDe(beto.id))).toBe(1);

    const otra = await cobrada(s, 2, [['Sopa']]);
    const clave = 'una-sola-vez-la-misma';
    const antes = await saldoDe();
    const [primera, segunda] = [await suma(otra, { clave }), await suma(otra, { clave })];
    expect(primera).toMatchObject({ ok: true });
    expect(segunda).toMatchObject({ datos: primera.ok ? primera.datos : null });
    expect(await saldoDe()).toBe(antes + 1);
  });

  it('sin pagar, a medias, vieja o de otra sucursal, no', async () => {
    await encender(s);
    const { id: abierta, totalCentavos } = await atender(s, 1, [['Sopa', 2]]);
    expect(await suma(abierta)).toMatchObject(noPorque('sin-cuenta'));
    await s.como('Cajero', { aparato: 'caja' }).hace(cobrar, {
      cuentaId: abierta, totalCentavos, abono: true, pagos: [{ metodo: 'efectivo', montoCentavos: 5_000 }],
    });
    expect(await suma(abierta)).toMatchObject(noPorque('sin-cuenta'));
    const cuentaId = await cobrada(s, 2, [['Sopa']]);
    expect(await suma(cuentaId, { ahora: new Date(Date.now() + 3 * DIA + 60_000) })).toMatchObject(noPorque('cuenta-vieja'));
    expect(await suma(cuentaId, { aparato: 'alla' })).toMatchObject(noPorque('sin-cuenta'));
    expect(await suma(cuentaId, { tarjeta: crypto.randomUUID() })).toMatchObject(noPorque('sin-tarjeta'));
    expect(await movimientos()).toEqual([]);
    expect(await suma(cuentaId, { ahora: new Date(Date.now() + 3 * DIA - 60_000) })).toMatchObject({ ok: true });
  });

  it('con el mínimo dice cuánto falta, y lo que no cuenta no cuenta', async () => {
    await encender(s, visitas(SOPA + 1));
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    expect(await suma(cuentaId)).toMatchObject(noPorque('no-llega', 1));
    const { categoria_id: bebidas } = await obtenerDb()
      .selectFrom('productos').select('categoria_id').where('id', '=', s.platillo('Agua')).executeTakeFirstOrThrow();
    await encender(s, { fuera: [bebidas ?? ''], topes: { porDia: 5 } });
    const agua = await cobrada(s, 2, [['Agua']]);
    expect(await suma(agua)).toMatchObject(noPorque('no-cuenta'));
    const mixta = await cobrada(s, 3, [['Agua'], ['Tacos']]);
    expect(await suma(mixta)).toMatchObject({ ok: true });
    expect((await movimientos()).at(-1)?.consumo_centavos).toBe(BigInt(TACOS));
  });

  it('las cortesías no cuentan, y con descuento sólo si el negocio quiere', async () => {
    await encender(s, { ...visitas(SOPA), topes: { porDia: 5 } });
    const conCortesia = await atender(s, 1, [['Sopa'], ['Agua']]);
    const agua = conCortesia.renglones.find((uno) => uno.importeCentavos === AGUA);
    await s.como('Gerente').hace(ponerCortesia, {
      cuentaId: conCortesia.id, lineaId: agua?.id ?? '', cortesia: { motivo: 'Cumpleaños' },
    });
    const paga = async (cuentaId: string, totalCentavos: number) =>
      s.como('Cajero', { aparato: 'caja' }).hace(cobrar, {
        cuentaId, totalCentavos, pagos: [{ metodo: 'efectivo', montoCentavos: totalCentavos }],
      });
    await paga(conCortesia.id, SOPA);
    expect(await suma(conCortesia.id)).toMatchObject({ ok: true });
    expect((await movimientos()).at(-1)?.consumo_centavos).toBe(BigInt(SOPA));

    const conDescuento = await atender(s, 2, [['Tacos', 2]]);
    const { cuenta } = await s.como('Gerente').hace(descontar, {
      cuentaId: conDescuento.id, descuento: { tipo: 'porcentaje', valor: 1_000, motivo: 'Frecuente' },
    });
    await paga(conDescuento.id, cuenta.totalCentavos);
    await encender(s, { conDescuento: false, topes: { porDia: 5 } });
    expect(await suma(conDescuento.id)).toMatchObject(noPorque('no-cuenta'));
    await encender(s, { topes: { porDia: 5 } });
    expect(await suma(conDescuento.id)).toMatchObject({ ok: true });
    expect((await movimientos()).at(-1)?.consumo_centavos).toBe(BigInt(cuenta.totalCentavos));
  });

  it('la propina no cuenta', async () => {
    await encender(s, visitas(SOPA + 1));
    const { id: cuentaId, totalCentavos } = await atender(s, 1, [['Sopa']]);
    await s.como('Cajero', { aparato: 'caja' }).hace(cobrar, {
      cuentaId, totalCentavos, pagos: [{ metodo: 'tarjeta', montoCentavos: totalCentavos, propinaCentavos: 2_000 }],
    });
    expect(await suma(cuentaId)).toMatchObject(noPorque('no-llega', 1));
  });

  it('hasta el tope de un día, y al día siguiente otra vez', async () => {
    await encender(s);
    const [una, otra] = [await cobrada(s, 1, [['Sopa']]), await cobrada(s, 2, [['Sopa']])];
    expect(await suma(una)).toMatchObject({ ok: true });
    expect(await suma(otra)).toMatchObject(noPorque('tope-dia', 1));
    expect(await suma(otra, { ahora: new Date(Date.now() + DIA) })).toMatchObject({ datos: { saldo: 2 } });
  });

  it('la de alguien del equipo la autoriza gerencia, y nunca su dueño: ni la que es suya, ni la de su teléfono', async () => {
    await encender(s, { topes: { porDia: 5 } });
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    await s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId: s.empleo('Mesera') });
    expect(await suma(cuentaId)).toMatchObject(noPorque('es-tuya'));
    expect(await suma(cuentaId, { autoriza: 'Gerente' })).toMatchObject(noPorque('es-tuya'));
    expect(await suma(cuentaId, { quien: 'Otro mesero' })).toMatchObject(PIN);
    expect(await suma(cuentaId, { quien: 'Otro mesero', autoriza: 'Gerente' })).toMatchObject({ ok: true });
    expect(await movimientos()).toMatchObject([{ empleado_id: s.empleo('Otro mesero'), autoriza_id: s.empleo('Gerente') }]);

    const suya = await ponerTarjeta(s, { nombre: 'Con otro nombre' });
    const { persona_id } = await obtenerDb()
      .selectFrom('empleos').select('persona_id').where('id', '=', s.empleo('Otro mesero')).executeTakeFirstOrThrow();
    const suTelefono = `+52 1 ${suya.telefono.slice(0, 2)} ${suya.telefono.slice(2)}`;
    await obtenerDb().updateTable('personas').set({ telefono: suTelefono }).where('id', '=', persona_id).execute();
    const otra = await cobrada(s, 2, [['Sopa']]);
    expect(await suma(otra, { quien: 'Otro mesero', tarjeta: suya.id })).toMatchObject(noPorque('es-tuya'));
    expect(await suma(otra, { tarjeta: suya.id })).toMatchObject(PIN);
    expect(await suma(otra, { quien: 'Gerente', tarjeta: suya.id })).toMatchObject({ ok: true });
  });

  it('la dueña, si es la única de gerencia, suma en la suya con su PIN, y queda anotado; a mano, no', async () => {
    await encender(s, { topes: { porDia: 5 } });
    const [una, otra] = [await cobrada(s, 1, [['Sopa']]), await cobrada(s, 2, [['Sopa']])];
    await s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId: s.empleo('Dueña') });
    expect(await suma(una, { quien: 'Dueña', autoriza: 'Dueña' })).toMatchObject(noPorque('es-tuya'));
    await obtenerDb().updateTable('empleos').set({ activo: false }).where('id', '=', s.empleo('Gerente')).execute();
    expect(await suma(una, { quien: 'Dueña' })).toMatchObject(PIN);
    expect(await suma(una, { quien: 'Dueña', autoriza: 'Dueña' })).toMatchObject({ datos: { saldo: 1 } });
    expect(await suma(otra, { autoriza: 'Dueña' })).toMatchObject({ datos: { saldo: 2 } });
    expect(await movimientos()).toMatchObject([
      { empleado_id: s.empleo('Dueña'), autoriza_id: s.empleo('Dueña') },
      { empleado_id: s.empleo('Mesera'), autoriza_id: s.empleo('Dueña') },
    ]);
    const anotado = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'fidelidad.sumar')
      .where('entidad_id', '=', ana.id)
      .execute();
    expect(anotado.map(({ payload }) => payload)).toMatchObject([{ enLaSuya: true }, { enLaSuya: true }]);
    const aMano = { tarjeta: ana.id, cuanto: 1, motivo: 'Tarjeta de papel' };
    expect(await s.como('Dueña', { autoriza: 'Dueña' }).intenta(sumarAMano, aMano)).toMatchObject(noPorque('es-tuya'));
  });

  it('dice cómo se encontró la tarjeta, y la lectura de otra persona no vale', async () => {
    await encender(s, { topes: { porDia: 5 } });
    const deTodos = [await cobrada(s, 1, [['Sopa']]), await cobrada(s, 2, [['Sopa']]), await cobrada(s, 3, [['Sopa']])];
    const { lectura } = await s.como('Mesera').hace(leer, { texto: loQueEnsena(s, ana) });
    const { lectura: fija } = await s.como('Mesera').hace(leer, { texto: `MF1.${ana.llave}.A` });
    await suma(deTodos[0] ?? '', { lectura });
    await suma(deTodos[1] ?? '', { lectura: fija });
    await suma(deTodos[2] ?? '', { lectura, quien: 'Otro mesero' });
    expect((await movimientos()).map((uno) => uno.como)).toEqual(['codigo', 'fijo', 'telefono']);
  });

  it('con puntos suma por lo que se consume', async () => {
    await encender(s, { como: 'puntos', puntos: { ...DE_FABRICA.puntos, porCada: 5_000, da: 3 } });
    const cuentaId = await cobrada(s, 1, [['Tacos']]);
    expect(await suma(cuentaId)).toMatchObject({ datos: { cuanto: 9, saldo: 9, gano: [] } });
    expect(await movimientos()).toMatchObject([{ que: 'puntos', regla: { porCada: 5_000, da: 3 } }]);
  });

  it('llega a un premio, llena la tarjeta y empieza otra', async () => {
    await encender(s);
    const mano = (cuanto: number) =>
      s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto, motivo: 'Tarjeta de papel' });
    await mano(3);
    const cuentaId = await cobrada(s, 1, [['Sopa']]);
    expect(await suma(cuentaId)).toMatchObject({ datos: { saldo: 4, gano: [{ id: 'cafe', nombre: 'Café de olla', en: 4 }] } });
    await mano(3);
    expect(await mano(2)).toMatchObject({ saldo: 1, gano: [{ id: 'postre' }] });
    const { avance } = await s.como('Mesera').hace(verTarjeta, { tarjeta: ana.id });
    expect(avance.ganados.map(({ premio }) => premio.id)).toEqual(['cafe', 'postre']);
    expect((await movimientos()).map((uno) => uno.que)).toEqual(['mano', 'visita', 'gana', 'mano', 'mano', 'gana', 'llena']);
  });

  it('lo que venció se escribe aparte, sin nombre de nadie, y se empieza de cero', async () => {
    await encender(s, { caduca: 3 });
    await s.como('Gerente').hace(sumarAMano, { tarjeta: ana.id, cuanto: 3, motivo: 'Tarjeta de papel' });
    const ahora = new Date(Date.now() + 100 * DIA);
    const deNuevo = await s.como('Gerente', { ahora }).hace(sumarAMano, { tarjeta: ana.id, cuanto: 1, motivo: 'Volvió hoy' });
    expect(deNuevo).toMatchObject({ saldo: 1 });
    const todos = await movimientos();
    expect(todos.map(({ que, cuanto, empleado_id }) => [que, cuanto, empleado_id === null])).toEqual([
      ['mano', 3, false], ['caduca', -3, true], ['mano', 1, false],
    ]);
    expect(todos[1]?.grupo_id).not.toBe(todos[2]?.grupo_id);
  });

  it('enseña las cuentas que faltan por sumar, sólo las de aquí', async () => {
    await encender(s, visitas(SOPA + 1));
    const [poca, mucha, sumada] = [
      await cobrada(s, 1, [['Sopa']]), await cobrada(s, 2, [['Tacos']]), await cobrada(s, 3, [['Tacos']]),
    ];
    await suma(sumada);
    await atender(s, 4, [['Sopa']]);
    const lista = await s.como('Mesera').hace(verCuentasPorSumar, {});
    expect(lista).toMatchObject([
      { cuentaId: mucha, mesa: 2, consumoCentavos: TACOS, suma: 1 },
      { cuentaId: poca, mesa: 1, consumoCentavos: SOPA, suma: 0 },
    ]);
    expect(await s.como('Mesera', { aparato: 'alla' }).hace(verCuentasPorSumar, {})).toEqual([]);
    const enCuatroDias = { ahora: new Date(Date.now() + 4 * DIA) };
    expect(await s.como('Mesera', enCuatroDias).hace(verCuentasPorSumar, {})).toEqual([]);
  });
});

describe('sumar a mano', () => {
  const mano = (quien: Quien, cuanto = 1, { tarjeta = ana.id, ...senas }: OtrasSenas & { readonly tarjeta?: string } = {}) =>
    s.como(quien, senas).intenta(sumarAMano, { tarjeta, cuanto, motivo: 'No traía su teléfono' });

  it('la caja sola, una y poco; lo demás con el PIN de gerencia; nadie más del tope', async () => {
    await encender(s);
    expect(await mano('Mesera')).toMatchObject(PIN);
    expect(await mano('Cajero', 2)).toMatchObject(PIN);
    expect(await mano('Cajero')).toMatchObject({ datos: { saldo: 1 } });
    expect(await mano('Cajero')).toMatchObject(PIN);
    expect(await mano('Mesera', 2, { autoriza: 'Gerente' })).toMatchObject({ datos: { saldo: 3 } });
    expect(await mano('Dueña', 4)).toMatchObject(noPorque('tope-mano', 3));
    expect(await movimientos()).toMatchObject([
      { que: 'mano', motivo: 'No traía su teléfono', empleado_id: s.empleo('Cajero'), autoriza_id: null },
      { empleado_id: s.empleo('Mesera'), autoriza_id: s.empleo('Gerente') },
    ]);
  });

  it('la misma persona, cinco tarjetas al día', async () => {
    await encender(s);
    for (let cual = 0; cual < 5; cual += 1) {
      const { id: tarjeta } = await ponerTarjeta(s, { nombre: `Cliente ${String(cual)}` });
      expect(await mano('Cajero', 1, { tarjeta })).toMatchObject({ ok: true });
    }
    expect(await mano('Cajero')).toMatchObject(PIN);
  });

  it('ni a la propia ni a la de quien lo autoriza', async () => {
    await encender(s);
    const de = (empleadoId: string) => s.como('Dueña').hace(ponerDelEquipo, { tarjeta: ana.id, empleadoId });
    await de(s.empleo('Gerente'));
    // La caja sola no: es de alguien del equipo.
    expect(await mano('Cajero')).toMatchObject(PIN);
    expect(await mano('Gerente')).toMatchObject(noPorque('es-tuya'));
    expect(await mano('Mesera', 1, { autoriza: 'Gerente' })).toMatchObject(noPorque('es-tuya'));
    expect(await mano('Mesera', 1, { autoriza: 'Dueña' })).toMatchObject({ ok: true });
  });

  it('sin motivo no', async () => {
    await encender(s);
    const sin = { tarjeta: ana.id, cuanto: 1, motivo: ' a ' };
    expect(await s.como('Dueña').intenta(sumarAMano, sin)).toMatchObject({ error: { codigo: 'ENTRADA_INVALIDA' } });
  });
});
