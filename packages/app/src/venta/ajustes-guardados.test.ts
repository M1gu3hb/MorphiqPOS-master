import { describe, expect, it } from 'vitest';

import { comoSeGuardan, VENTA_DE_FABRICA, ventaEn, type CambioDeVenta } from './ajustes-guardados.ts';

describe('los ajustes de venta en el documento del negocio', () => {
  it('sin nada escrito valen los de fábrica: el mesero cobra, con todo, y se puede dividir', () => {
    for (const nada of [{}, null, undefined, 'x', []]) expect(ventaEn(nada)).toEqual(VENTA_DE_FABRICA);
    expect(VENTA_DE_FABRICA).toEqual({
      formasDePago: ['efectivo', 'tarjeta', 'transferencia'],
      cobran: 'piso',
      dividir: true,
      propina: { activa: true, sugeridas: [10, 15, 20] },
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

  it('lo que cambien en el viejo se ve aquí', () => {
    expect(ventaEn({ propina_porcentajes_sugeridos: ' 20, 5 ,x,0,101, 5' }).propina.sugeridas).toEqual([5, 20]);
    expect(ventaEn({ propina_porcentajes_sugeridos: 'nada' }).propina.sugeridas).toEqual([10, 15, 20]);
    expect(ventaEn({ descuento_siempre_pide_pin: true }).siemprePin).toBe(true);
  });

  it('uno dañado no se lleva a los demás', () => {
    const leidos = ventaEn({
      formas_de_pago: ['vales', 'tarjeta', 'tarjeta'],
      mesero_cobra: 'no',
      dividir_cuenta: 0,
      propinas_activas: 'sí',
      propina_porcentajes_sugeridos: 15,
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
