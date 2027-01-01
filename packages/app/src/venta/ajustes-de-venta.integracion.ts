import { cerrarDb, obtenerDb } from '@morphiqpos/data';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { abrirCaja } from '../caja/abrir.ts';
import { abrirMesa } from '../mesas/abrir.ts';
import { unirMesas } from '../mesas/unir.ts';
import { guardarRenglones } from '../orden/guardar.ts';
import { abrirParaLlevar } from '../para-llevar/tomar.ts';
import { atender, regla } from '../pruebas/atender.ts';
import { servicioDePrueba, type OtrasSenas, type Quien, type Servicio } from '../pruebas/servicio.ts';
import { fijarAjustesDeVenta, verAjustesDeVenta } from './ajustes-de-venta.ts';
import { cobrar } from './cobrar.ts';
import { descontar } from './descuento.ts';
import { dividirCuenta } from './dividir.ts';

/** «Ventas y cobro»: lo que decide la dueña, y que la venta le haga caso. */

let s: Servicio;
beforeEach(async () => {
  s = await servicioDePrueba();
});
afterAll(cerrarDb);

const fijar = (cambio: Record<string, unknown>, senas: OtrasSenas = {}, quien: Quien = 'Dueña') =>
  s.como(quien, senas).intenta(fijarAjustesDeVenta, cambio);
const ajustes = (quien: Quien = 'Mesera') => s.como(quien).hace(verAjustesDeVenta, {});
const sinPermiso = (mensaje: string) => ({ ok: false, error: { codigo: 'SIN_PERMISO', mensaje } });
const valores = async () =>
  (
    await obtenerDb()
      .selectFrom('configuracion')
      .select('valores')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .executeTakeFirst()
  )?.valores as Record<string, unknown>;
const ponerValores = (como: Record<string, unknown>) =>
  obtenerDb()
    .insertInto('configuracion')
    .values({ organizacion_id: s.negocio.organizacionId, valores: JSON.stringify(como) })
    .execute();
const topesGuardados = () =>
  obtenerDb()
    .selectFrom('topes_descuento')
    .select(['rol', 'tope_bp', 'tope_centavos'])
    .where('organizacion_id', '=', s.negocio.organizacionId)
    .orderBy('rol')
    .execute();

const DE_FABRICA = {
  iva: { puntosBase: 0, incluido: true },
  formasDePago: ['efectivo', 'tarjeta', 'transferencia'],
  cobran: 'piso',
  dividir: true,
  alDividir: 'iguales',
  anotarBilletes: false,
  cobroConTerminal: false,
  propina: { activa: true, sugeridas: [10, 15, 20], puesta: 10, elige: 'cliente' },
  motivos: { cancelar: null, descuento: null, cortesia: null },
  cuentasAbiertas: 0,
  descuentos: {
    activos: true,
    topes: {
      mesero: { puntosBase: 1_000, centavos: null },
      cajero: { puntosBase: 1_000, centavos: null },
      gerente: { puntosBase: 10_000, centavos: null },
      administrador: { puntosBase: 10_000, centavos: null },
    },
  },
};

