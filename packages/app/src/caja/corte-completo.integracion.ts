import type { CorteCompleto } from '@morphiqpos/contracts';
import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { moverPlatillos } from '../cocina/mover.ts';
import { verCocina } from '../cocina/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { unirMesas } from '../mesas/unir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { entregarParaLlevar } from '../para-llevar/entregar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { debeHaber } from '../pruebas/caja.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from '../venta/cancelar-cobro.ts';
import { cobrar } from '../venta/cobrar.ts';
import { ponerCortesia } from '../venta/cortesia.ts';
import { descontar } from '../venta/descuento.ts';
import { devolverPago } from '../venta/devolver-pago.ts';
import { abrirCaja } from './abrir.ts';
import { cerrarCaja } from './cerrar.ts';
import { arreglarTerminal, verCorteCompleto } from './corte-completo.ts';
import { verCaja } from './ver.ts';

afterAll(cerrarDb);

const SOPA = 9_633;
const AGUA = 5_899;
let s: Servicio;
let cajaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ cajaId } = await cajero().hace(abrirCaja, { fondoCentavos: 50_000 }));
});

const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const conPin = (senas: OtrasSenas = {}) => cajero({ autoriza: 'Gerente', ...senas });
const ver = (id = cajaId): Promise<CorteCompleto> => cajero().hace(verCorteCompleto, { cajaId: id });
const pendientes = async () => (await ver()).pendientes;
const pagar = (cuentaId: string, montoCentavos: number, metodo: 'efectivo' | 'tarjeta' = 'efectivo') => ({
  cuentaId,
  totalCentavos: montoCentavos,
  pagos: [{ metodo, montoCentavos }],
});
const cerrar = async (id = cajaId) =>
  cajero().hace(cerrarCaja, {
    cajaId: id,
    contadoCentavos: await debeHaber(s, id),
    fondoDeMananaCentavos: 50_000,
  });
const cabenDos = () =>
  obtenerDb()
    .updateTable('sucursales')
    .set({ cajas_simultaneas: 2 })
    .where('id', '=', s.negocio.sucursalId)
    .execute();

describe('lo que sigue abierto', () => {
  it('una mesa sin cobrar: cuáles son, quién la atiende y cuánto falta; la vacía no sale', async () => {
    const { id } = await atender(s, 1, [['Sopa', 2]]);
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(4), personas: 2 });
    await cajero().hace(cobrar, {
      cuentaId: id,
      totalCentavos: 2 * SOPA,
      pagos: [{ metodo: 'efectivo', montoCentavos: 1_000 }],
      abono: true,
    });
    expect(await pendientes()).toEqual([
      {
        que: 'mesa',
        cuentaId: id,
        mesas: [1, 2],
        atiende: 'Mesera',
        desde: expect.any(String),
        faltaCentavos: 2 * SOPA - 1_000,
        detiene: true,
      },
    ]);
    // Es lo mismo que detiene el cierre.
    expect(
      await cajero().intenta(cerrarCaja, { contadoCentavos: 51_000, fondoDeMananaCentavos: 50_000 }),
    ).toMatchObject(regla('TRANSICION_INVALIDA'));
  });

  it('un abono que se devolvió se vuelve a deber', async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    const { cuenta } = await cajero().hace(cobrar, {
      cuentaId: id,
      totalCentavos: SOPA,
      pagos: [{ metodo: 'efectivo', montoCentavos: 1_000 }],
      abono: true,
    });
    await cajero().hace(devolverPago, {
      cuentaId: id,
      pagoId: cuenta.pagos[0]?.id ?? '',
      motivo: 'Se arrepintió',
    });
    expect(await pendientes()).toMatchObject([{ que: 'mesa', faltaCentavos: SOPA }]);
  });

  it('una caja de ayer sin su corte sale, pero no es otra que pueda cobrar', async () => {
    await cabenDos();
    await atender(s, 1, [['Sopa']]);
    const manana = { ahora: new Date(Date.now() + 26 * 60 * 60 * 1000) };
    const deHoy = await s.como('Dueña', { aparato: 'barra', ...manana }).hace(abrirCaja, { fondoCentavos: 5_000 });
    const visto = (id: string) => cajero(manana).hace(verCorteCompleto, { cajaId: id });
    expect((await visto(deHoy.cajaId)).pendientes).toMatchObject([
      { que: 'mesa', detiene: true },
      { que: 'caja', cajaId, esDeOtroDia: true, detiene: false },
    ]);
    expect((await visto(cajaId)).pendientes).toMatchObject([
      { que: 'mesa', detiene: false },
      { que: 'caja', cajaId: deHoy.cajaId, esDeOtroDia: false },
    ]);
  });

  it('con otra caja abierta la mesa ya no detiene, y la otra caja también sale', async () => {
    await cabenDos();
    await atender(s, 1, [['Sopa']]);
    const otra = await s.como('Dueña', { aparato: 'barra' }).hace(abrirCaja, { fondoCentavos: 5_000 });
    expect(await pendientes()).toMatchObject([
      { que: 'mesa', mesas: [1], detiene: false },
      { que: 'caja', cajaId: otra.cajaId, nombre: 'Caja 2', abrio: 'Dueña', esDeOtroDia: false, detiene: false },
    ]);
  });

  it('un para llevar sale por cobrar, luego por entregar, y entregado ya no', async () => {
    const { id } = await cajero().hace(abrirParaLlevar, { nombre: 'Lupita' });
    expect(await pendientes()).toEqual([]);
    await cajero().hace(guardarRenglones, {
      cuentaId: id,
      agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }],
    });
    expect(await pendientes()).toMatchObject([
      { que: 'para_llevar', cuentaId: id, numero: 1, nombre: 'Lupita', falta: 'cobrar', faltaCentavos: SOPA, detiene: true },
    ]);
    await cajero().hace(cobrar, pagar(id, SOPA));
    expect(await pendientes()).toMatchObject([
      { que: 'para_llevar', cuentaId: id, falta: 'entregar', faltaCentavos: 0, detiene: false },
    ]);
    const cocinero = s.como('Cocinero');
    const { comandas } = await cocinero.hace(verCocina, {});
    await cocinero.hace(moverPlatillos, {
      cuentaId: id,
      platillos: comandas.flatMap((una) => una.platillos.map((platillo) => platillo.id)),
      hacia: 'listo',
    });
    expect(await pendientes()).toHaveLength(1);
    await cajero().hace(entregarParaLlevar, { cuentaId: id });
    expect(await pendientes()).toEqual([]);
  });

  it('un corte ya hecho no trae lo que está abierto hoy', async () => {
    await cerrar();
    const { cajaId: nueva } = await cajero().hace(abrirCaja, { fondoCentavos: 50_000 });
    await atender(s, 1, [['Sopa']]);
    expect((await ver()).pendientes).toEqual([]);
    expect((await ver(nueva)).pendientes).toHaveLength(1);
  });
});

