import { cerrarDb, conTransaccion, obtenerDb, repoCuentas } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { moverCaja } from '../caja/mover.ts';
import { verCaja } from '../caja/ver.ts';
import { moverPlatillos } from '../cocina/mover.ts';
import { verCocina } from '../cocina/ver.ts';
import { unirMesas } from '../mesas/unir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { cancelarCobro } from './cancelar-cobro.ts';
import { cobrar } from './cobrar.ts';
import { ponerCortesia } from './cortesia.ts';
import { descontar } from './descuento.ts';
import { dividirCuenta } from './dividir.ts';
import { verCuenta } from './ver-cuenta.ts';

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const cajero = (senas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const abrir = (fondoCentavos = 100_000) => cajero().hace(abrirCaja, { fondoCentavos });
const efectivo = (montoCentavos: number, mas = {}) => ({ metodo: 'efectivo', montoCentavos, ...mas }) as const;
const tarjeta = (montoCentavos: number, mas = {}) => ({ metodo: 'tarjeta', montoCentavos, ...mas }) as const;
const mesa = async (numero: number) =>
  (await s.como('Mesera').hace(verSalon, {})).mesas.find((una) => una.numero === numero,
  );
const enCajon = async () =>
  (await cajero().hace(verCaja, {})).caja?.corte.esperadoCentavos;
const pagosDe = (cuentaId: string) =>
  obtenerDb().selectFrom('pagos').selectAll().where('orden_id', '=', cuentaId).execute();

describe('cobrar', () => {
  it('con varias formas de pago y propina: folio, cambio, y la mesa por limpiar', async () => {
    await abrir();
    const { id: cuentaId, totalCentavos } = await atender(s, 1, [['Sopa', 2], ['Agua']]);
    expect(totalCentavos).toBe(25_165);
    const cobro = await cajero().hace(cobrar, {
      cuentaId,
      totalCentavos,
      pagos: [
        tarjeta(20_000, { propinaCentavos: 2_517, referencia: '4821' }),
        efectivo(5_165, { recibidoCentavos: 10_000 }),
      ],
    });
    expect(cobro).toMatchObject({
      cambioCentavos: 4_835,
      terminada: true,
      cuenta: { estado: 'pagada', folio: expect.stringMatching(/1$/), mesas: [], totalCentavos },
    });
    expect(cobro.cuenta.pagos.map((p) => [p.metodo, p.montoCentavos, p.propinaCentavos])).toEqual(
      expect.arrayContaining([
        ['tarjeta', 20_000, 2_517],
        ['efectivo', 5_165, 0],
      ]),
    );
    expect(await mesa(1)).toMatchObject({ estado: 'limpieza', cuentaId: null, personas: 0 });
    expect(await enCajon()).toBe(105_165);
    const otra = await atender(s, 2, [['Sopa']]);
    const siguiente = await cajero().hace(cobrar, {
      cuentaId: otra.id,
      totalCentavos: 9_633,
      pagos: [efectivo(9_633)],
    });
    expect(siguiente.cuenta.folio).toMatch(/2$/);
  });

  it('el total enseñado es obligatorio y tiene que ser el de ahora', async () => {
    await abrir();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const pagos = [efectivo(9_633)];
    expect(await cajero().intenta(cobrar, { cuentaId, pagos })).toMatchObject({
      error: { codigo: 'ENTRADA_INVALIDA' },
    });
    expect(
      await cajero().intenta(cobrar, { cuentaId, totalCentavos: 9_000, pagos: [efectivo(9_000)] }),
    ).toMatchObject({
      error: { datos: { regla: 'TOTAL_DESACTUALIZADO', totalCentavos: '9633' } },
    });
    for (const [malos, codigo] of [
      [[], 'PAGO_NO_CUADRA'],
      [[efectivo(9_632)], 'PAGO_NO_CUADRA'],
      [[efectivo(9_634)], 'PAGO_NO_CUADRA'],
      [[efectivo(9_633, { propinaCentavos: 500, recibidoCentavos: 10_000 })], 'EFECTIVO_INSUFICIENTE'],
    ] as const) {
      expect(
        await cajero().intenta(cobrar, { cuentaId, totalCentavos: 9_633, pagos: malos }),
      ).toMatchObject(regla(codigo));
    }
    expect(await pagosDe(cuentaId)).toEqual([]);
  });

  it('un doble toque cobra una vez, y dos cajas a la vez también', async () => {
    await abrir();
    await obtenerDb()
      .updateTable('sucursales')
      .set({ cajas_simultaneas: 2 })
      .where('id', '=', s.negocio.sucursalId)
      .execute();
    await s.como('Gerente', { aparato: 'piso' }).hace(abrirCaja, { fondoCentavos: 0 });
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const entrada = { cuentaId, totalCentavos: 9_633, pagos: [efectivo(9_633)] };
    const clave = { clave: 'el-mismo-toque' };
    const toques = await Promise.all([1, 2].map(() => cajero(clave).intenta(cobrar, entrada)));
    expect(toques.map((t) => t.ok)).toEqual([true, true]);

    const otra = await atender(s, 2, [['Sopa']]);
    const dos = await Promise.all([
      cajero().intenta(cobrar, { ...entrada, cuentaId: otra.id }),
      s.como('Gerente', { aparato: 'piso' }).intenta(cobrar, { ...entrada, cuentaId: otra.id }),
      cajero().intenta(cobrar, { ...entrada, cuentaId: otra.id }),
    ]);
    expect(dos.filter((uno) => uno.ok)).toHaveLength(1);
    const yaCobrada = regla('ORDEN_NO_EDITABLE');
    expect(dos.filter((uno) => !uno.ok)).toMatchObject([yaCobrada, yaCobrada]);
    expect([await pagosDe(cuentaId), await pagosDe(otra.id)].map((p) => p.length)).toEqual([1, 1]);
  });

  it('una cuenta que otro aparato está cambiando se espera, y se cobra lo que quedó', async () => {
    await abrir();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    // Sin sus mesas, sólo el candado de la cuenta detiene al que cobra.
    await obtenerDb()
      .updateTable('mesas')
      .set({ orden_activa_id: null, estado: 'limpieza', personas_actuales: 0 })
      .where('id', '=', s.mesa(1))
      .execute();
    let cobro: Promise<unknown> = Promise.resolve();
    await conTransaccion(async (tx) => {
      await repoCuentas.apartarCuentas(tx, s.negocio.organizacionId, [cuentaId]);
      cobro = cajero().intenta(cobrar, {
        cuentaId,
        totalCentavos: 9_633,
        pagos: [efectivo(9_633)],
      });
      await new Promise((listo) => setTimeout(listo, 400));
      await tx
        .updateTable('ordenes')
        .set({ total_centavos: 8_000n })
        .where('id', '=', cuentaId)
        .execute();
    });
    expect(await cobro).toMatchObject(regla('TOTAL_DESACTUALIZADO'));
  });

  it('agregar algo mientras se cobra: o entra antes y el total cambia, o ya no entra', async () => {
    await abrir();
    for (const numero of [1, 2, 3]) {
      const { id: cuentaId } = await atender(s, numero, [['Sopa']]);
      const [cobro, cambio] = await Promise.all([
        cajero().intenta(cobrar, { cuentaId, totalCentavos: 9_633, pagos: [efectivo(9_633)] }),
        s.como('Mesera').intenta(guardarRenglones, {
          cuentaId,
          agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }],
        }),
      ]);
      expect([cobro.ok, cambio.ok].filter(Boolean)).toHaveLength(1);
      const cuenta = await cajero().hace(verCuenta, { cuentaId });
      expect(cuenta.pagos).toHaveLength(cobro.ok ? 1 : 0);
      expect(cuenta.totalCentavos).toBe(cobro.ok ? 9_633 : 9_633 + 5_899);
    }
  });

  it('la cocina no cobra; una cuenta o una caja de otra sucursal no existen', async () => {
    const { cajaId } = await abrir();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const entrada = { cuentaId, totalCentavos: 9_633, pagos: [efectivo(9_633)] };
    expect(await s.como('Cocinero').intenta(cobrar, entrada)).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    await obtenerDb()
      .updateTable('sesiones_caja')
      .set({ sucursal_id: s.ajena.sucursalId })
      .where('id', '=', cajaId)
      .execute();
    expect(await cajero().intenta(cobrar, { ...entrada, cajaId })).toMatchObject(regla('CAJA_CERRADA'));
    expect(await cajero().intenta(cobrar, entrada)).toMatchObject(regla('CAJA_CERRADA'));
    await obtenerDb()
      .updateTable('ordenes')
      .set({ sucursal_id: s.ajena.sucursalId })
      .where('id', '=', cuentaId)
      .execute();
    expect(await cajero().intenta(cobrar, entrada)).toMatchObject(regla('ORDEN_NO_ENCONTRADA'));
  });

  it('sin caja no se cobra; con una de ayer, hasta su corte; con dos y sin la suya, se elige', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const entrada = { cuentaId, totalCentavos: 9_633, pagos: [efectivo(9_633)] };
    expect(await cajero().intenta(cobrar, entrada)).toMatchObject(regla('CAJA_CERRADA'));
    const { cajaId } = await abrir();
    const abierta = (abierta_en: Date) =>
      obtenerDb().updateTable('sesiones_caja').set({ abierta_en }).where('id', '=', cajaId).execute();
    await abierta(new Date(Date.now() - 36 * 3_600_000));
    expect(await cajero().intenta(cobrar, entrada)).toMatchObject(regla('CAJA_PENDIENTE_DE_CORTE'));
    await abierta(new Date());

    await obtenerDb()
      .updateTable('sucursales')
      .set({ cajas_simultaneas: 2 })
      .where('id', '=', s.negocio.sucursalId)
      .execute();
    await s.como('Gerente', { aparato: 'piso' }).hace(abrirCaja, { fondoCentavos: 0 });
    const sinAparato = s.como('Gerente', { aparato: null });
    expect(await sinAparato.intenta(cobrar, entrada)).toMatchObject(regla('CAJA_SIN_ELEGIR'));
    await sinAparato.hace(cobrar, { ...entrada, cajaId });
    expect((await pagosDe(cuentaId)).map((p) => p.sesion_caja_id)).toEqual([cajaId]);
  });

  it('el mesero cobra a su nombre, y su dinero entra a la caja abierta; sin caja, no cobra', async () => {
    // La mesa es de la Mesera: cobra quien cobra, no quien atiende.
    const mesero = s.como('Otro mesero', { aparato: 'piso' });
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const entrada = {
      cuentaId,
      totalCentavos: 9_633,
      pagos: [efectivo(5_000), tarjeta(4_633, { propinaCentavos: 1_000 })],
    };
    expect(await mesero.intenta(cobrar, entrada)).toMatchObject(regla('CAJA_CERRADA'));
    expect(await pagosDe(cuentaId)).toEqual([]);

    const { cajaId } = await abrir(100_000);
    await mesero.hace(cobrar, entrada);
    const cuenta = await obtenerDb()
      .selectFrom('ordenes')
      .select(['empleado_cobra_id as cobra', 'sesion_caja_id as caja'])
      .where('id', '=', cuentaId)
      .executeTakeFirstOrThrow();
    expect(cuenta).toEqual({ cobra: s.empleo('Otro mesero'), caja: cajaId });
    expect((await pagosDe(cuentaId)).map((p) => p.sesion_caja_id)).toEqual([cajaId, cajaId]);
    // Lo ve la caja en su turno: el efectivo está en su cajón.
    expect(await enCajon()).toBe(105_000);
    const { payload } = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('entidad_id', '=', cuentaId)
      .where('accion', '=', 'cuenta.cobrar')
      .executeTakeFirstOrThrow();
    expect(payload).toMatchObject({ empleoId: s.empleo('Otro mesero'), cajaId });
  });

  it('con algo sin mandar no se cobra', async () => {
    await abrir();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await s.como('Mesera').hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }],
    });
    expect(
      await cajero().intenta(cobrar, {
        cuentaId,
        totalCentavos: 9_633 + 5_899,
        pagos: [efectivo(9_633 + 5_899)],
      }),
    ).toMatchObject(regla('CUENTA_CON_PENDIENTES'));
  });

  it('lo listo queda servido; lo que sigue en el fuego la cocina lo termina', async () => {
    await abrir();
    const { id: cuentaId } = await atender(s, 1, [['Sopa'], ['Tacos']]);
    const cocina = async () => (await s.como('Cocinero').hace(verCocina, {})).comandas;
    const sopa = (await cocina()).flatMap((c) => c.platillos).find((p) => p.nombre === 'Sopa');
    await s.como('Cocinero').hace(moverPlatillos, { cuentaId, platillos: [sopa?.id ?? ''], hacia: 'listo' });
    await cajero().hace(cobrar, {
      cuentaId,
      totalCentavos: 26_834,
      pagos: [tarjeta(26_834)],
    });
    const despues = await cocina();
    expect(despues.flatMap((c) => c.platillos.map((p) => [p.nombre, p.estado, c.cobrada])).sort()).toEqual([
      ['Sopa', 'entregado', true],
      ['Tacos', 'pendiente', true],
    ]);
    const tacos = despues.flatMap((c) => c.platillos).find((p) => p.nombre === 'Tacos');
    const movido = await s
      .como('Cocinero')
      .hace(moverPlatillos, { cuentaId, platillos: [tacos?.id ?? ''], hacia: 'listo' });
    expect(movido.platillos[0]?.estado).toBe('entregado');
    expect((await mesa(1))?.estado).toBe('limpieza');
  });

  it('un grupo de mesas se cobra junto y todas quedan por limpiar, sueltas', async () => {
    await abrir();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    await cajero().hace(cobrar, { cuentaId, totalCentavos: 9_633, pagos: [tarjeta(9_633)] });
    for (const numero of [1, 2]) {
      expect(await mesa(numero)).toMatchObject({ estado: 'limpieza', cuentaId: null });
    }
    const abiertas = await obtenerDb()
      .selectFrom('uniones_mesa')
      .select('id')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('cerrada_en', 'is', null)
      .execute();
    expect(abiertas).toEqual([]);
  });
});

