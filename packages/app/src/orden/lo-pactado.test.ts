import { describe, expect, it } from 'vitest';

import { conLoPactado, type LoQueVale } from './lo-pactado.ts';

const elegidas = (...opciones: readonly (readonly [string, number])[]) => [
  { grupoId: 'g', grupo: 'Grupo', opciones: opciones.map(([id, precioCentavos]) => ({ id, nombre: id, precioCentavos })) },
];
const PIDIO = {
  nombre: 'Arrachera',
  medida: null,
  opciones: elegidas(['medio', 0], ['queso', 3_550]),
  precioCentavos: 42_050n,
  precioPorUnidadCentavos: null,
};
/** La carta subió 10 %. */
const HOY: LoQueVale = {
  medida: null,
  peso: null,
  elegidas: elegidas(['bien', 0], ['queso', 3_905]),
  precioCentavos: 46_255n,
  costoCentavos: 14_000n,
};

describe('lo pactado', () => {
  it('cambiar el término no mueve el precio, ni el del extra que ya traía', () => {
    expect(conLoPactado(PIDIO, HOY)).toEqual({
      ...HOY,
      elegidas: elegidas(['bien', 0], ['queso', 3_550]),
      precioCentavos: 42_050n,
    });
  });

  it('lo que se quita se resta como estaba, y lo nuevo se suma como está hoy', () => {
    expect(conLoPactado(PIDIO, { ...HOY, elegidas: elegidas(['bien', 0]) }).precioCentavos).toBe(38_500n);
    const conAguacate = { ...HOY, elegidas: elegidas(['bien', 0], ['aguacate', 3_300]) };
    expect(conLoPactado(PIDIO, conAguacate).precioCentavos).toBe(41_800n);
  });

  it('otra medida va al precio de hoy, con el extra que ya traía como estaba; la misma, al de antes', () => {
    const chica = { id: 'chica', nombre: 'Chica' };
    const deChica = { ...PIDIO, medida: chica };
    expect(conLoPactado(deChica, { ...HOY, medida: { id: 'grande', nombre: 'Grande' } })).toMatchObject({
      medida: { nombre: 'Grande' },
      elegidas: elegidas(['bien', 0], ['queso', 3_550]),
      // 46 255 − 3 905 + 3 550
      precioCentavos: 45_900n,
    });
    expect(conLoPactado(deChica, { ...HOY, medida: chica }).precioCentavos).toBe(42_050n);
  });

  it('otro peso se cobra a como estaba el kilo, redondeado una vez', () => {
    const pesada = { ...PIDIO, opciones: null, precioCentavos: 12_600n, precioPorUnidadCentavos: 42_001n };
    const hoy: LoQueVale = {
      ...HOY,
      elegidas: [],
      peso: { cuanto: 455, unidad: 'g', precioCentavos: 46_201n },
      precioCentavos: 21_021n,
    };
    // 42 001 × 455 ÷ 1000 = 19 110.455
    expect(conLoPactado(pesada, hoy)).toMatchObject({ precioCentavos: 19_110n, peso: { cuanto: 455, precioCentavos: 42_001n } });
  });
});
