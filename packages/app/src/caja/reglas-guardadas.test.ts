import { describe, expect, it } from 'vitest';

import { comoSeGuardan, reglasEn, REGLAS_DE_FABRICA } from './reglas-guardadas.ts';

describe('las reglas de Cajas en el documento del negocio', () => {
  it('sin nada escrito valen las de fábrica', () => {
    for (const nada of [{}, null, undefined, 'x', []]) expect(reglasEn(nada)).toEqual(REGLAS_DE_FABRICA);
  });

  it('de fábrica: el retiro lleva PIN desde $500, y a proveedores les pagan la caja y el almacén', () => {
    expect(REGLAS_DE_FABRICA).toMatchObject({ retiroCentavos: 500_00, pagan: 'ambos' });
  });

  it('a cocina no le toca nada hasta que la dueña lo decide', () => {
    expect(reglasEn({}).cocina).toBe(0);
    expect(reglasEn({ porcentaje_de_propina_para_cocina: 'treinta' }).cocina).toBe(0);
  });

  it('quien ya guardó lo suyo lo conserva, también si fue «nunca»', () => {
    expect(reglasEn({ retiro_pin_arriba_de_centavos: null }).retiroCentavos).toBeNull();
    expect(reglasEn({ retiro_pin_arriba_de_centavos: 1_000_00 }).retiroCentavos).toBe(1_000_00);
    // Con uno de los dos escrito ya decidió: el otro es que no, como allá.
    expect(reglasEn({ cajero_paga_del_cajon: false }).pagan).toBe('gerencia');
    expect(reglasEn({ cajero_paga_del_cajon: true }).pagan).toBe('caja');
    expect(reglasEn({ almacen_paga_del_cajon: false }).pagan).toBe('gerencia');
    // Dañado también es algo escrito.
    expect(reglasEn({ cajero_paga_del_cajon: 'sí' }).pagan).toBe('gerencia');
    expect(comoSeGuardan({ retiroCentavos: null })).toEqual({ retiro_pin_arriba_de_centavos: null });
  });

  it('lo que se guarda se lee igual, regla por regla', () => {
    const { retiroCentavos: _, comision: __, ...demas } = REGLAS_DE_FABRICA;
    const casos = [
      ...[0, 1_00, 500_00, null].map((retiroCentavos) => ({ retiroCentavos })),
      ...(['ambos', 'caja', 'almacen', 'gerencia'] as const).map((pagan) => ({ pagan })),
      ...(['pin', 'gerencia'] as const).map((cancela) => ({ cancela })),
      ...[0, 30, 50].map((cocina) => ({ cocina })),
      ...[0, 350, 1_000, null].map((comision) => ({ comision })),
      ...(['ambos', 'papel', 'pdf'] as const).map((sale) => ({ sale })),
      ...[true, false].map((costos) => ({ costos })),
      ...[true, false].map((aCiegas) => ({ aCiegas })),
    ];
    for (const caso of casos) {
      expect(reglasEn(comoSeGuardan(caso))).toMatchObject(caso);
      // Una no mueve a otra.
      expect(reglasEn({ ...comoSeGuardan(demas), ...comoSeGuardan(caso) })).toMatchObject({ ...demas, ...caso });
    }
  });

  it('el motor viejo lee lo mismo en sus propias claves', () => {
    // Para él cero es «nunca»; un centavo es «siempre».
    expect(comoSeGuardan({ retiroCentavos: 0 })).toEqual({ retiro_pin_arriba_de_centavos: 1 });
    expect(comoSeGuardan({ retiroCentavos: 500_00 })).toEqual({ retiro_pin_arriba_de_centavos: 500_00 });
    expect(comoSeGuardan({ pagan: 'caja' })).toEqual({ cajero_paga_del_cajon: true, almacen_paga_del_cajon: false });
    expect(comoSeGuardan({ cancela: 'gerencia' })).toMatchObject({ cajero_cancela_con_pin_de_gerente: true });
    expect(comoSeGuardan({ comision: 360 })).toEqual({ comision_terminal_bp: 360 });
    expect(comoSeGuardan({ sale: 'papel' })).toMatchObject({ descargar_pdf_corte_auto: false });
    expect(comoSeGuardan({ sale: 'pdf' })).toMatchObject({ descargar_pdf_corte_auto: true });
    expect(comoSeGuardan({ costos: true })).toEqual({ mostrar_costos_a_caja: true });
    expect(comoSeGuardan({})).toEqual({});
  });

  it('lo que cambien en el viejo se ve aquí', () => {
    expect(reglasEn({ almacen_paga_del_cajon: true })).toMatchObject({ pagan: 'almacen' });
    expect(reglasEn({ ...comoSeGuardan({ sale: 'ambos' }), descargar_pdf_corte_auto: false })).toMatchObject({
      sale: 'papel',
    });
    // Los dos apagados: el corte sale en algo.
    expect(reglasEn({ ...comoSeGuardan({ sale: 'pdf' }), descargar_pdf_corte_auto: false })).toMatchObject({
      sale: 'papel',
    });
  });

  it('una dañada no se lleva a las demás, y ante la duda es la estricta', () => {
    const leidas = reglasEn({
      retiro_pin_arriba_de_centavos: '500',
      cajero_paga_del_cajon: 'sí',
      solo_gerencia_cancela_lo_enviado: 1,
      porcentaje_de_propina_para_cocina: 80,
      comision_terminal_bp: 5_000,
      mostrar_costos_a_caja: 'true',
      almacen_paga_del_cajon: true,
    });
    expect(leidas).toEqual({ ...REGLAS_DE_FABRICA, retiroCentavos: 0, pagan: 'almacen' });
  });
});