describe('descuento', () => {
  const poner = (senas: object, cuentaId: string, descuento: unknown) =>
    s.como('Mesera', senas).intenta(descontar, { cuentaId, descuento });

  it('hasta su tope lo pone solo; más, con el PIN de gerencia', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Tacos', 2]]);
    const diez = { tipo: 'porcentaje', valor: 1_000, motivo: 'Cliente frecuente' };
    expect(await poner({}, cuentaId, diez)).toMatchObject({
      datos: { cuenta: { totalCentavos: 30_962, descuento: { montoCentavos: 3_440, autorizo: 'Mesera' } } },
    });
    const mitad = { ...diez, valor: 5_000 };
    expect(await poner({}, cuentaId, mitad)).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await poner({ autoriza: 'Gerente' }, cuentaId, mitad)).toMatchObject({
      datos: { cuenta: { totalCentavos: 17_201, descuento: { autorizo: 'Gerente' } } },
    });
    expect(await poner({}, cuentaId, null)).toMatchObject({
      datos: { cuenta: { totalCentavos: 34_402, descuento: null } },
    });
  });

  it('si el negocio le puso tope a gerencia, su PIN tampoco alcanza para más', async () => {
    await obtenerDb()
      .insertInto('topes_descuento')
      .values({
        organizacion_id: s.negocio.organizacionId,
        rol: 'gerente',
        tope_bp: 3_000,
        tope_centavos: 1_000_000n,
      })
      .execute();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const mitad = { tipo: 'monto', valor: 4_800, motivo: 'Tardó mucho' };
    expect(await poner({ autoriza: 'Gerente' }, cuentaId, mitad)).toMatchObject(
      regla('PIN_DE_GERENCIA_INVALIDO'),
    );
    expect(await poner({ autoriza: 'Dueña' }, cuentaId, mitad)).toMatchObject({
      datos: { cuenta: { totalCentavos: 4_833 } },
    });
  });

  it('el de monto se quita si ya no cabe; el de porcentaje se vuelve a calcular', async () => {
    const { id: cuentaId, renglones } = await atender(s, 1, [['Tacos', 3], ['Sopa']]);
    const quitarTacos = () =>
      s.como('Mesera', { autoriza: 'Gerente' }).hace(cancelarRenglon, {
        cuentaId,
        lineaId: renglones[0]?.id ?? '',
        piezas: 1,
        motivo: 'Se arrepintió',
      });
    await poner({}, cuentaId, { tipo: 'porcentaje', valor: 1_000, motivo: 'Cliente frecuente' });
    expect(await quitarTacos()).toMatchObject({
      descuentoQuitado: null,
      cuenta: { totalCentavos: 39_631, descuento: { montoCentavos: 4_404 } },
    });
    await poner({}, cuentaId, { tipo: 'monto', valor: 4_000, motivo: 'Cliente frecuente' });
    expect(await quitarTacos()).toMatchObject({
      descuentoQuitado: 'ya_no_cabe_en_el_tope',
      cuenta: { totalCentavos: 26_834, descuento: null },
    });
  });
});

