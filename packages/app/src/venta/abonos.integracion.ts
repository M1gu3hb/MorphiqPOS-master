import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { cerrarCaja } from '../caja/cerrar.ts';
import { moverCaja } from '../caja/mover.ts';
import { verCaja } from '../caja/ver.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { unirMesas } from '../mesas/unir.ts';
import { cancelarRenglon } from '../orden/cancelar.ts';
import { verSalon } from '../salon/ver-salon.ts';
import { enviarACocina } from '../orden/enviar.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar, descartarParaLlevar } from '../para-llevar/tomar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Servicio } from '../pruebas/servicio.ts';
import { cancelarCobro } from './cancelar-cobro.ts';
import { cobrar } from './cobrar.ts';
import { descontar } from './descuento.ts';
import { devolverPago } from './devolver-pago.ts';
import { dividirCuenta } from './dividir.ts';
import { pedirCuenta } from './pedir-cuenta.ts';
import { verCuenta } from './ver-cuenta.ts';

/** Pagar una cuenta en varias veces: cada pago se guarda cuando ocurre, y lo que falta lo sabe el servidor. */

const SOPA = 9_633;

let s: Servicio;
let cajaId: string;
let cuentaId: string;
beforeEach(async () => {
  s = await servicioDePrueba();
  ({ cajaId } = await cajero().hace(abrirCaja, { fondoCentavos: 0 }));
  ({ id: cuentaId } = await atender(s, 1, [['Sopa']]));
});
afterAll(cerrarDb);

type Forma = 'efectivo' | 'tarjeta' | 'transferencia';
const cajero = (senas: OtrasSenas = {}) => s.como('Cajero', { aparato: 'caja', ...senas });
const enBarra = (senas: OtrasSenas = {}) => s.como('Gerente', { aparato: 'barra', ...senas });
const ver = () => s.como('Mesera').hace(verCuenta, { cuentaId });
const pago = (metodo: Forma, montoCentavos: number, mas: object = {}) => ({ metodo, montoCentavos, ...mas });
const cobro = (totalCentavos: number, pagos: readonly object[], mas: object = {}) => ({
  cuentaId,
  totalCentavos,
  pagos,
  ...mas,
});
const cobra = (falta: number, pagos: readonly object[], mas: object = {}, senas: OtrasSenas = {}) =>
  cajero(senas).intenta(cobrar, cobro(falta, pagos, mas));
const abona = (falta: number, metodo: Forma, monto: number, mas: object = {}, senas: OtrasSenas = {}) =>
  cobra(falta, [pago(metodo, monto, mas)], { abono: true }, senas);
const devuelve = (pagoId: string | undefined, mas: object = {}, senas: OtrasSenas = {}) =>
  cajero(senas).intenta(devolverPago, { cuentaId, pagoId, ...mas });
const corte = async (cual = cajaId) => (await s.como('Dueña').hace(verCaja, { cajaId: cual })).caja?.corte;
const pedir = (platillo: string) =>
  s.como('Mesera').intenta(guardarRenglones, {
    cuentaId,
    agregar: [{ productoId: s.platillo(platillo), cantidad: 1 }],
  });
const anotados = async () =>
  (
    await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'cuenta.cobrar')
      .where('entidad_id', '=', cuentaId)
      .orderBy('id')
      .execute()
  )
    .map(({ payload }) => payload as Record<string, unknown>)
    .filter((uno) => uno['resultado'] !== 'ok');