describe('guardar los ajustes de venta', () => {
  it('uno o varios; los demás, y lo que guarda el viejo, se quedan', async () => {
    await ponerValores({ mensaje_ticket: 'Gracias', cajero_paga_del_cajon: true });
    expect(await ajustes()).toEqual(DE_FABRICA);
    expect(await fijar({ propina: { sugeridas: [18, 12] } })).toMatchObject({ ok: true });
    expect(
      await fijar({ cobran: 'caja', formasDePago: ['tarjeta', 'efectivo'] }, { autoriza: 'Dueña' }),
    ).toMatchObject({
      datos: { cobran: 'caja' },
    });
    expect(await ajustes()).toEqual({
      ...DE_FABRICA,
      cobran: 'caja',
      formasDePago: ['efectivo', 'tarjeta'],
      // Quitaron la que salía puesta: queda ninguna, y así se guarda.
      propina: { ...DE_FABRICA.propina, sugeridas: [12, 18], puesta: null },
    });
    expect(await valores()).toMatchObject({ mensaje_ticket: 'Gracias', cajero_paga_del_cajon: true });
  });

  it('sólo la dueña y la administración; los ve quien atiende, no la cocina; y queda quién cambió qué', async () => {
    for (const quien of ['Gerente', 'Cajero', 'Mesera', 'Cocinero'] as const) {
      expect(await fijar({ dividir: false }, {}, quien)).toMatchObject({ error: { codigo: 'SIN_PERMISO' } });
    }
    expect(await s.como('Cocinero').intenta(verAjustesDeVenta, {})).toMatchObject({
      error: { codigo: 'SIN_PERMISO' },
    });
    await fijar({ dividir: false, propina: { activa: false } });
    const { payload } = await obtenerDb()
      .selectFrom('auditoria')
      .select('payload')
      .where('organizacion_id', '=', s.negocio.organizacionId)
      .where('accion', '=', 'venta.fijar_ajustes')
      .where('entidad_id', 'is not', null)
      .executeTakeFirstOrThrow();
    const { antes, despues, autorizaId } = payload as Record<string, unknown>;
    expect({ antes, despues, autorizaId }).toEqual({
      antes: { dividir: true, propina: DE_FABRICA.propina },
      despues: { dividir: false, propina: { ...DE_FABRICA.propina, activa: false } },
      autorizaId: null,
    });
  });

  it('los motivos de cada cosa son del negocio: se guardan por separado, en su orden, y los ve quien atiende', async () => {
    await fijar({ motivos: { cancelar: [' Ya no lo quiso ', 'Tardó mucho'] } });
    await fijar({ motivos: { cortesia: ['Cumpleaños'] } });
    const { motivos } = await ajustes();
    expect(motivos).toEqual({ cancelar: ['Ya no lo quiso', 'Tardó mucho'], descuento: null, cortesia: ['Cumpleaños'] });
    // Los de un negocio no salen en otro.
    const otro = await servicioDePrueba();
    expect((await otro.como('Mesera').hace(verAjustesDeVenta, {})).motivos).toEqual(DE_FABRICA.motivos);
  });

  it('no guarda lo que no existe', async () => {
    const malos = [
      {},
      { otra: 1 },
      { iva: { puntosBase: 1500, incluido: true } },
      { iva: { puntosBase: 1600 } },
      { formasDePago: [] },
      { formasDePago: ['vales'] },
      { formasDePago: ['efectivo', 'efectivo'] },
      { cobran: 'todos' },
      { alDividir: 'mitades' },
      { propina: { puesta: 0 } },
      { propina: { puesta: 10.5 } },
      { propina: { elige: 'mesero' } },
      { cuentasAbiertas: 3 },
      { motivos: {} },
      { motivos: { merma: ['Se cayó'] } },
      { motivos: { cancelar: [] } },
      { motivos: { cancelar: null } },
      { motivos: { cancelar: ['No'] } },
      { motivos: { cancelar: ['x'.repeat(61)] } },
      { motivos: { cancelar: ['Se cayó', 'se cayo '] } },
      { motivos: { cancelar: Array.from({ length: 13 }, (_, i) => `Motivo ${i}`) } },
      { propina: {} },
      { propina: { sugeridas: [] } },
      { propina: { sugeridas: [0] } },
      { propina: { sugeridas: [101] } },
      { propina: { sugeridas: [10.5] } },
      { propina: { sugeridas: [1, 2, 3, 4, 5, 6, 7] } },
      { propina: { sugeridas: [10, 10] } },
      { descuentos: {} },
      { descuentos: { topes: {} } },
      { descuentos: { topes: { dueno: { puntosBase: 0, centavos: null } } } },
      { descuentos: { topes: { mesero: { puntosBase: 10_001, centavos: null } } } },
      { descuentos: { topes: { mesero: { puntosBase: 1_000 } } } },
      { descuentos: { topes: { mesero: { puntosBase: 1_000, centavos: -1 } } } },
    ];
    for (const malo of malos) {
      expect(await fijar(malo, { autoriza: 'Dueña' }), JSON.stringify(malo)).toMatchObject({
        error: { codigo: 'ENTRADA_INVALIDA' },
      });
    }
    expect(await valores()).toBeUndefined();
  });

  it('el IVA pide el PIN de la dueña o de administración, aunque ya sea su sesión', async () => {
    const iva = { puntosBase: 800, incluido: false };
    expect(await fijar({ iva })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await fijar({ iva }, { autoriza: 'Gerente' })).toMatchObject(regla('PIN_DE_GERENCIA_INVALIDO'));
    expect((await ajustes()).iva).toEqual(DE_FABRICA.iva);
    expect(await fijar({ iva }, { autoriza: 'Dueña' })).toMatchObject({ datos: { iva } });
    expect(await atender(s, 1, [['Sopa']])).toMatchObject({ totalCentavos: 10_404, iva });
    // Sin IVA, no hay nada que sumar aparte.
    await fijar({ iva: { puntosBase: 0, incluido: false } }, { autoriza: 'Dueña' });
    expect((await ajustes()).iva).toEqual({ puntosBase: 0, incluido: true });
    expect(await atender(s, 2, [['Sopa']])).toMatchObject({ totalCentavos: 9_633, impuestosCentavos: 0 });
  });
});

