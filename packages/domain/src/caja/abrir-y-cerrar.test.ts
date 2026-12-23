import { describe, expect, it } from 'vitest';

import { abrirCaja } from './apertura.ts';
import { cerrarCaja, detieneElCierre, motivoDelCierre, revisarCuentasAlCerrar } from './cierre.ts';
import { exigirCajaAbierta, exigirCajaDeHoy } from './estado.ts';
import { cambiosDelCorte, exigirQueSePuedaReabrir } from './reapertura.ts';

const falla = (codigo: string) => expect.objectContaining({ name: 'ErrorDominio', codigo }) as Error;

describe('abrirCaja', () => {
  it('abre con lo que hay y anota la diferencia contra lo que dejó el último corte', () => {
    expect(abrirCaja(195_000, 200_000n, false)).toEqual({
      fondoCentavos: 195_000n,
      delEquipoCentavos: 0n,
      enCajonCentavos: 195_000n,
      esperadoCentavos: 200_000n,
      diferenciaCentavos: -5_000n,
    });
    expect(abrirCaja(200_500, 200_000n, false).diferenciaCentavos).toBe(500n);
  });

  it('lo que se quedó del equipo también está en el cajón, y no es fondo', () => {
    expect(abrirCaja(195_000, 200_000n, false, 7_000n)).toEqual({
      fondoCentavos: 195_000n,
      delEquipoCentavos: 7_000n,
      enCajonCentavos: 202_000n,
      esperadoCentavos: 200_000n,
      diferenciaCentavos: -5_000n,
    });
  });

  it('sin corte anterior no hay contra qué comparar; que dejara cero es otra cosa', () => {
    expect(abrirCaja(200_000, null, false)).toMatchObject({ esperadoCentavos: null, diferenciaCentavos: 0n });
    expect(abrirCaja(200_000, 0n, false)).toMatchObject({ esperadoCentavos: 0n, diferenciaCentavos: 200_000n });
  });

  it('se puede abrir en cero, pero no en negativo ni dos veces', () => {
    expect(abrirCaja(0, null, false).fondoCentavos).toBe(0n);
    expect(() => abrirCaja(-1, null, false)).toThrow(falla('IMPORTE_INVALIDO'));
    expect(() => abrirCaja(200_000, null, true)).toThrow(falla('CAJA_YA_ABIERTA'));
  });
});

describe('cerrarCaja', () => {
  it.each([
    [500_000, 0n],
    [500_400, 400n],
    [499_600, -400n],
  ])('contado %i contra 500000: la diferencia es %s y no impide cerrar', (contadoCentavos, diferencia) => {
    const cierre = cerrarCaja(500_000n, { contadoCentavos }, 200_000);
    expect(cierre.diferenciaCentavos).toBe(diferencia);
    expect(cierre.fondoDeMananaCentavos + cierre.retiradoCentavos).toBe(cierre.contadoCentavos);
  });

  it('si no alcanza para el fondo se queda todo, y dice cuánto falta', () => {
    expect(cerrarCaja(0n, { contadoCentavos: 100_000 }, 100_001)).toMatchObject({
      fondoDeMananaCentavos: 100_000n,
      retiradoCentavos: 0n,
      faltaParaElFondoCentavos: 1n,
    });
    expect(() => cerrarCaja(0n, { contadoCentavos: 100_000 }, -1)).toThrow(falla('IMPORTE_INVALIDO'));
    expect(cerrarCaja(0n, { contadoCentavos: 100_000 }, 100_000).retiradoCentavos).toBe(0n);
  });

  it('lo del equipo va antes que el fondo, y no se lleva al banco', () => {
    expect(cerrarCaja(0n, { contadoCentavos: 300_000 }, 100_000, 50_000n)).toMatchObject({
      delEquipoCentavos: 50_000n,
      fondoDeMananaCentavos: 100_000n,
      retiradoCentavos: 150_000n,
      faltaParaElFondoCentavos: 0n,
    });
  });

  it('billete por billete tiene que sumar lo contado', () => {
    const piezas = [
      { denominacionCentavos: 50_000, piezas: 2 },
      { denominacionCentavos: 50, piezas: 3 },
      { denominacionCentavos: 20_000, piezas: 0 },
    ];
    const cerrar = (contadoCentavos: number, sueltoCentavos?: number) => () =>
      cerrarCaja(0n, { contadoCentavos, piezas, sueltoCentavos }, 0);
    expect(cerrar(100_150)().contadoCentavos).toBe(100_150n);
    expect(cerrar(100_850, 700)().contadoCentavos).toBe(100_850n);
    expect(cerrar(100_151)).toThrow(falla('IMPORTE_INVALIDO'));
    expect(cerrar(100_149, -1)).toThrow(falla('IMPORTE_INVALIDO'));
  });

  it.each([
    [[{ denominacionCentavos: 100, piezas: 1.5 }]],
    [[{ denominacionCentavos: 100, piezas: -1 }]],
    [[{ denominacionCentavos: 0, piezas: 1 }]],
    [[{ denominacionCentavos: 100, piezas: 1 }, { denominacionCentavos: 100, piezas: 1 }]],
  ])('un conteo que no se entiende no cierra: %j', (piezas) => {
    const suma = piezas.reduce((t, p) => t + p.denominacionCentavos * p.piezas, 0);
    expect(() => cerrarCaja(0n, { contadoCentavos: suma, piezas }, 0)).toThrow(falla('IMPORTE_INVALIDO'));
  });

  it('contado en negativo no existe', () => {
    expect(() => cerrarCaja(0n, { contadoCentavos: -1 }, -1)).toThrow(falla('IMPORTE_INVALIDO'));
  });
});