describe('cortesía', () => {
  it('con PIN; sigue en la cuenta con su valor y suma cero; quitarla la regresa', async () => {
    await abrir();
    const { id: cuentaId, renglones } = await atender(s, 1, [['Sopa'], ['Agua']]);
    const lineaId = renglones.find((r) => r.nombre === 'Agua')?.id ?? '';
    const entrada = { cuentaId, lineaId, cortesia: { motivo: 'Cumpleaños' } };
    expect(await s.como('Mesera').intenta(ponerCortesia, entrada)).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
    const { cuenta } = await s.como('Mesera', { autoriza: 'Gerente' }).hace(ponerCortesia, entrada);
    expect(cuenta).toMatchObject({ totalCentavos: 9_633, cortesiasCentavos: 5_899, subtotalCentavos: 15_532 });
    expect(cuenta.renglones.find((r) => r.id === lineaId)).toMatchObject({
      valorCentavos: 5_899,
      importeCentavos: 0,
      cortesia: { motivo: 'Cumpleaños', autorizo: 'Gerente' },
    });
    const segunda = await s
      .como('Mesera', { autoriza: 'Dueña' })
      .hace(ponerCortesia, { ...entrada, cortesia: { motivo: 'Otro motivo' } });
    expect(segunda.cuenta.renglones.find((r) => r.id === lineaId)?.cortesia).toEqual({
      motivo: 'Cumpleaños',
      autorizo: 'Gerente',
    });
    const quitada = await s.como('Mesera').hace(ponerCortesia, { ...entrada, cortesia: null });
    expect(quitada.cuenta).toMatchObject({ totalCentavos: 15_532, cortesiasCentavos: 0 });
  });

  it('una cuenta toda de cortesía se cierra en ceros, con folio y sin pagos', async () => {
    await abrir();
    const { id: cuentaId, renglones } = await atender(s, 1, [['Sopa']]);
    await s.como('Gerente').hace(ponerCortesia, {
      cuentaId,
      lineaId: renglones[0]?.id ?? '',
      cortesia: { motivo: 'Invitado de la casa' },
    });
    const cobro = await cajero().hace(cobrar, { cuentaId, totalCentavos: 0, pagos: [] });
    expect(cobro).toMatchObject({ terminada: true, cuenta: { estado: 'pagada', pagos: [] } });
    expect((await cajero().hace(verCaja, {})).caja?.cuentas).toMatchObject([
      { cuentaId, montoCentavos: 0, metodos: [], cancelada: false },
    ]);
  });
});

