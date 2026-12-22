import { describe, expect, it } from 'vitest';

import {
  cancelacionesDelCorte,
  cierraElDia,
  perdidaDe,
  resumirCancelaciones,
  type CajaDelDia,
  type PlatilloCancelado,
} from './cancelaciones.ts';

const hora = (h: string) => new Date(`2026-12-22T${h}:00Z`);
const caja = (id: string, abre: string, cierra: string | null, abrioId = `quien-${id}`): CajaDelDia => ({
  id,
  abrioId,
  abiertaEn: hora(abre),
  cerradaEn: cierra === null ? null : hora(cierra),
});
const cancelado = (cuando: string, mas: Partial<PlatilloCancelado> = {}): PlatilloCancelado => ({
  canceladoEn: hora(cuando),
  canceloId: 'mesero',
  cajaId: null,
  importeCentavos: 10_000n,
  cantidad: '1',
  cantidadHecha: '0',
  ...mas,
});

describe('perdidaDe', () => {
  it.each([
    ['nada estaba hecho', '3', '0', 0n],
    ['todo estaba hecho', '3', '3', 10_000n],
    ['una de tres', '3', '1', 3_333n],
    ['dos de tres', '3', '2', 6_667n],
    ['la cocina hizo de más', '3', '4', 10_000n],
    ['por peso', '0.3500', '0.1750', 5_000n],
    ['sin cantidad', '0', '0', 0n],
  ])('%s', (_, cantidad, cantidadHecha, esperada) => {
    expect(perdidaDe(cancelado('12:00', { cantidad, cantidadHecha }))).toBe(esperada);
  });

  it('el resumen separa lo cancelado de lo que se perdió', () => {
    const lista = [cancelado('12:00'), cancelado('12:05', { cantidadHecha: '1', importeCentavos: 4_500n })];
    expect(resumirCancelaciones(lista)).toEqual({
      cuantas: 2,
      importeCentavos: 14_500n,
      perdidaCentavos: 4_500n,
    });
    expect(resumirCancelaciones([])).toEqual({ cuantas: 0, importeCentavos: 0n, perdidaCentavos: 0n });
  });
});

describe('cierraElDia', () => {
  it('lo cierra la última: al cerrar no quedaba otra abierta', () => {
    const [uno, dos] = [caja('1', '08:00', '20:00'), caja('2', '09:00', '22:00')];
    expect(cierraElDia(uno, [uno, dos])).toBe(false);
    expect(cierraElDia(dos, [uno, dos])).toBe(true);
  });

  it('una que se abrió después no cuenta: ya es otro turno', () => {
    const [uno, dos] = [caja('1', '08:00', '12:00'), caja('2', '13:00', null)];
    expect(cierraElDia(uno, [uno, dos])).toBe(true);
    expect(cierraElDia(dos, [uno, dos])).toBe(false);
  });

  it('si cierran en el mismo instante, sólo una cierra el día', () => {
    const [uno, dos] = [caja('1', '08:00', '20:00'), caja('2', '08:00', '20:00')];
    expect([uno, dos].filter((c) => cierraElDia(c, [uno, dos]))).toEqual([dos]);
  });
});

describe('cancelacionesDelCorte', () => {
  const ayer = caja('0', '01:00', '02:00');
  const uno = caja('1', '08:00', '20:00');
  const dos = caja('2', '09:00', '22:00');
  const cajas = [ayer, uno, dos];
  const lista = {
    deAyer: cancelado('02:00'),
    sinCaja: cancelado('07:00'),
    deLaUno: cancelado('10:00', { cajaId: '1' }),
    deLaDos: cancelado('10:30', { cajaId: '2' }),
    laCajeraUno: cancelado('11:00', { canceloId: 'quien-1' }),
    laCajeraUnoAntesDeAbrir: cancelado('07:30', { canceloId: 'quien-1' }),
    deLaMesera: cancelado('21:00'),
    deManana: cancelado('23:00'),
  };
  const todas = Object.values(lista);

  it('una caja trae las de sus cuentas y las que hizo quien la abrió, con la caja abierta', () => {
    expect(cancelacionesDelCorte(uno, cajas, todas, hora('23:30'))).toEqual([lista.deLaUno, lista.laCajeraUno]);
  });

  it('el cierre del día trae todas desde el cierre anterior, también las de nadie', () => {
    expect(cancelacionesDelCorte(dos, cajas, todas, hora('23:30'))).toEqual([
      lista.sinCaja,
      lista.deLaUno,
      lista.deLaDos,
      lista.laCajeraUno,
      lista.laCajeraUnoAntesDeAbrir,
      lista.deLaMesera,
    ]);
  });

  it('entre los cierres de cada día no se repite ni se pierde ninguna', () => {
    const delDiaSiguiente = caja('3', '22:30', '23:30');
    const conOtra = [...cajas, delDiaSiguiente];
    const cierres = conOtra.filter((c) => cierraElDia(c, conOtra));
    const juntas = cierres.flatMap((c) => cancelacionesDelCorte(c, conOtra, todas, hora('23:59')));
    expect(cierres.map((c) => c.id)).toEqual(['0', '2', '3']);
    expect(juntas).toHaveLength(todas.length);
    expect(new Set(juntas).size).toBe(todas.length);
  });

  it('con la caja abierta cuenta hasta este momento', () => {
    const abierta = caja('9', '09:00', null, 'quien-1');
    expect(cancelacionesDelCorte(abierta, [abierta], todas, hora('10:59'))).toEqual([]);
    expect(cancelacionesDelCorte(abierta, [abierta], todas, hora('11:00'))).toEqual([lista.laCajeraUno]);
  });
});