describe('abonar', () => {
  it('a media cuenta se le puede sumar una mesa vacía, no otra cuenta', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    const mesera = s.como('Mesera');
    const antes = await ver();
    await mesera.hace(unirMesas, { mesas: [s.mesa(2), s.mesa(1)] });
    const { totalCentavos, faltaCentavos, estado } = await ver();
    expect({ totalCentavos, faltaCentavos, estado }).toEqual({
      totalCentavos: antes.totalCentavos,
      faltaCentavos: SOPA - 5_000,
      estado: antes.estado,
    });
    const salon = async () => (await mesera.hace(verSalon, {})).mesas;
    expect((await salon()).find((mesa) => mesa.numero === 2)?.unidaA).toBe(s.mesa(1));

    await mesera.hace(abrirMesa, { mesaId: s.mesa(3), personas: 1 });
    const no = regla('ORDEN_NO_EDITABLE');
    expect(await mesera.intenta(unirMesas, { mesas: [s.mesa(1), s.mesa(3)] })).toMatchObject(no);
    expect(await mesera.intenta(unirMesas, { mesas: [s.mesa(3), s.mesa(1)] })).toMatchObject(no);

    // Al terminar de pagar quedan libres las dos.
    expect(await cobra(SOPA - 5_000, [pago('efectivo', SOPA - 5_000)])).toMatchObject({ ok: true });
    const luego = (await salon()).filter((mesa) => mesa.numero < 3);
    expect(luego.map((mesa) => [mesa.cuentaId, mesa.unidaA])).toEqual([[null, null], [null, null]]);
  });

  it('se guarda en ese momento, la cuenta sigue abierta con lo que falta, y el último la cierra', async () => {
    expect(await ver()).toMatchObject({ faltaCentavos: SOPA, pagos: [] });
    expect(await abona(SOPA, 'tarjeta', 5_000, { propinaCentavos: 500, referencia: '1234' })).toMatchObject({
      ok: true,
      datos: { terminada: false, cuenta: { estado: 'parcialmente_pagada', faltaCentavos: SOPA - 5_000 } },
    });
    // Otro aparato ve lo ya pagado y lo que falta.
    const aMedias = await ver();
    expect(aMedias).toMatchObject({
      mesas: [1],
      faltaCentavos: SOPA - 5_000,
      pagos: [{ metodo: 'tarjeta', montoCentavos: 5_000, propinaCentavos: 500, devuelto: false }],
    });
    expect(aMedias.folio).not.toBe('');
    expect(await cobra(SOPA - 5_000, [pago('efectivo', SOPA - 5_000)])).toMatchObject({
      datos: { terminada: true, cuenta: { estado: 'pagada', faltaCentavos: 0, folio: aMedias.folio, mesas: [] } },
    });
    expect(await corte()).toMatchObject({ ventaCentavos: SOPA, propinaCentavos: 500, cuentasCobradas: 1 });
  });

  it('un abono no llega a lo que falta ni lo pasa, y lleva algo de la cuenta', async () => {
    for (const monto of [SOPA, SOPA + 1]) {
      expect(await abona(SOPA, 'efectivo', monto)).toMatchObject(regla('PAGO_NO_CUADRA'));
    }
    expect(await abona(SOPA, 'efectivo', 0, { propinaCentavos: 100 })).toMatchObject(regla('PAGO_NO_CUADRA'));
    expect(await cobra(SOPA, [], { abono: true })).toMatchObject(regla('PAGO_NO_CUADRA'));
    // Y sin decir que es un abono, tiene que estar completo.
    expect(await cobra(SOPA, [pago('efectivo', 5_000)])).toMatchObject(regla('PAGO_NO_CUADRA'));
    expect((await ver()).pagos).toEqual([]);
  });

  it('nadie cobra dos veces lo mismo: ni con la cuenta vieja en la pantalla, ni dos a la vez', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    const viejo = regla('TOTAL_DESACTUALIZADO');
    expect(await abona(SOPA, 'tarjeta', 5_000)).toMatchObject(viejo);
    expect(await cobra(SOPA, [pago('tarjeta', SOPA)])).toMatchObject(viejo);
    const falta = SOPA - 5_000;
    const dos = await Promise.all([
      cobra(falta, [pago('efectivo', falta)]),
      enBarra().intenta(cobrar, cobro(falta, [pago('tarjeta', falta)], { cajaId })),
    ]);
    expect(dos.filter((uno) => uno.ok)).toHaveLength(1);
    const { pagos } = await ver();
    expect(pagos.reduce((suma, uno) => suma + uno.montoCentavos, 0)).toBe(SOPA);
  });

  it('lo de un para llevar no sale a cocina hasta que se termina de pagar', async () => {
    ({ id: cuentaId } = await cajero().hace(abrirParaLlevar, {}));
    await cajero().hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }],
    });
    expect(await abona(SOPA, 'efectivo', 5_000)).toMatchObject({ ok: true });
    expect((await ver()).renglones).toMatchObject([{ enviado: false }]);
    expect(await cajero().intenta(descartarParaLlevar, { cuentaId })).toMatchObject({
      error: { mensaje: 'Ese pedido ya tiene algo pagado: primero devuélvelo.' },
    });
    expect(await cobra(SOPA - 5_000, [pago('efectivo', SOPA - 5_000)])).toMatchObject({ ok: true });
    expect((await ver()).renglones).toMatchObject([{ enviado: true }]);
  });

  it('una parte también se paga en varias veces, y las demás no se enteran', async () => {
    const { partes } = await s.como('Mesera').hace(dividirCuenta, { cuentaId, personas: 2 });
    const [una = 0, otra = 0] = partes.map((parte) => parte.totalCentavos);
    expect(await cobra(una, [pago('tarjeta', 1_000)], { parte: 1, abono: true })).toMatchObject({ ok: true });
    expect(await ver()).toMatchObject({
      faltaCentavos: SOPA - 1_000,
      partes: [
        { pagada: false, faltaCentavos: una - 1_000 },
        { pagada: false, faltaCentavos: otra },
      ],
    });
    await cobra(una - 1_000, [pago('efectivo', una - 1_000)], { parte: 1 });
    expect((await ver()).partes).toMatchObject([{ pagada: true, faltaCentavos: 0 }, { pagada: false }]);
    expect(await cobra(otra, [pago('efectivo', otra)], { parte: 2 })).toMatchObject({
      datos: { terminada: true },
    });
  });
});