describe('la propina que ya sale puesta', () => {
  const propina = async () => (await ajustes()).propina;

  it('es una de las que se ofrecen, o ninguna', async () => {
    expect(await fijar({ propina: { puesta: 15 } })).toMatchObject({ datos: { propina: { puesta: 15 } } });
    const no = regla('CONFIGURACION_INVALIDA');
    expect(await fijar({ propina: { puesta: 12 } })).toMatchObject(no);
    expect(await fijar({ propina: { puesta: 15, sugeridas: [10, 20] } })).toMatchObject(no);
    expect(await propina()).toMatchObject({ puesta: 15, sugeridas: [10, 15, 20] });
    expect(await fijar({ propina: { puesta: 12, sugeridas: [12, 20] } })).toMatchObject({ ok: true });
    expect(await fijar({ propina: { puesta: null } })).toMatchObject({ ok: true });
    expect(await propina()).toMatchObject({ puesta: null, sugeridas: [12, 20] });
  });

  it('al cambiar las que se ofrecen se queda si sigue ahí; si no, ninguna, y no regresa sola', async () => {
    await fijar({ propina: { sugeridas: [5, 10] } });
    expect((await propina()).puesta).toBe(10);
    await fijar({ propina: { sugeridas: [5, 15] } });
    expect((await propina()).puesta).toBeNull();
    await fijar({ propina: { sugeridas: [5, 10, 15] } });
    expect((await propina()).puesta).toBeNull();
  });

  it('la que no estaba puesta porque el viejo no la ofrecía, tampoco aparece sola', async () => {
    await ponerValores({ propina_porcentajes_sugeridos: '5,15' });
    await fijar({ propina: { sugeridas: [5, 10, 15] } });
    expect((await propina()).puesta).toBeNull();
  });

  it('quién la elige y con qué se empieza a dividir se guardan sin mover lo demás', async () => {
    expect(await fijar({ propina: { elige: 'todos' }, alDividir: 'platillos' })).toMatchObject({ ok: true });
    expect(await ajustes()).toEqual({
      ...DE_FABRICA,
      alDividir: 'platillos',
      propina: { ...DE_FABRICA.propina, elige: 'todos' },
    });
    expect(await valores()).toEqual({
      dividir_empieza_con: 'platillos',
      portal_qr_permitir_propina_cliente: true,
      propina_la_elige_mesero: true,
      propina_la_elige_caja: true,
    });
  });
});

describe('cuántas cuentas hay abiertas', () => {
  const cuantas = async () => (await ajustes()).cuentasAbiertas;

  it('las que tienen algo pedido sin cobrar, también a medio cobro; una mesa sentada no', async () => {
    expect(await cuantas()).toBe(0);
    await s.como('Mesera').hace(abrirMesa, { mesaId: s.mesa(1), personas: 2 });
    expect(await cuantas()).toBe(0);
    const { id: cuentaId } = await atender(s, 2, [['Sopa']]);
    await atender(s, 3, [['Sopa']]);
    expect(await cuantas()).toBe(2);
    const enCaja = s.como('Cajero', { aparato: 'caja' });
    await enCaja.hace(abrirCaja, { fondoCentavos: 0 });
    const paga = async (parte: number, montoCentavos: number) =>
      enCaja.hace(cobrar, {
        cuentaId,
        parte,
        totalCentavos: montoCentavos,
        pagos: [{ metodo: 'efectivo', montoCentavos }],
      });
    const { partes } = await s.como('Mesera').hace(dividirCuenta, { cuentaId, personas: 2 });
    const [una, otra] = partes.map((parte) => parte.totalCentavos);
    await paga(1, una ?? 0);
    expect(await cuantas()).toBe(2);
    await paga(2, otra ?? 0);
    expect(await cuantas()).toBe(1);
  });

  it('dos mesas unidas son una cuenta, los pedidos para llevar cuentan, y son de todo el negocio', async () => {
    await atender(s, 1, [['Sopa']]);
    await s.como('Mesera').hace(unirMesas, { mesas: [s.mesa(1), s.mesa(2)] });
    expect(await cuantas()).toBe(1);
    const enCaja = s.como('Cajero', { aparato: 'caja' });
    const { id: cuentaId } = await enCaja.hace(abrirParaLlevar, {});
    expect(await cuantas()).toBe(1);
    await enCaja.hace(guardarRenglones, {
      cuentaId,
      agregar: [{ productoId: s.platillo('Sopa'), cantidad: 1 }],
    });
    expect(await cuantas()).toBe(2);
    // El ajuste es de todo el negocio, así que la otra sucursal también cuenta.
    await obtenerDb()
      .updateTable('ordenes')
      .set({ sucursal_id: s.ajena.sucursalId })
      .where('id', '=', cuentaId)
      .execute();
    expect(await cuantas()).toBe(2);
    // De otro negocio, ninguna.
    s = await servicioDePrueba();
    expect(await cuantas()).toBe(0);
  });
});