describe('dividir', () => {
  const pagar = (cuentaId: string, parte: number, total: number, mas = {}) =>
    cajero().intenta(cobrar, { cuentaId, parte, totalCentavos: total, pagos: [efectivo(total, mas)] });

  it('pareja: suma exacto, un solo folio, y la mesa se suelta con la última', async () => {
    await abrir();
    const { id: cuentaId } = await atender(s, 1, [['Sopa'], ['Agua']]);
    const { partes } = await s.como('Mesera').hace(dividirCuenta, { cuentaId, personas: 3 });
    const totales = partes.map((parte) => parte.totalCentavos);
    expect(totales.reduce((a, b) => a + b, 0)).toBe(15_532);
    expect(Math.max(...totales) - Math.min(...totales)).toBeLessThanOrEqual(1);
    const [uno = 0, dos = 0, tres = 0] = totales;

    expect(
      await cajero().intenta(cobrar, { cuentaId, totalCentavos: 15_532, pagos: [efectivo(15_532)] }),
    ).toMatchObject(regla('PARTE_NO_DISPONIBLE'));
    const primero = await pagar(cuentaId, 2, dos, { propinaCentavos: 500 });
    expect(primero).toMatchObject({
      datos: { terminada: false, cuenta: { estado: 'parcialmente_pagada', mesas: [1] } },
    });
    expect(await pagar(cuentaId, 2, dos)).toMatchObject(regla('PARTE_NO_DISPONIBLE'));
    expect(await s.como('Mesera').intenta(dividirCuenta, { cuentaId, personas: 2 })).toMatchObject(
      regla('ORDEN_NO_EDITABLE'),
    );
    expect(
      await s.como('Mesera').intenta(guardarRenglones, {
        cuentaId,
        agregar: [{ productoId: s.platillo('Agua'), cantidad: 1 }],
      }),
    ).toMatchObject(regla('ORDEN_NO_EDITABLE'));
    const [a, b] = await Promise.all([pagar(cuentaId, 1, uno), pagar(cuentaId, 3, tres)]);
    expect([a, b].map((r) => r.ok && r.datos.terminada).sort()).toEqual([false, true]);
    const cuenta = await cajero().hace(verCuenta, { cuentaId });
    expect(cuenta).toMatchObject({ estado: 'pagada', partes: [{ pagada: true }, { pagada: true }, { pagada: true }] });
    expect(cuenta.pagos.reduce((suma, p) => suma + p.montoCentavos, 0)).toBe(15_532);
    expect(await enCajon()).toBe(100_000 + 15_532 + 500);
    expect((await mesa(1))?.estado).toBe('limpieza');
  });

  it('por platillo: cada quien lo suyo y lo demás parejo, con el descuento en proporción', async () => {
    const { id: cuentaId, renglones } = await atender(s, 1, [['Tacos', 3], ['Agua', 2]]);
    const id = (nombre: string) => renglones.find((r) => r.nombre === nombre)?.id ?? '';
    const { partes } = await s.como('Mesera').hace(dividirCuenta, {
      cuentaId,
      personas: 2,
      reparto: [
        { lineaId: id('Tacos'), persona: 1, piezas: 2 },
        { lineaId: id('Tacos'), persona: 2, piezas: 1 },
      ],
    });
    // 2 tacos y un agua; 1 taco y un agua.
    expect(partes.map((p) => p.totalCentavos)).toEqual([34_402 + 5_899, 17_201 + 5_899]);
    for (const reparto of [
      [{ lineaId: id('Tacos'), persona: 1, piezas: 4 }],
      [{ lineaId: id('Tacos'), persona: 3, piezas: 1 }],
      [{ lineaId: crypto.randomUUID(), persona: 1, piezas: 1 }],
    ]) {
      expect(
        await s.como('Mesera').intenta(dividirCuenta, { cuentaId, personas: 2, reparto }),
      ).toMatchObject(regla('DIVISION_NO_CUADRA'));
    }
    const { cuenta } = await s.como('Gerente').hace(descontar, {
      cuentaId,
      descuento: { tipo: 'porcentaje', valor: 1_000, motivo: 'Cliente frecuente' },
    });
    // La cuenta cambió: aquella división ya no vale.
    expect(cuenta.partes).toEqual([]);
  });

  it('a quien no le tocó nada le salen $0, también con centavos nones y con descuento', async () => {
    const { id: cuentaId, renglones } = await atender(s, 1, [['Tacos'], ['Sopa', 2]]);
    const reparto = renglones.map(({ id: lineaId, cantidad: piezas }, i) => ({ lineaId, persona: i + 1, piezas }));
    const partes = async () =>
      (await s.como('Mesera').hace(dividirCuenta, { cuentaId, personas: 3, reparto })).partes.map(
        (parte) => parte.totalCentavos,
      );
    expect(await partes()).toEqual([17_201, 19_266, 0]);
    const descuento = { tipo: 'monto' as const, valor: 1_000, motivo: 'Cliente frecuente' };
    await s.como('Mesera', { autoriza: 'Gerente' }).hace(descontar, { cuentaId, descuento });
    const conDescuento = await partes();
    expect(conDescuento[2]).toBe(0);
    expect(conDescuento.reduce((a, b) => a + b, 0)).toBe(35_467);
  });
});