describe('la terminal ya cobró', () => {
  const clave = 'intento-del-aparato-1';

  it('preguntar otra vez con la misma clave nunca cobra dos veces, ni con la cuenta ya cerrada', async () => {
    const primero = await abona(SOPA, 'tarjeta', 5_000, {}, { clave });
    expect(primero).toMatchObject({ ok: true, reintento: false });
    // Se apagó el aparato: al volver manda lo mismo, desde donde sea.
    const alVolver = await enBarra({ clave }).intenta(
      cobrar,
      cobro(SOPA, [pago('tarjeta', 5_000)], { abono: true }),
    );
    expect(alVolver).toMatchObject({ ok: true, reintento: true });
    await cobra(SOPA - 5_000, [pago('efectivo', SOPA - 5_000)]);
    expect(await abona(SOPA, 'tarjeta', 5_000, {}, { clave })).toMatchObject({ ok: true, reintento: true });
    // Con la misma clave y otros datos: ya quedó antes. Tampoco cobra.
    expect(await abona(SOPA - 5_000, 'tarjeta', 1_000, {}, { clave })).toMatchObject({
      error: { codigo: 'IDEMPOTENCIA_CONFLICTO' },
    });
    expect((await ver()).pagos).toHaveLength(2);
    expect(await anotados()).toEqual([]);
  });

  it('si la cuenta se cerró en otro aparato, se dice por qué y queda anotado lo que cobró', async () => {
    await cobra(SOPA, [pago('efectivo', SOPA)]);
    const tarde = await abona(SOPA, 'tarjeta', 5_000, { propinaCentavos: 500, referencia: '1234' }, { clave });
    expect(tarde).toMatchObject({
      ok: false,
      error: {
        codigo: 'REGLA_DE_NEGOCIO',
        mensaje: 'Esa cuenta ya se cobró o se canceló. Lo que ya cobró la terminal quedó anotado.',
        datos: { regla: 'ORDEN_NO_EDITABLE', quedoAnotado: true },
      },
    });
    expect((await ver()).pagos).toHaveLength(1);
    expect(await anotados()).toMatchObject([
      {
        resultado: 'rechazado',
        codigo: 'ORDEN_NO_EDITABLE',
        intento: clave,
        cobradoSinAplicar: [
          { metodo: 'tarjeta', montoCentavos: 5_000, propinaCentavos: 500, referencia: '1234' },
        ],
      },
    ]);
  });

  it('también si cambió lo que falta; corregido con la misma clave entra una sola vez', async () => {
    await abona(SOPA, 'efectivo', 1_000);
    expect(await abona(SOPA, 'transferencia', 5_000, {}, { clave })).toMatchObject({
      error: { datos: { regla: 'TOTAL_DESACTUALIZADO', quedoAnotado: true } },
    });
    expect(await abona(SOPA - 1_000, 'transferencia', 5_000, {}, { clave })).toMatchObject({ ok: true });
    expect(await ver()).toMatchObject({ faltaCentavos: SOPA - 6_000 });
    expect(await anotados()).toMatchObject([{ intento: clave }]);
  });

  it('del efectivo no se anota nada: sigue en la mano de quien cobra', async () => {
    await cobra(SOPA, [pago('efectivo', SOPA)]);
    const tarde = await abona(SOPA, 'efectivo', 5_000);
    expect(tarde).toMatchObject({ error: { mensaje: 'Esa cuenta ya se cobró o se canceló.' } });
    expect(JSON.stringify(tarde)).not.toContain('quedoAnotado');
    expect(await anotados()).toEqual([]);
  });
});