describe('quién cobra', () => {
  it('también pide el PIN de la dueña o de administración; lo demás no', async () => {
    const solo = { cobran: 'caja' };
    expect(await fijar(solo)).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await fijar({ ...solo, dividir: false })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await fijar(solo, { autoriza: 'Gerente' })).toMatchObject(regla('PIN_DE_GERENCIA_INVALIDO'));
    expect(await ajustes()).toEqual(DE_FABRICA);
    expect(await fijar(solo, { autoriza: 'Dueña' })).toMatchObject({ datos: solo });
    expect(await fijar({ cobran: 'piso' })).toMatchObject(regla('PIN_DE_GERENCIA_REQUERIDO'));
    expect(await fijar({ dividir: false })).toMatchObject({ ok: true });
  });
});

describe('la venta les hace caso', () => {
  const pago = (metodo: string, montoCentavos: number, propinaCentavos?: number) => ({
    metodo,
    montoCentavos,
    ...(propinaCentavos !== undefined && { propinaCentavos }),
  });
  const cobra = (quien: Quien, cuentaId: string, pagos: unknown[]) =>
    s.como(quien, quien === 'Cajero' ? { aparato: 'caja' } : {}).intenta(cobrar, {
      cuentaId,
      totalCentavos: 9_633,
      pagos,
    });
  beforeEach(async () => {
    await s.como('Cajero', { aparato: 'caja' }).hace(abrirCaja, { fondoCentavos: 0 });
  });

  it('el mesero cobra a su nombre y el dinero entra a la caja; si no se quiere, sólo la caja', async () => {
    const una = await atender(s, 1, [['Sopa']]);
    expect(await cobra('Mesera', una.id, [pago('efectivo', 9_633)])).toMatchObject({
      ok: true,
      datos: { terminada: true },
    });
    const { cobro, caja } = await obtenerDb()
      .selectFrom('ordenes')
      .select(['empleado_cobra_id as cobro', 'sesion_caja_id as caja'])
      .where('id', '=', una.id)
      .executeTakeFirstOrThrow();
    expect([cobro, caja === null]).toEqual([s.empleo('Mesera'), false]);

    await fijar({ cobran: 'caja' }, { autoriza: 'Dueña' });
    const dos = await atender(s, 2, [['Sopa']]);
    expect(await cobra('Mesera', dos.id, [pago('efectivo', 9_633)])).toMatchObject(
      sinPermiso('Aquí sólo cobra la caja.'),
    );
    expect(await cobra('Cajero', dos.id, [pago('efectivo', 9_633)])).toMatchObject({ ok: true });
  });

  it('una forma de pago apagada no se cobra, ni en una parte del pago', async () => {
    await fijar({ formasDePago: ['efectivo', 'transferencia'] });
    const { id } = await atender(s, 1, [['Sopa']]);
    const no = sinPermiso('Este negocio no cobra con tarjeta. Lo que ya cobró la terminal quedó anotado.');
    expect(await cobra('Cajero', id, [pago('tarjeta', 9_633)])).toMatchObject(no);
    expect(await cobra('Cajero', id, [pago('efectivo', 5_000), pago('tarjeta', 4_633)])).toMatchObject(no);
    expect(await cobra('Cajero', id, [pago('efectivo', 5_000), pago('transferencia', 4_633)])).toMatchObject({
      ok: true,
    });
  });

  it('con la propina apagada no se cobra propina', async () => {
    await fijar({ propina: { activa: false } });
    const { id } = await atender(s, 1, [['Sopa']]);
    expect(await cobra('Cajero', id, [pago('tarjeta', 9_633, 1_000)])).toMatchObject(
      regla('PROPINA_NO_PERMITIDA'),
    );
    expect(await cobra('Cajero', id, [pago('tarjeta', 9_633, 0)])).toMatchObject({ ok: true });
  });

  it('sin dividir, una que ya estaba dividida se puede volver a juntar', async () => {
    const { id: cuentaId } = await atender(s, 1, [['Sopa']]);
    const entre = (personas: number) => s.como('Mesera').intenta(dividirCuenta, { cuentaId, personas });
    expect(await entre(2)).toMatchObject({ ok: true });
    await fijar({ dividir: false });
    expect(await entre(3)).toMatchObject(sinPermiso('En este negocio las cuentas no se dividen.'));
    expect(await entre(1)).toMatchObject({ ok: true, datos: { partes: [] } });
  });
});

