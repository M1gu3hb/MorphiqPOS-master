import { describe, expect, it } from 'vitest';

import { comoSeGuardan, VENTA_DE_FABRICA, ventaEn, type CambioDeVenta } from './ajustes-guardados.ts';

describe('los ajustes de venta en el documento del negocio', () => {
  it('sin nada escrito valen los de fábrica: el mesero cobra, con todo, y se puede dividir', () => {
    for (const nada of [{}, null, undefined, 'x', []]) expect(ventaEn(nada)).toEqual(VENTA_DE_FABRICA);
    expect(VENTA_DE_FABRICA).toEqual({
      formasDePago: ['efectivo', 'tarjeta', 'transferencia'],
      cobran: 'piso',
      dividir: true,
      alDividir: 'iguales',
      anotarBilletes: false,
      cobroConTerminal: false,
      propina: { activa: true, sugeridas: [10, 15, 20], puesta: 10, elige: 'cliente' },
      motivos: { cancelar: null, descuento: null, cortesia: null },
      descuentosActivos: true,
      siemprePin: false,
    });
  });

  it('lo que se guarda se lee igual, uno por uno', () => {
    const casos: readonly CambioDeVenta[] = [
      { formasDePago: ['efectivo'] },
      { formasDePago: ['tarjeta', 'transferencia'] },
      { cobran: 'caja' },
      { cobran: 'piso' },
      { dividir: false },
      { propina: { activa: false } },
      { propina: { sugeridas: [5, 12, 18] } },
      { propina: { activa: true, sugeridas: [100] } },
      { alDividir: 'platillos' },
      { anotarBilletes: true },
      { anotarBilletes: false },
      { cobroConTerminal: true },
      { cobroConTerminal: false },
      { alDividir: 'iguales' },
      { propina: { puesta: 15 } },
      { propina: { puesta: null } },
      { propina: { elige: 'caja' } },
      { propina: { elige: 'todos' } },
      { propina: { elige: 'cliente' } },
      { motivos: { cancelar: ['Ya no lo quiso'] } },
      { motivos: { descuento: ['Cliente frecuente', 'Es del equipo'], cortesia: ['Cumpleaños'] } },
    ];
    for (const caso of casos) {
      expect(ventaEn(comoSeGuardan(caso))).toMatchObject(caso);
    }
    expect(ventaEn(comoSeGuardan({ descuentos: { activos: false } })).descuentosActivos).toBe(false);
    // Sólo se escribe lo que cambia.
    expect(comoSeGuardan({ dividir: false })).toEqual({ dividir_cuenta: false });
    expect(comoSeGuardan({})).toEqual({});
  });

  it('el motor viejo lee lo mismo en sus propias claves', () => {
    expect(comoSeGuardan({ iva: { puntosBase: 800, incluido: false } })).toEqual({
      impuesto: { puntosBase: 800, incluidoEnPrecio: false },
    });
    // Sin IVA no hay nada que sumar aparte: él lo guarda así.
    expect(comoSeGuardan({ iva: { puntosBase: 0, incluido: false } })).toEqual({
      impuesto: { puntosBase: 0, incluidoEnPrecio: true },
    });
    expect(comoSeGuardan({ propina: { activa: true, sugeridas: [20, 10, 10, 15] } })).toEqual({
      propinas_activas: true,
      propina_porcentajes_sugeridos: '10,15,20',
    });
    // Con topes puestos, él también tiene que usarlos: sin escribirlo, en restaurante pide PIN siempre.
    expect(comoSeGuardan({ descuentos: { activos: true, topes: { mesero: diez } } })).toEqual({
      descuentos_permitidos: true,
      descuento_siempre_pide_pin: false,
    });
    expect(comoSeGuardan({ descuentos: { activos: false } })).toEqual({ descuentos_permitidos: false });
  });

  it('de una lista de motivos dañada vale lo que se entiende; sin nada que sirva, los de siempre', () => {
    expect(ventaEn({ motivos_de_cancelar: ['Se cayó', 7, '', ' Tardó '] }).motivos.cancelar).toEqual(['Se cayó', 'Tardó']);
    for (const mala of [[], [7], 'x', {}, null]) expect(ventaEn({ motivos_de_cancelar: mala }).motivos.cancelar).toBeNull();
  });

  it('lo que cambien en el viejo se ve aquí', () => {
    expect(ventaEn({ propina_porcentajes_sugeridos: ' 20, 5 ,x,0,101, 5' }).propina.sugeridas).toEqual([5, 20]);
    expect(ventaEn({ propina_porcentajes_sugeridos: 'nada' }).propina.sugeridas).toEqual([10, 15, 20]);
    expect(ventaEn({ descuento_siempre_pide_pin: true }).siemprePin).toBe(true);
  });

  it('la que sale puesta siempre es una de las que se ofrecen, aunque el viejo haya cambiado la lista', () => {
    const puesta = (valores: object) => ventaEn(valores).propina.puesta;
    expect(puesta({ propina_porcentajes_sugeridos: '5,10' })).toBe(10);
    expect(puesta({ propina_porcentajes_sugeridos: '5,15' })).toBeNull();
    expect(puesta({ propina_sale_puesta: 15, propina_porcentajes_sugeridos: '5,15' })).toBe(15);
    expect(puesta({ propina_sale_puesta: 15, propina_porcentajes_sugeridos: '5,20' })).toBeNull();
    // Cero es «ninguna», dicho por la dueña: no regresa la de fábrica.
    expect(puesta({ propina_sale_puesta: 0 })).toBeNull();
    expect(puesta({ propina_sale_puesta: 'quince' })).toBe(10);
  });

  it('quién elige la propina son las tres casillas del viejo, siempre juntas', () => {
    const elige = (cliente?: unknown, mesero?: unknown, caja?: unknown) =>
      ventaEn({
        portal_qr_permitir_propina_cliente: cliente,
        propina_la_elige_mesero: mesero,
        propina_la_elige_caja: caja,
      }).propina.elige;
    expect(elige()).toBe('cliente');
    expect(elige(false)).toBe('caja');
    expect(elige(true, true)).toBe('todos');
    // Aquí la caja siempre puede: sólo el mesero, o nadie, son combinaciones de allá.
    expect(elige(false, true, false)).toBe('todos');
    expect(elige(false, false, false)).toBe('caja');
    expect(elige('no', 'sí')).toBe('cliente');
    const casillas = (cual: 'cliente' | 'caja' | 'todos') => comoSeGuardan({ propina: { elige: cual } });
    const tres = (cliente: boolean, mesero: boolean) => ({
      portal_qr_permitir_propina_cliente: cliente,
      propina_la_elige_mesero: mesero,
      propina_la_elige_caja: true,
    });
    expect(casillas('cliente')).toEqual(tres(true, false));
    expect(casillas('caja')).toEqual(tres(false, false));
    expect(casillas('todos')).toEqual(tres(true, true));
  });

  it('uno dañado no se lleva a los demás', () => {
    const leidos = ventaEn({
      formas_de_pago: ['vales', 'tarjeta', 'tarjeta'],
      mesero_cobra: 'no',
      dividir_cuenta: 0,
      propinas_activas: 'sí',
      propina_porcentajes_sugeridos: 15,
      dividir_empieza_con: 'mitades',
      anotar_billetes_al_cobrar: 'sí',
      cobro_con_terminal: 1,
      descuentos_permitidos: false,
    });
    expect(leidos).toEqual({
      ...VENTA_DE_FABRICA,
      formasDePago: ['tarjeta'],
      // Ante la duda, la estricta: cobra la caja.
      cobran: 'caja',
      descuentosActivos: false,
    });
    expect(ventaEn({ formas_de_pago: ['vales'] }).formasDePago).toEqual(VENTA_DE_FABRICA.formasDePago);
    expect(ventaEn({ formas_de_pago: [] }).formasDePago).toEqual(VENTA_DE_FABRICA.formasDePago);
  });
});

const diez = { puntosBase: 1_000, centavos: null };