describe('con algo ya pagado', () => {
  const renglones = async () => (await ver()).renglones;
  const cancela = async (renglon: number) =>
    s.como('Gerente').intenta(cancelarRenglon, {
      cuentaId,
      lineaId: (await renglones())[renglon]?.id,
      motivo: 'Cambió de opinión',
    });

  it('se puede pedir más: se cobra lo que falte, y sigue a medio pagar', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    expect(await pedir('Agua')).toMatchObject({ ok: true });
    await s.como('Mesera').hace(enviarACocina, { cuentaId });
    const { totalCentavos, faltaCentavos, estado } = await ver();
    expect(totalCentavos).toBeGreaterThan(SOPA);
    expect({ faltaCentavos, estado }).toEqual({
      faltaCentavos: totalCentavos - 5_000,
      estado: 'parcialmente_pagada',
    });
    expect(await cobra(faltaCentavos, [pago('efectivo', faltaCentavos)])).toMatchObject({
      datos: { terminada: true },
    });
  });

  it('la cuenta no baja de lo pagado; justo hasta ahí sí, y se cierra sin cobrar más', async () => {
    await pedir('Agua');
    await s.como('Mesera').hace(enviarACocina, { cuentaId });
    const { totalCentavos } = await ver();
    await abona(totalCentavos, 'tarjeta', SOPA);
    const antes = await ver();
    const no = regla('ORDEN_NO_EDITABLE');
    expect(await cancela(0)).toMatchObject(no);
    const mitad = { tipo: 'porcentaje', valor: 5_000, motivo: 'Cliente frecuente' };
    expect(await s.como('Gerente').intenta(descontar, { cuentaId, descuento: mitad })).toMatchObject(no);
    expect(await ver()).toEqual(antes);
    expect(await cancela(1)).toMatchObject({ ok: true });
    expect(await ver()).toMatchObject({ totalCentavos: SOPA, faltaCentavos: 0 });
    expect(await cobra(0, [])).toMatchObject({ datos: { terminada: true, cuenta: { estado: 'pagada' } } });
  });

  const dividir = (personas: number, reparto: object[] = []) =>
    s.como('Mesera').intenta(dividirCuenta, { cuentaId, personas, reparto });
  const partes = async () => (await ver()).partes;
  const pagaParte = async (parte: number) => {
    const falta = (await partes()).find((una) => una.indice === parte)?.faltaCentavos ?? 0;
    return cobra(falta, [pago('efectivo', falta)], { parte });
  };

  it('uno paga y se va, los demás piden otra ronda: se reparte sola entre los que quedan', async () => {
    await dividir(3);
    const [una = 0] = (await partes()).map((parte) => parte.totalCentavos);
    await pagaParte(1);
    await cobra(una, [pago('tarjeta', 1_000)], { parte: 2, abono: true });
    expect(await pedir('Agua')).toMatchObject({ ok: true });
    await s.como('Mesera').hace(enviarACocina, { cuentaId });
    const { totalCentavos, partes: quedan } = await ver();
    const [pagada, segunda, tercera] = quedan;
    expect(pagada).toEqual({ indice: 1, totalCentavos: una, pagada: true, faltaCentavos: 0 });
    const deLosDos = totalCentavos - una;
    expect([segunda?.totalCentavos, tercera?.totalCentavos]).toEqual([
      Math.ceil(deLosDos / 2),
      Math.floor(deLosDos / 2),
    ]);
    // Lo que ya había dado la segunda, se le sigue tomando en cuenta.
    expect(segunda?.faltaCentavos).toBe((segunda?.totalCentavos ?? 0) - 1_000);
    await pagaParte(2);
    expect(await pagaParte(3)).toMatchObject({ datos: { terminada: true } });
    const { pagos } = await ver();
    expect(pagos.reduce((suma, uno) => suma + uno.montoCentavos, 0)).toBe(totalCentavos);
  });

  it('dividida por platillo, lo que falta se suelta: se cobra junto o se vuelve a dividir parejo', async () => {
    await pedir('Agua');
    await pedir('Tacos');
    await s.como('Mesera').hace(enviarACocina, { cuentaId });
    const toma = (await renglones()).map(({ id }, i) => ({ lineaId: id, persona: i + 1, piezas: 1 }));
    await dividir(3, toma);
    const [una = 0] = (await partes()).map((parte) => parte.totalCentavos);
    await pagaParte(1);
    await pedir('Agua');
    await s.como('Mesera').hace(enviarACocina, { cuentaId });
    const { faltaCentavos, totalCentavos } = await ver();
    expect(await ver()).toMatchObject({ partes: [], faltaCentavos: totalCentavos - una });

    expect(await dividir(2, toma.slice(0, 1))).toMatchObject(regla('DIVISION_NO_CUADRA'));
    expect(await dividir(2)).toMatchObject({ ok: true });
    // La persona 1 ya pagó: las que quedan son la 2 y la 3.
    expect(await partes()).toMatchObject([
      { indice: 2, faltaCentavos: Math.ceil(faltaCentavos / 2) },
      { indice: 3, faltaCentavos: Math.floor(faltaCentavos / 2) },
    ]);
    await pagaParte(3);
    expect(await pagaParte(2)).toMatchObject({ datos: { terminada: true } });
  });

  it('un abono de todos y luego se divide: cada quien paga lo que falta, también si piden más', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    await dividir(2);
    expect((await partes()).map((parte) => parte.faltaCentavos)).toEqual([2_317, 2_316]);
    await pedir('Agua');
    await s.como('Mesera').hace(enviarACocina, { cuentaId });
    const { faltaCentavos, totalCentavos } = await ver();
    expect(faltaCentavos).toBe(totalCentavos - 5_000);
    const deCadaQuien = (await partes()).map((parte) => parte.faltaCentavos);
    expect(deCadaQuien.reduce((a, b) => a + b, 0)).toBe(faltaCentavos);
    await pagaParte(1);
    expect(await pagaParte(2)).toMatchObject({ datos: { terminada: true } });
  });

  it('se vuelve a pedir la cuenta, y sigue a medio pagar', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    expect(await s.como('Mesera').intenta(pedirCuenta, { cuentaId })).toMatchObject({
      datos: { estado: 'parcialmente_pagada', faltaCentavos: SOPA - 5_000 },
    });
  });
});