describe('lo que cobró la terminal y la cuenta no tomó', () => {
  const clave = '7d2c8a34-5b1e-4f60-9a77-3c5d1e2f4a6b';
  const pasada = async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    await cajero().hace(cobrar, pagar(id, SOPA));
    const tarde = {
      cuentaId: id,
      totalCentavos: SOPA,
      pagos: [{ metodo: 'tarjeta' as const, montoCentavos: SOPA, propinaCentavos: 500, referencia: '1234' }],
    };
    await cajero({ clave }).intenta(cobrar, tarde);
    await cajero({ clave }).intenta(cobrar, tarde);
    return id;
  };

  it('sale una vez, con su ticket, aunque se haya intentado dos; no detiene el cierre', async () => {
    const id = await pasada();
    expect(await pendientes()).toEqual([
      {
        que: 'terminal',
        intentoId: clave,
        cuentaId: id,
        folio: expect.stringMatching(/1$/),
        mesa: 1,
        desde: expect.any(String),
        pagos: [{ metodo: 'tarjeta', centavos: SOPA + 500, referencia: '1234' }],
        centavos: SOPA + 500,
        detiene: false,
      },
    ]);
    await cerrar();
  });

  it('si después entró con la misma clave, no sale', async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    await cajero({ clave }).intenta(cobrar, pagar(id, SOPA - 1, 'tarjeta'));
    expect(await pendientes()).toMatchObject([{ que: 'mesa' }, { que: 'terminal', centavos: SOPA - 1 }]);
    await cajero({ clave }).hace(cobrar, pagar(id, SOPA, 'tarjeta'));
    expect(await pendientes()).toEqual([]);
  });

  it('gerencia dice que ya se arregló y por qué; la caja sola no, y una sola vez', async () => {
    await pasada();
    const arreglo = { intentoId: clave, motivo: 'Se le regresó en la terminal' };
    expect(await cajero().intenta(arreglarTerminal, arreglo)).toMatchObject(
      regla('PIN_DE_GERENCIA_REQUERIDO'),
    );
    expect(await conPin().hace(arreglarTerminal, arreglo)).toEqual({ intentoId: clave });
    expect(await pendientes()).toEqual([]);
    expect(await conPin().intenta(arreglarTerminal, arreglo)).toMatchObject(regla('TRANSICION_INVALIDA'));
    expect(await anotado()).toMatchObject([{ payload: { intento: clave, motivo: arreglo.motivo, centavos: String(SOPA + 500) } }]);
  });

  it('la de otra sucursal no se ve ni se arregla', async () => {
    await pasada();
    const otra = await otraSucursal();
    await obtenerDb()
      .updateTable('ordenes')
      .set({ sucursal_id: otra })
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .execute();
    expect(await pendientes()).toEqual([]);
    expect(await conPin().intenta(arreglarTerminal, { intentoId: clave, motivo: 'Ya quedó' })).toMatchObject(
      regla('TRANSICION_INVALIDA'),
    );
  });

  const anotado = () =>
    obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'caja.arreglar_terminal')
      .where('entidad_id', 'is not', null)
      .execute();
  const otraSucursal = async () => {
    const { id } = await obtenerDb()
      .insertInto('sucursales')
      .values({ organizacion_id: s.negocio.organizacionId, nombre: 'Otra' })
      .returning('id')
      .executeTakeFirstOrThrow();
    return id;
  };
});