describe('motivoDelCierre', () => {
  it('desde una moneda, de más o de menos, hay que decir por qué', () => {
    for (const diferencia of [50n, -50n, 9_633n]) {
      for (const nada of [undefined, '', '   ', ' x ']) {
        expect(() => motivoDelCierre(diferencia, nada)).toThrow(falla('MOTIVO_OBLIGATORIO'));
      }
      expect(motivoDelCierre(diferencia, '  Se dio mal el cambio ')).toBe('Se dio mal el cambio');
    }
    expect(() => motivoDelCierre(-50n, undefined)).toThrow('Falta dinero en el cajón: di por qué para cerrar.');
    expect(() => motivoDelCierre(50n, undefined)).toThrow('Sobra dinero en el cajón: di por qué para cerrar.');
  });

  it('si cuadra no se pide; si lo dijeron, se queda', () => {
    for (const diferencia of [0n, 49n, -49n]) {
      expect(motivoDelCierre(diferencia, undefined)).toBeNull();
      expect(motivoDelCierre(diferencia, '  ')).toBeNull();
      expect(motivoDelCierre(diferencia, 'Se contó dos veces')).toBe('Se contó dos veces');
    }
  });
});

describe('revisarCuentasAlCerrar', () => {
  const sola = { otrasAbiertas: 0, esDeOtroDia: false };

  it('sin cuentas por cobrar cierra sin avisos', () => {
    expect(revisarCuentasAlCerrar({ mesas: [], paraLlevar: [] }, sola)).toBeNull();
  });

  it('la última caja no cierra, y dice qué mesas faltan', () => {
    const cerrar = (mesas: number[]) => () => revisarCuentasAlCerrar({ mesas, paraLlevar: [] }, sola);
    expect(cerrar([3])).toThrow(falla('TRANSICION_INVALIDA'));
    expect(cerrar([3])).toThrow(/en la mesa 3:/);
    expect(cerrar([1, 2])).toThrow(/en las mesas 1 y 2:/);
    expect(cerrar([1, 2, 5])).toThrow(/en las mesas 1, 2 y 5:/);
  });

  it('dice también los que son para llevar', () => {
    const cerrar = (mesas: number[], paraLlevar: number[]) => () =>
      revisarCuentasAlCerrar({ mesas, paraLlevar }, sola);
    expect(cerrar([3], [5])).toThrow(/ en la mesa 3 y el para llevar 5: cóbralas/);
    expect(cerrar([], [5])).toThrow(/ en el para llevar 5:/);
    expect(cerrar([1, 2], [4, 5, 6])).toThrow(/ en las mesas 1 y 2 y los para llevar 4, 5 y 6:/);
    expect(revisarCuentasAlCerrar({ mesas: [], paraLlevar: [5] }, { ...sola, otrasAbiertas: 1 })).toBe(
      'Quedan cuentas sin cobrar en el para llevar 5: las cobrará la otra caja abierta.',
    );
  });

  it('con otra caja abierta, cierra y avisa quién las cobra', () => {
    expect(revisarCuentasAlCerrar({ mesas: [3], paraLlevar: [] }, { ...sola, otrasAbiertas: 1 })).toBe(
      'Quedan cuentas sin cobrar en la mesa 3: las cobrará la otra caja abierta.',
    );
  });

  it('la de otro día siempre puede cerrar: ya no cobra, y si tampoco cerrara no habría salida', () => {
    expect(revisarCuentasAlCerrar({ mesas: [3], paraLlevar: [] }, { ...sola, esDeOtroDia: true })).toBe(
      'Quedan cuentas sin cobrar en la mesa 3: las cobrará la caja de hoy.',
    );
  });
});