describe('cancelar un cobro', () => {
  const pagada = async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa'], ['Tacos']]);
    await cajero().hace(cobrar, {
      cuentaId,
      totalCentavos: 26_834,
      pagos: [tarjeta(20_000, { propinaCentavos: 1_000 }), efectivo(6_834, { propinaCentavos: 700 })],
    });
    return cuentaId;
  };
  const motivo = 'Se cobró a otra mesa';

  it('devuelve todo con su propina, por donde entró, una sola vez', async () => {
    await abrir();
    const cuentaId = await pagada();
    expect(await enCajon()).toBe(107_534);
    expect(await cajero().intenta(cancelarCobro, { cuentaId, motivo })).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
    const [uno, dos] = await Promise.all(
      [1, 2].map(() => cajero({ autoriza: 'Gerente' }).hace(cancelarCobro, { cuentaId, motivo })),
    );
    const devueltos = [uno, dos].map((r) => r?.devuelto.length).sort();
    expect(devueltos).toEqual([0, 2]);
    expect([...(uno?.devuelto ?? []), ...(dos?.devuelto ?? [])]).toEqual(
      expect.arrayContaining([
        { metodo: 'tarjeta', montoCentavos: 20_000, propinaCentavos: 1_000 },
        { metodo: 'efectivo', montoCentavos: 6_834, propinaCentavos: 700 },
      ]),
    );
    expect(await enCajon()).toBe(100_000);
    const { caja } = await cajero().hace(verCaja, {});
    expect(caja).toMatchObject({
      corte: { ventaCentavos: 0, propinaCentavos: 0, cuentasCobradas: 1, cuentasCanceladas: 1 },
      cuentas: [{ cuentaId, cancelada: true }],
      propinaPorEntregarCentavos: 0,
    });
    const filas = await obtenerDb()
      .selectFrom('devoluciones')
      .select(['empleado_id', 'autoriza_id'])
      .where('orden_id', '=', cuentaId)
      .execute();
    expect(filas).toEqual(
      Array.from({ length: 2 }, () => ({
        empleado_id: s.empleo('Cajero'),
        autoriza_id: s.empleo('Gerente'),
      })),
    );
  });

  it('a medio pagar: se devuelve lo pagado y se vuelve a cobrar entera, con su folio', async () => {
    await abrir();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const { partes } = await cajero().hace(dividirCuenta, { cuentaId, personas: 2 });
    const parte = partes[0]?.totalCentavos ?? 0;
    const primero = await cajero().hace(cobrar, {
      cuentaId,
      parte: 1,
      totalCentavos: parte,
      pagos: [efectivo(parte)],
    });
    const { cuenta } = await s.como('Gerente', { aparato: 'caja' }).hace(cancelarCobro, { cuentaId, motivo });
    expect(cuenta).toMatchObject({ estado: 'cuenta_solicitada', partes: [], mesas: [1] });
    const otraVez = await cajero().hace(cobrar, {
      cuentaId,
      totalCentavos: 9_633,
      pagos: [efectivo(9_633)],
    });
    expect(otraVez.cuenta.folio).toBe(primero.cuenta.folio);
    expect(await enCajon()).toBe(109_633);
    // Cancelarla otra vez devuelve sólo lo que sigue cobrado.
    const { devuelto } = await s
      .como('Gerente', { aparato: 'caja' })
      .hace(cancelarCobro, { cuentaId, motivo });
    expect(devuelto).toEqual([{ metodo: 'efectivo', montoCentavos: 9_633, propinaCentavos: 0 }]);
    expect(await enCajon()).toBe(100_000);
  });

  it('una que dice pagada pero no tiene pagos no se cancela, y dice por qué', async () => {
    await abrir();
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const dejarla = (estado: string, cerrada_en: Date | null) =>
      obtenerDb()
        .updateTable('ordenes')
        .set({ estado, cerrada_en, folio: 991n })
        .where('id', '=', cuentaId)
        .execute();
    const cancelar = () => cajero({ autoriza: 'Gerente' }).intenta(cancelarCobro, { cuentaId, motivo });
    await dejarla('pagada', new Date());
    const rechazo = await cancelar();
    expect(rechazo).toMatchObject(regla('TRANSICION_INVALIDA'));
    expect(rechazo).toMatchObject({
      error: { mensaje: expect.stringContaining('ningún pago') as string },
    });
    expect(await s.como('Mesera').hace(verCuenta, { cuentaId })).toMatchObject({ estado: 'pagada' });
    // A la que le faltan partes no se le pierde nada: se vuelve a cobrar entera.
    await dejarla('parcialmente_pagada', null);
    expect(await cancelar()).toMatchObject({
      datos: { devuelto: [], cuenta: { estado: 'cuenta_solicitada' } },
    });
  });

  it('una sin cobrar no; la cocina no puede; y no sale del cajón más de lo que hay', async () => {
    await abrir(0);
    const { id: abierta } = await atender(s, 2, [['Sopa']]);
    const gerente = s.como('Gerente', { aparato: 'caja' });
    expect(await gerente.intenta(cancelarCobro, { cuentaId: abierta, motivo })).toMatchObject(
      regla('TRANSICION_INVALIDA'),
    );
    expect(await s.como('Cocinero').intenta(cancelarCobro, { cuentaId: abierta, motivo })).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    const cuentaId = await pagada();
    await cajero().hace(moverCaja, { tipo: 'retiro', montoCentavos: 7_000, motivo: 'A la caja fuerte' });
    expect(await gerente.intenta(cancelarCobro, { cuentaId, motivo })).toMatchObject(
      regla('EFECTIVO_INSUFICIENTE'),
    );
  });
});