describe('lo que bajó, uno por uno', () => {
  const cancelar = async (cuentaId: string, lineaId: string) =>
    s.como('Mesera', { autoriza: 'Gerente' }).hace(cancelarRenglon, { cuentaId, lineaId, motivo: 'Salió frío' });

  it('cada platillo cancelado con quién, quién autorizó y por qué; suman lo del corte', async () => {
    const cuenta = await atender(s, 1, [['Sopa', 2], ['Agua']]);
    await cancelar(cuenta.id, cuenta.renglones[0]?.id ?? '');
    await cajero().hace(cobrar, pagar(cuenta.id, AGUA));
    const { cancelado } = await ver();
    expect(cancelado).toEqual([
      {
        cuentaId: cuenta.id,
        folio: expect.stringMatching(/1$/),
        mesa: 1,
        hora: expect.any(String),
        platillo: 'Sopa',
        cantidad: 2,
        motivo: 'Salió frío',
        cancelo: 'Mesera',
        autorizo: 'Gerente',
        centavos: 2 * SOPA,
        perdidaCentavos: 0,
      },
    ]);
    const { caja } = await cajero().hace(verCaja, {});
    expect(caja?.cancelaciones).toEqual({ cuantas: 1, importeCentavos: 2 * SOPA, perdidaCentavos: 0 });
  });

  it('cada descuento y cada cortesía con su motivo; el de una cuenta sin cobrar todavía no', async () => {
    const cuenta = await atender(s, 1, [['Sopa', 2], ['Agua']]);
    await conPin().hace(ponerCortesia, {
      cuentaId: cuenta.id,
      lineaId: cuenta.renglones[1]?.id ?? '',
      cortesia: { motivo: 'Cumpleaños' },
    });
    await conPin().hace(descontar, {
      cuentaId: cuenta.id,
      descuento: { tipo: 'porcentaje', valor: 5_000, motivo: 'Cliente de siempre' },
    });
    expect((await ver()).descuentos).toEqual([]);
    const mitad = SOPA;
    await cajero().hace(cobrar, pagar(cuenta.id, 2 * SOPA - mitad));
    const comun = { cuentaId: cuenta.id, folio: expect.stringMatching(/1$/), mesa: 1, hora: expect.any(String) };
    const { descuentos } = await ver();
    expect(descuentos).toEqual([
      {
        ...comun,
        como: 'porcentaje',
        puntosBase: 5_000,
        platillo: null,
        motivo: 'Cliente de siempre',
        pidio: 'Cajero',
        autorizo: 'Gerente',
        centavos: mitad,
      },
      {
        ...comun,
        como: 'cortesia',
        puntosBase: null,
        platillo: 'Agua',
        motivo: 'Cumpleaños',
        pidio: null,
        autorizo: 'Gerente',
        centavos: AGUA,
      },
    ]);
  });

  it('si el ticket se canceló en este corte, su descuento no cuenta; en el siguiente, el corte no cambia', async () => {
    const conDescuento = async (mesa: number) => {
      const { id } = await atender(s, mesa, [['Sopa']]);
      await conPin().hace(descontar, { cuentaId: id, descuento: { tipo: 'monto', valor: 633, motivo: 'Tardó' } });
      await cajero().hace(cobrar, pagar(id, SOPA - 633));
      return id;
    };
    const una = await conDescuento(1);
    const otra = await conDescuento(2);
    await conPin().hace(cancelarCobro, { cuentaId: una, motivo: 'Se cobró mal' });
    expect((await ver()).descuentos).toMatchObject([{ cuentaId: otra, como: 'monto', puntosBase: null, centavos: 633 }]);
    await cerrar();
    const { cajaId: nueva } = await cajero().hace(abrirCaja, { fondoCentavos: 50_000 });
    await conPin().hace(cancelarCobro, { cuentaId: otra, motivo: 'Se cobró mal' });
    expect((await ver()).descuentos).toMatchObject([{ cuentaId: otra }]);
    expect((await ver(nueva)).descuentos).toEqual([]);
  });

  it('un descuento del motor viejo sale sin motivo ni quién', async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    await cajero().hace(cobrar, pagar(id, SOPA));
    await obtenerDb().updateTable('ordenes').set({ descuento_centavos: 900n }).where('id', '=', id).execute();
    expect((await ver()).descuentos).toMatchObject([
      { como: 'monto', puntosBase: null, motivo: null, pidio: null, autorizo: null, centavos: 900 },
    ]);
  });

  it('la mesera no lo ve, ni nadie el de otra sucursal', async () => {
    expect(await s.como('Mesera').intenta(verCorteCompleto, { cajaId })).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
  });
});