describe('exigirCajaAbierta y exigirCajaDeHoy', () => {
  // 21 de diciembre, 18:00 en la Ciudad de México.
  const abierta = { nombre: 'Caja 1', abiertaEn: new Date('2026-12-22T00:00:00Z'), cerradaEn: null };
  const esaNoche = new Date('2026-12-22T09:00:00Z');
  const alOtroDia = new Date('2026-12-22T19:00:00Z');

  it('sin caja, o ya cerrada, no se hace nada: el segundo toque en «Cerrar» se entera', () => {
    expect(() => exigirCajaAbierta(null)).toThrow(falla('CAJA_CERRADA'));
    expect(() => exigirCajaAbierta({ ...abierta, cerradaEn: esaNoche })).toThrow(falla('CAJA_CERRADA'));
    expect(() => exigirCajaDeHoy({ ...abierta, cerradaEn: esaNoche }, esaNoche)).toThrow(falla('CAJA_CERRADA'));
  });

  it('a las 3 de la mañana todavía cobra; al otro día ya no, pero sigue abierta para su corte', () => {
    expect(exigirCajaDeHoy(abierta, esaNoche)).toBe(abierta);
    expect(() => exigirCajaDeHoy(abierta, alOtroDia)).toThrow(falla('CAJA_PENDIENTE_DE_CORTE'));
    expect(() => exigirCajaDeHoy(abierta, alOtroDia)).toThrow(/«Caja 1» sigue abierta desde el lunes 21-12/);
    expect(exigirCajaAbierta(abierta)).toBe(abierta);
  });

  it('respeta la hora de cambio de día del negocio', () => {
    expect(() => exigirCajaDeHoy(abierta, esaNoche, { horaCambio: '02:00' })).toThrow(
      falla('CAJA_PENDIENTE_DE_CORTE'),
    );
  });
});

it('una cuenta sin cobrar detiene sólo a la última caja de hoy', () => {
  expect(detieneElCierre({ otrasAbiertas: 0, esDeOtroDia: false })).toBe(true);
  expect(detieneElCierre({ otrasAbiertas: 1, esDeOtroDia: false })).toBe(false);
  expect(detieneElCierre({ otrasAbiertas: 0, esDeOtroDia: true })).toBe(false);
});

describe('reabrir un corte', () => {
  const corte = { cerradaEn: new Date('2026-12-22T05:00:00Z'), seAbrioOtraDespues: false, motivo: 'Conté mal' };

  it('se puede mientras ese cajón no se haya vuelto a abrir', () => {
    expect(() => {
      exigirQueSePuedaReabrir(corte);
    }).not.toThrow();
    for (const [mal, codigo] of [
      [{ cerradaEn: null }, 'TRANSICION_INVALIDA'],
      [{ seAbrioOtraDespues: true }, 'TRANSICION_INVALIDA'],
      [{ motivo: '  x ' }, 'MOTIVO_OBLIGATORIO'],
    ] as const) {
      expect(() => {
        exigirQueSePuedaReabrir({ ...corte, ...mal });
      }).toThrow(falla(codigo));
    }
  });

  it('dice qué cambió y no toca el original', () => {
    const original = Object.freeze(cerrarCaja(500_000n, { contadoCentavos: 490_000 }, 200_000));
    const corregido = cerrarCaja(500_000n, { contadoCentavos: 500_000 }, 200_000);
    expect(cambiosDelCorte(original, corregido)).toEqual([
      { campo: 'contadoCentavos', antesCentavos: 490_000n, despuesCentavos: 500_000n },
      { campo: 'diferenciaCentavos', antesCentavos: -10_000n, despuesCentavos: 0n },
      { campo: 'retiradoCentavos', antesCentavos: 290_000n, despuesCentavos: 300_000n },
    ]);
    expect(cambiosDelCorte(original, original)).toEqual([]);
  });

  it('también dice si cambió lo esperado o el fondo', () => {
    const original = cerrarCaja(500_000n, { contadoCentavos: 500_000 }, 200_000);
    const corregido = cerrarCaja(480_000n, { contadoCentavos: 500_000 }, 100_000);
    expect(cambiosDelCorte(original, corregido).map((c) => c.campo)).toEqual([
      'esperadoCentavos',
      'diferenciaCentavos',
      'fondoDeMananaCentavos',
      'retiradoCentavos',
    ]);
  });
});