describe('devolver un pago', () => {
  const pagos = async () => (await ver()).pagos;

  it('el efectivo se quita de un toque, sale del cajón y la cuenta lo vuelve a deber', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    const [uno] = (await cajero().hace(verCuenta, { cuentaId })).pagos;
    expect(uno?.sePuedeQuitar).toBe('toque');
    // Desde un aparato que no es esa caja, no.
    expect((await pagos())[0]?.sePuedeQuitar).toBe('permiso');
    expect(await devuelve(uno?.id)).toMatchObject({
      ok: true,
      datos: { estado: 'cuenta_solicitada', faltaCentavos: SOPA, pagos: [{ devuelto: true, sePuedeQuitar: 'no' }] },
    });
    expect(await corte()).toMatchObject({ ventaCentavos: 0, esperadoCentavos: 0, cuentasCanceladas: 0 });
    // No es un ticket cancelado: se le sigue cobrando.
    const { caja } = await s.como('Dueña').hace(verCaja, { cajaId });
    expect(caja?.cuentas).toMatchObject([
      { cuentaId, cancelada: false, devoluciones: [{ montoCentavos: 5_000 }] },
    ]);
    expect(await devuelve(uno?.id)).toMatchObject(regla('TRANSICION_INVALIDA'));
    // Vuelve a estar como antes de cobrar: se puede dividir.
    expect(await s.como('Mesera').intenta(dividirCuenta, { cuentaId, personas: 2 })).toMatchObject({ ok: true });
  });

  it('el de tarjeta pide el PIN de gerencia y su motivo, y no mueve el cajón', async () => {
    await abona(SOPA, 'efectivo', 1_000);
    await abona(SOPA - 1_000, 'tarjeta', 5_000, { propinaCentavos: 500 });
    const tarjeta = (await pagos()).find((uno) => uno.metodo === 'tarjeta');
    expect(tarjeta?.sePuedeQuitar).toBe('permiso');
    const motivo = 'Se pasó la tarjeta equivocada';
    expect(await devuelve(tarjeta?.id, { motivo })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    const conPin = { autoriza: 'Gerente' } as const;
    expect(await devuelve(tarjeta?.id, {}, conPin)).toMatchObject(regla('MOTIVO_OBLIGATORIO'));
    expect(await devuelve(tarjeta?.id, { motivo }, conPin)).toMatchObject({
      datos: { estado: 'parcialmente_pagada', faltaCentavos: SOPA - 1_000 },
    });
    expect(await corte()).toMatchObject({ ventaCentavos: 1_000, propinaCentavos: 0, esperadoCentavos: 1_000 });
  });

  it('el efectivo que está en la caja de otro aparato pide PIN y motivo, y queda quién autorizó', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    const [uno] = await pagos();
    const motivo = 'Se arrepintió';
    const enPiso = { aparato: 'piso' } as const;
    const conPin = { ...enPiso, autoriza: 'Gerente' } as const;
    expect(await devuelve(uno?.id, { motivo }, enPiso)).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await devuelve(uno?.id, {}, conPin)).toMatchObject(regla('MOTIVO_OBLIGATORIO'));
    expect(await devuelve(uno?.id, { motivo }, conPin)).toMatchObject({ datos: { faltaCentavos: SOPA } });
    expect((await corte())?.esperadoCentavos).toBe(0);
    const devoluciones = await obtenerDb()
      .selectFrom('devoluciones')
      .select(['motivo', 'autoriza_id'])
      .where('orden_id', '=', cuentaId)
      .execute();
    expect(devoluciones).toEqual([{ motivo, autoriza_id: s.empleo('Gerente') }]);
  });

  it('dos toques a la vez lo devuelven una vez', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    const [uno] = await pagos();
    const dos = await Promise.all([devuelve(uno?.id), devuelve(uno?.id)]);
    expect(dos.filter((cada) => cada.ok)).toHaveLength(1);
    expect((await corte())?.esperadoCentavos).toBe(0);
  });

  it('si el efectivo ya salió del cajón, no hay con qué regresarlo', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    await cajero().hace(moverCaja, { tipo: 'retiro', montoCentavos: 4_000, motivo: 'A la caja fuerte' });
    expect(await devuelve((await pagos())[0]?.id)).toMatchObject(regla('EFECTIVO_INSUFICIENTE'));
  });

  it('si su propina ya se entregó, lo autoriza gerencia', async () => {
    await abona(SOPA, 'efectivo', 5_000, { propinaCentavos: 700 });
    await cajero({ autoriza: 'Gerente' }).hace(moverCaja, {
      tipo: 'propina_entregada',
      montoCentavos: 700,
      motivo: 'Al equipo',
    });
    const [uno] = (await cajero().hace(verCuenta, { cuentaId })).pagos;
    expect(uno?.sePuedeQuitar).toBe('permiso');
    const motivo = 'Se arrepintió';
    expect(await devuelve(uno?.id, { motivo })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
  });

  it('de una parte ya pagada, esa parte vuelve a deberse', async () => {
    const { partes } = await s.como('Mesera').hace(dividirCuenta, { cuentaId, personas: 2 });
    const [una = 0] = partes.map((parte) => parte.totalCentavos);
    await cobra(una, [pago('efectivo', una)], { parte: 1 });
    expect(await devuelve((await pagos())[0]?.id)).toMatchObject({
      datos: { estado: 'cuenta_solicitada', partes: [{ pagada: false, faltaCentavos: una }, { pagada: false }] },
    });
  });

  describe('después de dividir lo que faltaba', () => {
    const divide = (personas: number, reparto: readonly object[] = []) =>
      s.como('Mesera').hace(dividirCuenta, { cuentaId, personas, reparto: reparto as [] });
    const faltan = async () => (await ver()).partes.map((parte) => (parte.pagada ? null : parte.faltaCentavos));
    /** Cada quien paga la suya. Contesta si la última cerró la cuenta. */
    const paganTodas = async () => {
      let terminada = false;
      for (const { indice, pagada, faltaCentavos } of (await ver()).partes) {
        if (pagada) continue;
        const pagos = [pago('efectivo', faltaCentavos)];
        ({ terminada } = await cajero().hace(cobrar, { ...cobro(faltaCentavos, pagos), pagos, parte: indice }));
      }
      return terminada;
    };

    it('lo devuelto se reparte entre las partes, y la cuenta cierra completa', async () => {
      await abona(SOPA, 'efectivo', 5_000);
      await divide(2);
      expect(await faltan()).toEqual([2_317, 2_316]);
      expect(await devuelve((await pagos())[0]?.id)).toMatchObject({
        datos: { estado: 'cuenta_solicitada', faltaCentavos: SOPA },
      });
      expect(await faltan()).toEqual([4_817, 4_816]);
      expect(await paganTodas()).toBe(true);
      expect(await corte()).toMatchObject({ ventaCentavos: SOPA, esperadoCentavos: SOPA });
    });

    it('la parte que ya se pagó no se mueve; la que ya dio algo, tampoco pierde lo suyo', async () => {
      await abona(SOPA, 'efectivo', 5_001);
      await divide(3);
      const [una = 0] = (await faltan()).map(Number);
      await cobra(una, [pago('efectivo', una)], { parte: 1 });
      await cobra(1_544, [pago('efectivo', 1_000)], { parte: 2, abono: true });
      await devuelve((await pagos())[0]?.id);
      const { partes, faltaCentavos } = await ver();
      expect(partes[0]).toMatchObject({ pagada: true, totalCentavos: una });
      expect(partes.reduce((suma, parte) => suma + parte.faltaCentavos, 0)).toBe(faltaCentavos);
      expect(faltaCentavos).toBe(SOPA - una - 1_000);
      expect(await paganTodas()).toBe(true);
      expect((await corte())?.ventaCentavos).toBe(SOPA);
    });

    it('si la parte que se devuelve ya no está en la división, los demás la cubren', async () => {
      await pedir('Sopa');
      await s.como('Mesera').hace(enviarACocina, { cuentaId });
      const [una = 0] = (await divide(3)).partes.map((parte) => parte.totalCentavos);
      await cobra(una, [pago('efectivo', una)], { parte: 1 });
      await divide(2);
      await devuelve((await pagos())[0]?.id);
      expect(await faltan()).toEqual([SOPA, SOPA]);
      expect(await paganTodas()).toBe(true);
    });

    it('si cada quien pagaba lo suyo, a su parte sólo le regresa lo que ella dio', async () => {
      await pedir('Agua');
      const { renglones } = (await s.como('Mesera').hace(enviarACocina, { cuentaId })).cuenta;
      const reparto = renglones.map((renglon, i) => ({ lineaId: renglon.id, persona: i + 1, piezas: 1 }));
      await divide(2, reparto);
      expect(await faltan()).toEqual([SOPA, 5_899]);
      await cobra(5_899, [pago('efectivo', 5_899)], { parte: 2 });
      await devuelve((await pagos())[0]?.id);
      expect(await faltan()).toEqual([SOPA, 5_899]);
    });

    it('cancelar sólo lo de una caja también vuelve a repartir', async () => {
      await obtenerDb()
        .updateTable('sucursales')
        .set({ cajas_simultaneas: 2 })
        .where('id', '=', s.negocio.sucursalId)
        .execute();
      await enBarra().hace(abrirCaja, { fondoCentavos: 0 });
      await abona(SOPA, 'efectivo', 3_000);
      await enBarra().hace(cobrar, { ...cobro(6_633, []), pagos: [pago('efectivo', 3_000)], abono: true });
      await divide(2);
      expect(await faltan()).toEqual([1_817, 1_816]);
      await enBarra().hace(cancelarCobro, { cuentaId, motivo: 'No les gustó' });
      expect(await faltan()).toEqual([3_317, 3_316]);
      expect(await paganTodas()).toBe(true);
      expect((await corte())?.ventaCentavos).toBe(SOPA);
    });

    it('si las partes no suman la cuenta, la última no la cierra y no se guarda nada', async () => {
      const [una = 0] = (await divide(2)).partes.map((parte) => parte.totalCentavos);
      await cobra(una, [pago('efectivo', una)], { parte: 1 });
      await obtenerDb()
        .updateTable('partes_cuenta')
        .set({ total_centavos: 1_000n })
        .where('orden_id', '=', cuentaId)
        .where('indice', '=', 2)
        .execute();
      expect(await cobra(1_000, [pago('efectivo', 1_000)], { parte: 2 })).toMatchObject(regla('PAGO_NO_CUADRA'));
      expect(await ver()).toMatchObject({ estado: 'parcialmente_pagada', faltaCentavos: SOPA - una });
      expect((await corte())?.ventaCentavos).toBe(una);
      // Se arregla dividiendo otra vez, o cobrando junto lo que falta.
      await divide(1);
      expect(await cobra(SOPA - una, [pago('efectivo', SOPA - una)])).toMatchObject({ datos: { terminada: true } });
    });
  });

  it('con la cuenta ya cobrada no: para eso se cancela el cobro', async () => {
    await cobra(SOPA, [pago('efectivo', SOPA)]);
    const [uno] = await pagos();
    expect(uno?.sePuedeQuitar).toBe('no');
    expect(await devuelve(uno?.id)).toMatchObject(regla('TRANSICION_INVALIDA'));
  });
});

