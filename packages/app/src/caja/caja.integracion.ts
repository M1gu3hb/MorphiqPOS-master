import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type Servicio } from '../pruebas/servicio.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja, reabrirCaja } from './cerrar.ts';
import { deshacerMovimiento, moverCaja } from './mover.ts';
import { traerCaja } from './traer.ts';
import { verCaja } from './ver.ts';

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const cajero = (senas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const gerente = (senas = {}) => s.como('Gerente', { aparato: 'piso', ...senas });
const abrir = (fondoCentavos = 100_000) => cajero().hace(abrirCaja, { fondoCentavos });
const caja = async (cajaId?: string) => (await cajero().hace(verCaja, { cajaId })).caja;
const cobrarla = (cuentaId: string, total: number, mas = {}) =>
  cajero().hace(cobrar, {
    cuentaId,
    totalCentavos: total,
    pagos: [{ metodo: 'efectivo', montoCentavos: total, ...mas }],
  });
const cabenDos = () =>
  obtenerDb()
    .updateTable('sucursales')
    .set({ cajas_simultaneas: 2 })
    .where('id', '=', s.negocio.sucursalId)
    .execute();
const haceUnDia = (cajaId: string) =>
  obtenerDb()
    .updateTable('sesiones_caja')
    .set({ abierta_en: new Date(Date.now() - 36 * 3_600_000) })
    .where('id', '=', cajaId)
    .execute();

describe('abrir', () => {
  it('la caja sola, el mesero con PIN, la cocina no; y sin aparato no se puede', async () => {
    expect(await s.como('Cocinero').intenta(abrirCaja, { fondoCentavos: 0 })).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    expect(await s.como('Mesera').intenta(abrirCaja, { fondoCentavos: 0 })).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
    expect(await gerente({ aparato: null }).intenta(abrirCaja, { fondoCentavos: 0 })).toMatchObject(
      regla('VENTA_SIN_TERMINAL'),
    );
    expect(await s.como('Mesera', { autoriza: 'Gerente' }).hace(abrirCaja, { fondoCentavos: 500 })).toMatchObject({
      fondoCentavos: 500,
      esperadoCentavos: null,
      diferenciaCentavos: 0,
    });
    // Quien atiende mesas ve que hay caja, no cuánto trae.
    expect(await s.como('Mesera').hace(verCaja, {})).toMatchObject({
      caja: null,
      abiertas: [{ nombre: 'Caja 1', aparato: 'Piso', abrio: 'Mesera', esTuya: true }],
      libres: [],
    });
  });

  it('dos a la vez: una sola en el aparato y una sola en la sucursal', async () => {
    const mismas = await Promise.all([1, 2].map(() => cajero().intenta(abrirCaja, { fondoCentavos: 0 })));
    expect(mismas.filter((una) => una.ok)).toHaveLength(1);
    expect(mismas.find((una) => !una.ok)).toMatchObject(regla('CAJA_YA_ABIERTA'));
    expect(await gerente().intenta(abrirCaja, { fondoCentavos: 0 })).toMatchObject(regla('CAJA_YA_ABIERTA'));
    await cabenDos();
    expect(await gerente().intenta(abrirCaja, { fondoCentavos: 0 })).toMatchObject({ ok: true });
  });

  it('dice cuánto falta de lo que dejó el último corte', async () => {
    await abrir();
    await cajero().hace(cerrarCaja, { contadoCentavos: 100_000, fondoDeMananaCentavos: 60_000 });
    expect((await cajero().hace(verCaja, {})).ultimoCorte).toMatchObject({ dejadoCentavos: 60_000 });
    expect(await abrir(59_000)).toMatchObject({ esperadoCentavos: 60_000, diferenciaCentavos: -1_000 });
  });
});

describe('varias cajas', () => {
  it('cada una es la misma en el aparato que sea: su nombre y lo que dejó', async () => {
    await cabenDos();
    await obtenerDb()
      .insertInto('configuracion')
      .values({
        organizacion_id: s.negocio.organizacionId,
        valores: JSON.stringify({ nombres_de_cajas: ['Principal', ' '] }),
      })
      .execute();
    const nueva = { color: null, dejadoCentavos: null, delEquipoCentavos: 0, abreConCentavos: null };
    expect((await cajero().hace(verCaja, {})).libres).toEqual([
      { lugar: 1, nombre: 'Principal', ...nueva },
      { lugar: 2, nombre: 'Caja 2', ...nueva },
    ]);
    await cajero().hace(abrirCaja, { fondoCentavos: 5_000, lugar: 2 });
    expect(await gerente().intenta(abrirCaja, { fondoCentavos: 0, lugar: 2 })).toMatchObject(
      regla('CAJA_YA_ABIERTA'),
    );
    await cajero().hace(cerrarCaja, { contadoCentavos: 5_000, fondoDeMananaCentavos: 3_000 });
    // Al otro día se abre la misma caja en otro aparato: se espera lo que ella dejó.
    expect(
      await gerente().hace(abrirCaja, { fondoCentavos: 3_000, lugar: 2 }),
    ).toMatchObject({ esperadoCentavos: 3_000, diferenciaCentavos: 0 });
    // Y la otra, en el aparato de ayer, es la primera vez.
    expect(await cajero().hace(abrirCaja, { fondoCentavos: 1_000 })).toMatchObject({
      esperadoCentavos: null,
    });
    const { abiertas, libres } = await s.como('Mesera').hace(verCaja, {});
    expect(abiertas.map((una) => [una.nombre, una.aparato]).sort()).toEqual([
      ['Caja 2', 'Piso'],
      ['Principal', 'Mostrador'],
    ]);
    expect(libres).toEqual([]);
  });

  it('traerla: gerencia sola, los demás con PIN; el dinero y el turno van con ella', async () => {
    const { cajaId } = await abrir(10_000);
    const entrada = { cajaId, aparatoId: s.aparatos.caja };
    expect(await s.como('Cocinero').intenta(traerCaja, entrada)).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    for (const quien of ['Mesera', 'Cajero'] as const) {
      expect(await s.como(quien).intenta(traerCaja, entrada)).toMatchObject(
        regla('PIN_DE_GERENCIA_REQUERIDO'),
      );
    }
    expect(await gerente({ aparato: null }).intenta(traerCaja, entrada)).toMatchObject(
      regla('VENTA_SIN_TERMINAL'),
    );
    expect(await gerente().hace(traerCaja, entrada)).toMatchObject({
      caja: { id: cajaId, nombre: 'Caja 1', abrio: 'Cajero', corte: { esperadoCentavos: 10_000 } },
      abiertas: [{ id: cajaId, aparato: 'Piso', abrio: 'Cajero', esTuya: true }],
    });
    // Un segundo toque no hace nada más.
    expect(await gerente().intenta(traerCaja, entrada)).toMatchObject({ ok: true });
    const deVuelta = { cajaId, aparatoId: s.aparatos.piso };
    expect(await cajero({ autoriza: 'Gerente' }).hace(traerCaja, deVuelta)).toMatchObject({
      abiertas: [{ aparato: 'Mostrador', esTuya: true }],
    });
    const rastros = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('accion', '=', 'caja.traer')
      .where('entidad_id', '=', cajaId)
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .execute();
    expect(rastros.map(({ payload }) => payload)).toContainEqual(
      expect.objectContaining({
        yaEstaba: false,
        deAparatoId: s.aparatos.caja,
        aAparatoId: s.aparatos.piso,
        turnoDe: s.empleo('Cajero'),
      }),
    );
  });

  it('dos aparatos a la vez: uno se la lleva y al otro se le dice dónde quedó', async () => {
    const { cajaId } = await abrir();
    const entrada = { cajaId, aparatoId: s.aparatos.caja };
    const dos = await Promise.all([
      gerente().intenta(traerCaja, entrada),
      gerente({ aparato: 'barra' }).intenta(traerCaja, entrada),
    ]);
    expect(dos.filter((uno) => uno.ok)).toHaveLength(1);
    const gano = dos[0]?.ok === true ? 'Piso' : 'Barra';
    expect(dos.find((uno) => !uno.ok)).toMatchObject({
      error: {
        mensaje: `Esa caja acaba de cambiar de aparato: ahora está en ${gano}.`,
        datos: { regla: 'TRANSICION_INVALIDA' },
      },
    });
    expect((await gerente().hace(verCaja, {})).abiertas).toMatchObject([{ aparato: gano }]);
  });

  it('no se trae una cerrada, ni a un aparato que ya tiene la suya, ni una de otra sucursal', async () => {
    await cabenDos();
    const { cajaId } = await abrir();
    const entrada = { cajaId, aparatoId: s.aparatos.caja };
    const suya = await gerente().hace(abrirCaja, { fondoCentavos: 0 });
    expect(await gerente().intenta(traerCaja, entrada)).toMatchObject(regla('CAJA_YA_ABIERTA'));
    await gerente().hace(cerrarCaja, { contadoCentavos: 0, fondoDeMananaCentavos: 0 });
    expect(
      await cajero({ autoriza: 'Gerente' }).intenta(traerCaja, {
        cajaId: suya.cajaId,
        aparatoId: s.aparatos.piso,
      }),
    ).toMatchObject(regla('CAJA_CERRADA'));
    await obtenerDb()
      .updateTable('sesiones_caja')
      .set({ sucursal_id: s.ajena.sucursalId })
      .where('id', '=', cajaId)
      .execute();
    expect(await gerente().intenta(traerCaja, entrada)).toMatchObject(regla('CAJA_CERRADA'));
  });

  it('un corte no se reabre si esa caja ya se abrió otra vez, aunque fuera en otro aparato', async () => {
    const { cajaId } = await abrir();
    await cajero().hace(cerrarCaja, { contadoCentavos: 100_000, fondoDeMananaCentavos: 0 });
    await gerente().hace(abrirCaja, { fondoCentavos: 0 });
    await gerente().hace(cerrarCaja, { contadoCentavos: 0, fondoDeMananaCentavos: 0 });
    expect(
      await cajero({ autoriza: 'Dueña' }).intenta(reabrirCaja, { cajaId, motivo: 'Se contó mal' }),
    ).toMatchObject(regla('TRANSICION_INVALIDA'));
  });
});

describe('mover efectivo', () => {
  const mover = (tipo: string, montoCentavos: number, senas = {}, motivo = 'Para el hielo') =>
    cajero(senas).intenta(moverCaja, { tipo, montoCentavos, motivo });

  it('cada tipo con su signo y su permiso, y nunca más de lo que hay', async () => {
    expect(await mover('retiro', 100)).toMatchObject(regla('CAJA_CERRADA'));
    await abrir(10_000);
    expect(await mover('retiro', 3_000)).toMatchObject({ datos: { corte: { esperadoCentavos: 7_000 } } });
    expect(await mover('entrada_cambio', 500)).toMatchObject({ datos: { corte: { esperadoCentavos: 7_500 } } });
    await configurar({ cajero_paga_del_cajon: false });
    for (const tipo of ['gasto', 'ajuste']) {
      expect(await mover(tipo, 100)).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    }
    expect(await mover('gasto', 500, { autoriza: 'Gerente' })).toMatchObject({
      datos: {
        corte: { esperadoCentavos: 7_000 },
        movimientos: [
          { tipo: 'retiro', montoCentavos: -3_000, quien: 'Cajero', autorizo: null },
          { tipo: 'entrada_cambio', montoCentavos: 500 },
          { tipo: 'gasto', montoCentavos: -500, quien: 'Cajero', autorizo: 'Gerente' },
        ],
      },
    });
    expect(await mover('ajuste', -7_001, { autoriza: 'Gerente' })).toMatchObject(regla('EFECTIVO_INSUFICIENTE'));
    expect(await mover('retiro', 1_000, {}, 'gas')).toMatchObject(regla('MOTIVO_OBLIGATORIO'));
    expect(await s.como('Mesera', { autoriza: 'Gerente' }).intenta(moverCaja, { tipo: 'retiro', montoCentavos: 1, motivo: 'Para el hielo' })).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
  });

  it('dos retiros a la vez no sacan más de lo que hay', async () => {
    await abrir(10_000);
    const dos = await Promise.all([mover('retiro', 6_000), mover('retiro', 6_000)]);
    expect(dos.filter((uno) => uno.ok)).toHaveLength(1);
    expect(dos.find((uno) => !uno.ok)).toMatchObject(regla('EFECTIVO_INSUFICIENTE'));
  });

  const configurar = async (dicho: Record<string, unknown>) => {
    const valores = JSON.stringify(dicho);
    await obtenerDb()
      .insertInto('configuracion')
      .values({ organizacion_id: s.negocio.organizacionId, valores })
      .onConflict((ya) => ya.column('organizacion_id').doUpdateSet({ valores }))
      .execute();
  };

  const conPin = regla('PIN_DE_GERENCIA_REQUERIDO');

  it('de fábrica, el retiro lleva PIN desde $500; con «nunca», jamás, y con cero, siempre', async () => {
    await abrir(900_000);
    expect(await mover('retiro', 50_000)).toMatchObject(conPin);
    expect(await mover('retiro', 49_999)).toMatchObject({ ok: true });
    await configurar({ retiro_pin_arriba_de_centavos: null });
    expect(await mover('retiro', 300_000)).toMatchObject({ ok: true });
    await configurar({ retiro_pin_arriba_de_centavos: 0 });
    expect(await mover('retiro', 1)).toMatchObject(conPin);
  });

  it('el límite cuenta lo retirado sin PIN en el turno, no cada retiro', async () => {
    const { cajaId } = await abrir(900_000);
    expect(await mover('retiro', 200_000, { autoriza: 'Gerente' })).toMatchObject({
      datos: { sacadoSinPinCentavos: 0 },
    });
    await s.como('Gerente', { aparato: 'caja' }).hace(moverCaja, {
      tipo: 'retiro',
      montoCentavos: 100_000,
      motivo: 'Al banco',
    });
    expect(await mover('gasto', 90_000, { autoriza: 'Gerente' })).toMatchObject({ ok: true });
    expect(await mover('retiro', 30_000)).toMatchObject({ datos: { sacadoSinPinCentavos: 30_000 } });
    expect(await mover('retiro', 20_000)).toMatchObject(conPin);
    expect(await mover('retiro', 19_999)).toMatchObject({ datos: { sacadoSinPinCentavos: 49_999 } });
    expect(await mover('retiro', 1)).toMatchObject(conPin);

    // El que se deshizo no cuenta: el dinero volvió.
    const deLa = (await caja())?.movimientos.find((uno) => uno.montoCentavos === -30_000)?.id ?? '';
    expect(await cajero().intenta(deshacerMovimiento, { cajaId, movimientoId: deLa })).toMatchObject({
      datos: { sacadoSinPinCentavos: 19_999 },
    });
    expect(await mover('retiro', 30_000)).toMatchObject({ ok: true });

    // Otro turno empieza de cero.
    const { corte } = (await caja()) ?? {};
    await cajero().hace(cerrarCaja, {
      contadoCentavos: corte?.esperadoCentavos ?? 0,
      fondoDeMananaCentavos: 100_000,
    });
    await abrir(100_000);
    expect(await mover('retiro', 49_999)).toMatchObject({ ok: true });
  });

  it('de fábrica, lo que se le paga a proveedores cuenta para el mismo límite', async () => {
    await abrir(900_000);
    expect(await mover('gasto', 50_000)).toMatchObject(conPin);
    expect(await mover('gasto', 30_000)).toMatchObject({ datos: { sacadoSinPinCentavos: 30_000 } });
    for (const tipo of ['gasto', 'retiro']) expect(await mover(tipo, 20_000)).toMatchObject(conPin);
    // Con «la caja», la dueña decidió que pague cualquier cantidad: ya no cuenta.
    await configurar({ cajero_paga_del_cajon: true, almacen_paga_del_cajon: false });
    expect(await mover('gasto', 80_000)).toMatchObject({ datos: { sacadoSinPinCentavos: 0 } });
    expect(await mover('retiro', 49_999)).toMatchObject({ ok: true });
  });

  it('dos retiros a la vez no se brincan el límite', async () => {
    await abrir(900_000);
    const dos = await Promise.all([mover('retiro', 30_000), mover('retiro', 30_000)]);
    expect(dos.filter((uno) => uno.ok)).toHaveLength(1);
    expect(dos.find((uno) => !uno.ok)).toMatchObject(conPin);
  });

  it('meter dinero no lleva PIN', async () => {
    await abrir(10_000);
    expect(await mover('deposito', 500_000)).toMatchObject({ datos: { corte: { esperadoCentavos: 510_000 } } });
    expect(await mover('entrada_cambio', 500_000)).toMatchObject({ ok: true });
  });

  it('a proveedores les paga la caja sola, de fábrica; si el negocio dijo que no, o está dañado, con PIN', async () => {
    await abrir(300_000);
    expect(await mover('gasto', 40_000)).toMatchObject({ ok: true });
    for (const cajero_paga_del_cajon of [false, 'sí', null]) {
      await configurar({ cajero_paga_del_cajon, almacen_paga_del_cajon: true });
      expect(await mover('gasto', 80_000)).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    }
    await configurar({ cajero_paga_del_cajon: true });
    const { movimientos } = await cajero().hace(moverCaja, {
      tipo: 'gasto',
      montoCentavos: 80_000,
      motivo: 'Para el hielo',
    });
    expect(movimientos.at(-1)).toMatchObject({ montoCentavos: -80_000, autorizo: null });
    expect(await mover('ajuste', 100)).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
  });

  it('la propina se entrega hasta donde se debe, también la de tarjeta', async () => {
    await abrir();
    const { id } = await atender(s, 1, [['Sopa']]);
    await cobrarla(id, 9_633, { metodo: 'tarjeta', propinaCentavos: 1_500 });
    expect((await caja())?.propinaPorEntregarCentavos).toBe(1_500);
    const con = { autoriza: 'Gerente' };
    expect(await mover('propina_entregada', 1_501, con)).toMatchObject(regla('LIQUIDACION_INVALIDA'));
    expect(await mover('propina_entregada', 1_000, con)).toMatchObject({
      datos: { propinaPorEntregarCentavos: 500, corte: { esperadoCentavos: 99_000 } },
    });
  });

  it('deshacer anota el contrario, una sola vez, y lo entregado vuelve a deberse', async () => {
    const { cajaId } = await abrir();
    const { id } = await atender(s, 1, [['Sopa']]);
    await cobrarla(id, 9_633, { propinaCentavos: 1_500 });
    await mover('propina_entregada', 1_500, { autoriza: 'Gerente' });
    const movimientoId = (await caja())?.movimientos[0]?.id ?? '';
    const deshacer = (senas: object, suyo = movimientoId) =>
      cajero(senas).intenta(deshacerMovimiento, { cajaId, movimientoId: suyo });
    const dos = await Promise.all([1, 2].map(() => deshacer({})));
    expect(dos.filter((uno) => uno.ok)).toHaveLength(1);
    expect(dos.find((uno) => !uno.ok)).toMatchObject(regla('MOVIMIENTO_NO_PERMITIDO'));
    const despues = await caja();
    expect(despues).toMatchObject({
      propinaPorEntregarCentavos: 1_500,
      corte: { esperadoCentavos: 111_133 },
      movimientos: [{ deshecho: true }, { tipo: 'ajuste', deshaceId: movimientoId }],
    });
    expect(await deshacer({ autoriza: 'Gerente' }, despues?.movimientos[1]?.id)).toMatchObject(
      regla('MOVIMIENTO_NO_PERMITIDO'),
    );
  });

  it('deshacer lo que salió no lleva PIN; lo que entró y el ajuste, sí', async () => {
    const { cajaId } = await abrir(200_000);
    const deshacer = async (tipo: string, senas = {}) => {
      const suyo = (await caja())?.movimientos.find((uno) => uno.tipo === tipo && !uno.deshecho);
      return cajero(senas).intenta(deshacerMovimiento, { cajaId, movimientoId: suyo?.id ?? '' });
    };
    await mover('gasto', 500);
    expect(await deshacer('gasto')).toMatchObject({ datos: { corte: { esperadoCentavos: 200_000 } } });
    await mover('deposito', 700);
    await mover('entrada_cambio', 300);
    for (const tipo of ['deposito', 'entrada_cambio']) {
      expect(await deshacer(tipo)).toMatchObject(conPin);
      expect(await deshacer(tipo, { autoriza: 'Gerente' })).toMatchObject({ ok: true });
    }
    await mover('ajuste', -100, { autoriza: 'Gerente' });
    const ajuste = (await caja())?.movimientos.find((uno) => uno.tipo === 'ajuste' && uno.deshaceId === null);
    const suyo = { cajaId, movimientoId: ajuste?.id ?? '' };
    expect(await cajero().intenta(deshacerMovimiento, suyo)).toMatchObject(conPin);
    expect(await cajero({ autoriza: 'Gerente' }).intenta(deshacerMovimiento, suyo)).toMatchObject({
      datos: { corte: { esperadoCentavos: 200_000 } },
    });
  });

  it('una entrada que ya se gastó no se deshace, y no se mueve nada', async () => {
    const { cajaId } = await abrir(10_000);
    await mover('deposito', 5_000);
    const movimientoId = (await caja())?.movimientos[0]?.id ?? '';
    await mover('retiro', 12_000);
    const deshacer = () =>
      cajero({ autoriza: 'Gerente' }).intenta(deshacerMovimiento, { cajaId, movimientoId });
    expect(await deshacer()).toMatchObject(regla('EFECTIVO_INSUFICIENTE'));
    expect(await caja()).toMatchObject({
      corte: { esperadoCentavos: 3_000 },
      movimientos: [{ deshecho: false }, { tipo: 'retiro' }],
    });
    // Con lo justo, sí.
    await mover('entrada_cambio', 2_000);
    expect(await deshacer()).toMatchObject({ datos: { corte: { esperadoCentavos: 0 } } });
  });
});

describe('cerrar', () => {
  it('con diferencia también se cierra; las piezas tienen que sumar', async () => {
    await abrir();
    const mal = { denominacionCentavos: 50_000, piezas: 1 };
    const entrada = { contadoCentavos: 99_600, fondoDeMananaCentavos: 50_000 };
    expect(await cajero().intenta(cerrarCaja, { ...entrada, piezas: [mal] })).toMatchObject(
      regla('IMPORTE_INVALIDO'),
    );
    expect(await s.como('Mesera').intenta(cerrarCaja, entrada)).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    const { caja: cerrada, aviso } = await cajero().hace(cerrarCaja, {
      ...entrada,
      piezas: [mal, { denominacionCentavos: 20_000, piezas: 2 }],
      sueltoCentavos: 9_600,
      motivo: 'Se dio mal el cambio',
    });
    expect(aviso).toBeNull();
    expect(cerrada.cierre).toMatchObject({
      folio: expect.stringMatching(/1$/),
      cerro: 'Cajero',
      esperadoCentavos: 100_000,
      contadoCentavos: 99_600,
      diferenciaCentavos: -400,
      fondoDeMananaCentavos: 50_000,
      retiradoCentavos: 49_600,
      piezas: [mal, { denominacionCentavos: 20_000, piezas: 2 }],
    });
    expect(await cajero().intenta(cerrarCaja, { ...entrada, cajaId: cerrada.id })).toMatchObject(
      regla('CAJA_CERRADA'),
    );
  });

  it('la última no cierra con cuentas sin cobrar; si queda otra, avisa; la de ayer siempre', async () => {
    await cabenDos();
    const { cajaId } = await abrir();
    await gerente().hace(abrirCaja, { fondoCentavos: 0 });
    await atender(s, 2, [['Sopa']]);
    const entrada = { contadoCentavos: 0, fondoDeMananaCentavos: 0, motivo: 'No se sabe' };
    // Las dos a la vez: una se queda para cobrar la mesa.
    const dos = await Promise.all([
      cajero().intenta(cerrarCaja, entrada),
      gerente().intenta(cerrarCaja, entrada),
    ]);
    expect(dos.filter((una) => una.ok)).toHaveLength(1);
    expect(dos.find((una) => una.ok)).toMatchObject({
      datos: { aviso: 'Quedan cuentas sin cobrar en la mesa 2: las cobrará la otra caja abierta.' },
    });
    expect(dos.find((una) => !una.ok)).toMatchObject({
      error: { datos: { regla: 'TRANSICION_INVALIDA', mesas: '2' } },
    });
    const abierta = (await gerente().hace(verCaja, {})).abiertas[0]?.id ?? cajaId;
    await haceUnDia(abierta);
    expect(await gerente().intenta(cerrarCaja, { ...entrada, cajaId: abierta })).toMatchObject({
      datos: { aviso: 'Quedan cuentas sin cobrar en la mesa 2: las cobrará la caja de hoy.' },
    });
  });

  it('cobrar y cerrar a la vez: el corte trae el cobro o el cobro no entra', async () => {
    for (const numero of [1, 2, 3]) {
      await cabenDos();
      const { cajaId } = await abrir(0);
      const otra = await gerente().hace(abrirCaja, { fondoCentavos: 0 });
      const { id: cuentaId } = await atender(s, numero, [['Sopa']]);
      const [cobro, cierre] = await Promise.all([
        cajero().intenta(cobrar, {
          cuentaId,
          cajaId,
          totalCentavos: 9_633,
          pagos: [{ metodo: 'efectivo', montoCentavos: 9_633 }],
        }),
        cajero().intenta(cerrarCaja, {
          cajaId,
          contadoCentavos: 0,
          fondoDeMananaCentavos: 0,
          motivo: 'No se sabe',
        }),
      ]);
      expect(cierre).toMatchObject({
        ok: true,
        datos: { caja: { cierre: { esperadoCentavos: cobro.ok ? 9_633 : 0 } } },
      });
      if (!cobro.ok) {
        expect(cobro).toMatchObject(regla('CAJA_CERRADA'));
        await gerente().hace(cobrar, {
          cuentaId,
          totalCentavos: 9_633,
          pagos: [{ metodo: 'tarjeta', montoCentavos: 9_633 }],
        });
      }
      await gerente().hace(cerrarCaja, {
        cajaId: otra.cajaId,
        contadoCentavos: 0,
        fondoDeMananaCentavos: 0,
      });
    }
  });
});

describe('reabrir', () => {
  it('siempre con el PIN de la dueña; guarda el cierre anterior y conserva el folio', async () => {
    const { cajaId } = await abrir();
    await cajero().hace(cerrarCaja, {
      contadoCentavos: 99_000,
      piezas: [{ denominacionCentavos: 50_000, piezas: 1 }],
      sueltoCentavos: 49_000,
      fondoDeMananaCentavos: 20_000,
      motivo: 'Se dio mal el cambio',
    });
    const folio = (await caja(cajaId))?.cierre?.folio;
    const entrada = { cajaId, motivo: 'Se contó mal' };
    expect(await s.como('Dueña').intenta(reabrirCaja, entrada)).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
    expect(await cajero({ autoriza: 'Gerente' }).intenta(reabrirCaja, entrada)).toMatchObject(
      regla('PIN_DE_GERENCIA_INVALIDO'),
    );
    const abierta = await cajero({ autoriza: 'Dueña' }).hace(reabrirCaja, entrada);
    expect(abierta).toMatchObject({
      cierre: null,
      corregidos: [
        {
          reabrio: 'Cajero',
          autorizo: 'Dueña',
          motivo: 'Se contó mal',
          contadoCentavos: 99_000,
          diferenciaCentavos: -1_000,
          // El corte vuelve a esperar los $1,000, y en el cajón sólo quedaron $200.
          retiradoCentavos: 79_000,
        },
      ],
      corte: { esperadoCentavos: 100_000 },
    });
    expect(await cajero({ autoriza: 'Dueña' }).intenta(reabrirCaja, entrada)).toMatchObject(
      regla('TRANSICION_INVALIDA'),
    );
    const { caja: otraVez } = await cajero().hace(cerrarCaja, {
      contadoCentavos: 100_000,
      piezas: [{ denominacionCentavos: 20_000, piezas: 5 }],
      fondoDeMananaCentavos: 0,
    });
    expect(otraVez.cierre).toMatchObject({
      folio,
      diferenciaCentavos: 0,
      piezas: [{ denominacionCentavos: 20_000, piezas: 5 }],
    });
    // Si ya se abrió otra con ese dinero, el corte ya no se toca.
    await abrir(0);
    expect(await cajero({ autoriza: 'Dueña' }).intenta(reabrirCaja, entrada)).toMatchObject(
      regla('TRANSICION_INVALIDA'),
    );
  });

  it('una caja de otra sucursal no existe', async () => {
    const { cajaId } = await abrir();
    await obtenerDb()
      .updateTable('sesiones_caja')
      .set({ sucursal_id: s.ajena.sucursalId })
      .where('id', '=', cajaId)
      .execute();
    expect(await cajero().intenta(verCaja, { cajaId })).toMatchObject(regla('CORTE_NO_ENCONTRADO'));
    for (const [accion, entrada] of [
      [moverCaja, { cajaId, tipo: 'retiro', montoCentavos: 1, motivo: 'Para el hielo' }],
      [cerrarCaja, { cajaId, contadoCentavos: 0, fondoDeMananaCentavos: 0 }],
      [reabrirCaja, { cajaId, motivo: 'Se contó mal' }],
    ] as const) {
      expect(
        await cajero({ autoriza: 'Dueña' }).intenta(accion as typeof cerrarCaja, entrada),
      ).toMatchObject(regla('CAJA_CERRADA'));
    }
  });
});

describe('un servicio entero', () => {
  it('cuadra al centavo, con todo lo que puede pasar en una noche', async () => {
    const con = { autoriza: 'Gerente' } as const;
    await abrir(150_000);
    const uno = await atender(s, 1, [['Sopa', 2], ['Tacos']]);
    const dos = await atender(s, 2, [['Agua', 3]]);
    const tres = await atender(s, 3, [['Tacos', 2]]);
    const cuatro = await atender(s, 4, [['Sopa'], ['Agua']]);

    await s.como('Mesera', con).hace(cancelarRenglon, {
      cuentaId: uno.id,
      lineaId: uno.renglones[0]?.id ?? '',
      piezas: 1,
      motivo: 'Salió frío',
    });
    await cobrarla(uno.id, 26_834, { propinaCentavos: 2_683, recibidoCentavos: 50_000 });
    await cobrarla(dos.id, 17_697, { metodo: 'tarjeta', propinaCentavos: 1_770 });
    await cajero().hace(cobrar, {
      cuentaId: tres.id,
      totalCentavos: 34_402,
      pagos: [
        { metodo: 'efectivo', montoCentavos: 14_402 },
        { metodo: 'transferencia', montoCentavos: 20_000, propinaCentavos: 3_440 },
      ],
    });
    await cobrarla(cuatro.id, 15_532, { propinaCentavos: 1_000 });
    await cajero(con).hace(cancelarCobro, { cuentaId: cuatro.id, motivo: 'Se cobró a otra mesa' });
    await cajero(con).hace(moverCaja, { tipo: 'gasto', montoCentavos: 8_050, motivo: 'Hielo' });
    await cajero(con).hace(moverCaja, { tipo: 'retiro', montoCentavos: 50_000, motivo: 'A la caja fuerte' });
    await cajero(con).hace(moverCaja, { tipo: 'propina_entregada', montoCentavos: 7_893 });

    const esperado = 150_000 + 26_834 + 2_683 + 14_402 - 8_050 - 50_000 - 7_893;
    const { caja: cerrada } = await cajero().hace(cerrarCaja, {
      contadoCentavos: esperado,
      fondoDeMananaCentavos: 100_000,
    });
    expect(cerrada).toMatchObject({
      corte: {
        ventaCentavos: 26_834 + 17_697 + 34_402,
        propinaCentavos: 2_683 + 1_770 + 3_440,
        cuentasCobradas: 4,
        cuentasCanceladas: 1,
        esperadoCentavos: esperado,
        formasDePago: [
          { metodo: 'efectivo', ventaCentavos: 41_236, propinaCentavos: 2_683, devueltoCentavos: 16_532 },
          { metodo: 'tarjeta', totalCentavos: 19_467 },
          { metodo: 'transferencia', totalCentavos: 23_440 },
        ],
      },
      propinaPorEntregarCentavos: 0,
      cancelaciones: { cuantas: 1, importeCentavos: 9_633, perdidaCentavos: 0 },
      cierre: { esperadoCentavos: esperado, diferenciaCentavos: 0, retiradoCentavos: esperado - 100_000 },
    });
    expect(cerrada.corte?.cajon.reduce((suma, uno) => suma + uno.montoCentavos, 0)).toBe(esperado);
    // Y contra la base, sin pasar por las reglas.
    const [enBase] = await obtenerDb()
      .selectFrom('ordenes')
      .select((e) => e.fn.sum<string>('total_centavos').as('total'))
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('estado', '=', 'pagada')
      .execute();
    expect(Number(enBase?.total)).toBe(cerrada.corte?.ventaCentavos);
  });
});
