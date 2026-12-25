import { describe, expect, it } from 'vitest';

import { avisosGuardados, REGLAS_DE_AVISO, vozEntrada } from './ajustes-guardados.ts';

const DE_FABRICA = {
  reglas: {
    llama: { a: 'mesero', sube: 2 },
    cuenta: { a: 'mesero', sube: 5 },
    lista: { a: 'mesero', sube: 5 },
    comanda: { a: 'cocina', sube: 0 },
    acaba: { a: 'gerencia', sube: 0 },
    corte: { a: 'duena', sube: 0 },
  },
  voz: { familia: 'seda', aMano: {}, portal: false },
  vozElegida: false,
};

describe('los avisos guardados', () => {
  it.each([
    undefined,
    null,
    7,
    [],
    {},
    { avisos_del_negocio: null },
    { avisos_del_negocio: 'si' },
    { avisos_del_negocio: { reglas: 'x', voz: 'x' } },
  ])('sin nada guardado, o dañado, los de fábrica: %j', (valores) => {
    expect(avisosGuardados(valores)).toEqual(DE_FABRICA);
  });

  it('si en el motor viejo ya sonaba el teléfono del cliente, sigue sonando hasta que aquí se elija', () => {
    const experiencia = { sonidos_en_el_portal: true };
    expect(avisosGuardados({ experiencia })).toEqual({ ...DE_FABRICA, voz: { ...DE_FABRICA.voz, portal: true } });
    expect(avisosGuardados({ experiencia: { sonidos_en_el_portal: 'si' } })).toEqual(DE_FABRICA);
    const avisos_del_negocio = { voz: DE_FABRICA.voz };
    expect(avisosGuardados({ experiencia, avisos_del_negocio }).voz.portal).toBe(false);
  });

  it('lo dañado de una parte no se lleva a las demás', () => {
    const reglas = {
      llama: { a: 'caja', sube: 0 },
      cuenta: { a: 'cocina', sube: 5 },
      comanda: { a: 'cocina', sube: 5 },
      corte: { a: 'gerencia', sube: 0 },
    };
    const voz = { familia: 'cine', aMano: { toque: 'sndTap', 'con espacio': 'x' }, portal: true };
    expect(avisosGuardados({ avisos_del_negocio: { reglas, voz } })).toEqual({
      reglas: {
        ...DE_FABRICA.reglas,
        llama: { a: 'caja', sube: 0 },
        corte: { a: 'gerencia', sube: 0 },
      },
      voz: { familia: 'cine', aMano: {}, portal: true },
      vozElegida: true,
    });
  });
});

describe('lo que se puede guardar', () => {
  it('a cada quien, sólo lo que le toca', () => {
    const cabe = (aviso: keyof typeof REGLAS_DE_AVISO, a: string, sube = 0) =>
      REGLAS_DE_AVISO[aviso].safeParse({ a, sube }).success;
    expect([cabe('llama', 'caja', 60), cabe('lista', 'meseros'), cabe('acaba', 'cocina')]).toEqual([true, true, true]);
    expect([cabe('lista', 'caja'), cabe('comanda', 'mesero'), cabe('corte', 'caja')]).toEqual([false, false, false]);
    expect([cabe('llama', 'caja', 61), cabe('llama', 'caja', -1), cabe('llama', 'caja', 1.5)]).toEqual([false, false, false]);
    expect([cabe('comanda', 'cocina', 1), cabe('acaba', 'gerencia', 2), cabe('corte', 'duena', 5)]).toEqual([false, false, false]);
  });

  it('un sonido que no conocemos cabe; lo que no parece un nombre, no', () => {
    const cabe = (aMano: unknown) => vozEntrada.shape.aMano.safeParse(aMano).success;
    const muchos = (cuantos: number) =>
      Object.fromEntries(Array.from({ length: cuantos }, (_, i) => [`momento${String(i)}`, 'gota']));
    expect([cabe({}), cabe({ pinMal: 'inventado' }), cabe({ a: 'x'.repeat(40) }), cabe(muchos(80))]).toEqual([true, true, true, true]);
    expect([cabe(muchos(81)), cabe({ a: 'x'.repeat(41) }), cabe({ a: '' }), cabe({ a: '<b>' })]).toEqual([false, false, false, false]);
    expect([cabe({ '': 'a' }), cabe({ 'a b': 'a' }), cabe({ a: 7 }), cabe(['a'])]).toEqual([false, false, false, false]);
  });
});