describe('cada pago es de la caja donde entró', () => {
  let otra: string;
  beforeEach(async () => {
    await obtenerDb()
      .updateTable('sucursales')
      .set({ cajas_simultaneas: 2 })
      .where('id', '=', s.negocio.sucursalId)
      .execute();
    ({ cajaId: otra } = await enBarra().hace(abrirCaja, { fondoCentavos: 0 }));
  });
  const enDos = async () => {
    await abona(SOPA, 'efectivo', 5_000, { propinaCentavos: 500 });
    const falta = SOPA - 5_000;
    expect(await enBarra().intenta(cobrar, cobro(falta, [pago('efectivo', falta)]))).toMatchObject({ ok: true });
    return falta;
  };
  const motivo = 'No les gustó';

  it('cancelar un cobro de dos cajas: cada una devuelve lo suyo y dice dónde está lo demás', async () => {
    const falta = await enDos();
    const enBarraPrimero = await enBarra().hace(cancelarCobro, { cuentaId, motivo });
    expect(enBarraPrimero).toMatchObject({
      cuenta: { estado: 'pagada', pagos: [{ devuelto: false }, { devuelto: true }] },
      devuelto: [{ montoCentavos: falta }],
      enOtrasCajas: [
        { cajaId, caja: 'Caja 1', montoCentavos: 5_000, propinaCentavos: 500, sePuedeUsar: true },
      ],
    });
    expect((await corte(otra))?.esperadoCentavos).toBe(0);
    expect((await corte())?.esperadoCentavos).toBe(5_500);

    // Repetirlo en Barra no saca nada más: dice cuánto y dónde.
    const otraVez = await enBarra().intenta(cancelarCobro, { cuentaId, motivo });
    expect(otraVez).toMatchObject(regla('CAJA_SIN_ELEGIR'));
    expect(otraVez).toMatchObject({
      error: {
        mensaje: 'Se devuelve desde donde entró: $55.00 en Caja 1.',
        datos: { cajaId, sePuedeUsar: true },
      },
    });
    // Y ahí mismo se puede, diciendo cuál.
    expect(await enBarra().hace(cancelarCobro, { cuentaId, motivo, cajaId })).toMatchObject({
      cuenta: { estado: 'reembolsada' },
      devuelto: [{ montoCentavos: 5_000, propinaCentavos: 500 }],
      enOtrasCajas: [],
    });
    expect((await corte())?.esperadoCentavos).toBe(0);
  });

  it('si aquella ya hizo su corte, sale de la de hoy', async () => {
    const falta = await enDos();
    await cajero().hace(cerrarCaja, { contadoCentavos: 5_500, fondoDeMananaCentavos: 0 });
    await enBarra().hace(moverCaja, { tipo: 'entrada_cambio', montoCentavos: 10_000, motivo: 'Cambio' });
    expect(await enBarra().hace(cancelarCobro, { cuentaId, motivo })).toMatchObject({
      cuenta: { estado: 'reembolsada' },
      devuelto: [{ montoCentavos: 5_000 }, { montoCentavos: falta }],
      enOtrasCajas: [],
    });
    expect((await corte(otra))?.esperadoCentavos).toBe(10_000 - 5_500);
    expect((await corte())?.esperadoCentavos).toBe(5_500);
  });

  it('a medio pagar: lo devuelto se vuelve a deber y lo de la otra caja sigue contando', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    const enLaBarra = cobro(SOPA - 5_000, [pago('tarjeta', 1_000)], { abono: true });
    expect(await enBarra().intenta(cobrar, enLaBarra)).toMatchObject({ ok: true });
    expect(await enBarra().hace(cancelarCobro, { cuentaId, motivo })).toMatchObject({
      cuenta: { estado: 'parcialmente_pagada', faltaCentavos: SOPA - 5_000 },
      enOtrasCajas: [{ cajaId, montoCentavos: 5_000 }],
    });
  });

  it('un abono también se devuelve desde donde entró', async () => {
    await abona(SOPA, 'efectivo', 5_000);
    const pagoId = (await ver()).pagos[0]?.id;
    const barra = (mas: object) => enBarra().intenta(devolverPago, { cuentaId, pagoId, motivo, ...mas });
    expect(await barra({})).toMatchObject(regla('CAJA_SIN_ELEGIR'));
    expect(await barra({ cajaId })).toMatchObject({ datos: { faltaCentavos: SOPA } });
    expect((await corte())?.esperadoCentavos).toBe(0);
    expect((await corte(otra))?.esperadoCentavos).toBe(0);
  });

  it('el corte lo cuenta ahí, aunque la cuenta se termine de cobrar en otra', async () => {
    await abona(SOPA, 'efectivo', 5_000, { propinaCentavos: 500 });
    const { caja } = await cajero().hace(cerrarCaja, { contadoCentavos: 5_500, fondoDeMananaCentavos: 0 });
    expect(caja).toMatchObject({ corte: { ventaCentavos: 5_000, propinaCentavos: 500 } });

    // El efectivo de un corte ya hecho no se quita de un toque.
    const [uno] = (await ver()).pagos;
    expect(uno?.sePuedeQuitar).toBe('permiso');
    expect(
      await s.como('Cajero').intenta(devolverPago, { cuentaId, pagoId: uno?.id, motivo: 'Se arrepintió' }),
    ).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));

    const falta = SOPA - 5_000;
    expect(await enBarra().intenta(cobrar, cobro(falta, [pago('tarjeta', falta)]))).toMatchObject({
      datos: { terminada: true },
    });
    expect(await corte()).toMatchObject({ ventaCentavos: 5_000, propinaCentavos: 500, esperadoCentavos: 5_500 });
    expect(await corte(otra)).toMatchObject({ ventaCentavos: falta, propinaCentavos: 0, esperadoCentavos: 0 });
  });
});