describe('los descuentos', () => {
  const poner = (cuentaId: string, valor: number | null, senas: OtrasSenas = {}, quien: Quien = 'Mesera') =>
    s.como(quien, senas).intenta(descontar, {
      cuentaId,
      descuento: valor === null ? null : { tipo: 'porcentaje', valor, motivo: 'Cliente frecuente' },
    });
  const pidePin = regla('PIN_DE_GERENCIA_REQUERIDO');

  it('apagados no se pone ninguno, ni gerencia; quitar el que había sí', async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    expect(await poner(id, 500)).toMatchObject({ ok: true });
    await fijar({ descuentos: { activos: false } });
    expect(await poner(id, 600)).toMatchObject(regla('DESCUENTOS_APAGADOS'));
    expect(await poner(id, 600, {}, 'Gerente')).toMatchObject(regla('DESCUENTOS_APAGADOS'));
    expect(await poner(id, null)).toMatchObject({ ok: true, datos: { cuenta: { descuento: null } } });
  });

  it('el tope de cada puesto manda, en porcentaje y en dinero, sin tocar los que no se dijeron', async () => {
    const { id } = await atender(s, 1, [['Sopa']]);
    await fijar({ descuentos: { topes: { mesero: { puntosBase: 500, centavos: null } } } });
    expect(await poner(id, 500)).toMatchObject({ ok: true });
    expect(await poner(id, 501)).toMatchObject(pidePin);
    expect(await poner(id, 1_000, {}, 'Cajero')).toMatchObject({ ok: true });
    await fijar({
      descuentos: {
        topes: { cajero: { puntosBase: 1_000, centavos: 5_00 }, gerente: { puntosBase: 2_000, centavos: null } },
      },
    });
    expect(await poner(id, 1_000, {}, 'Cajero')).toMatchObject(pidePin);
    // Y el PIN de quien no llega a tanto, tampoco sirve.
    expect(await poner(id, 3_000, { autoriza: 'Gerente' })).toMatchObject(regla('PIN_DE_GERENCIA_INVALIDO'));
    expect((await ajustes()).descuentos.topes).toEqual({
      mesero: { puntosBase: 500, centavos: null },
      cajero: { puntosBase: 1_000, centavos: 500 },
      gerente: { puntosBase: 2_000, centavos: null },
      administrador: { puntosBase: 10_000, centavos: null },
    });
  });

  it('«siempre pide PIN», del viejo, se respeta; al poner un tope mandan los topes, también para él', async () => {
    await ponerValores({ descuento_siempre_pide_pin: true });
    const cero = { puntosBase: 0, centavos: null };
    expect((await ajustes()).descuentos.topes).toMatchObject({
      mesero: cero,
      cajero: cero,
      gerente: { puntosBase: 10_000 },
    });
    const { id } = await atender(s, 1, [['Sopa']]);
    expect(await poner(id, 100)).toMatchObject(pidePin);
    expect(await poner(id, 100, {}, 'Gerente')).toMatchObject({ ok: true });

    await fijar({ descuentos: { topes: { cajero: { puntosBase: 800, centavos: null } } } });
    expect(await poner(id, 800, {}, 'Cajero')).toMatchObject({ ok: true });
    // Al mesero nadie le dio tope: sigue pidiendo PIN.
    expect(await poner(id, 100)).toMatchObject(pidePin);
    expect(await valores()).toMatchObject({ descuento_siempre_pide_pin: false });
    // El viejo lee de su tabla lo mismo que se ve aquí. A gerencia no se le movió nada.
    expect(await topesGuardados()).toEqual([
      { rol: 'cajero', tope_bp: 800, tope_centavos: 100_000_000n },
      { rol: 'mesero', tope_bp: 0, tope_centavos: 100_000_000n },
    ]);
  });
});
