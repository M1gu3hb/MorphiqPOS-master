import { describe, expect, it } from 'vitest';

import {
  cajaDeLaCancelacion,
  cancelacionesDelCorte,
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

describe('de qué corte es cada cancelación', () => {
  const uno = caja('1', '08:00', '20:00');
  const dos = caja('2', '09:00', '22:00');
  const de = (platillo: PlatilloCancelado, cajas: readonly CajaDelDia[]) =>
    cajaDeLaCancelacion(platillo, cajas)?.id ?? null;

  it.each([
    ['con una sola abierta, de ella', cancelado('08:30'), '1'],
    ['de quien canceló, aunque la otra cobró la cuenta', cancelado('11:00', { canceloId: 'quien-1', cajaId: '2' }), '1'],
    ['si canceló alguien sin caja, de la que cobró', cancelado('10:00', { cajaId: '1' }), '1'],
    ['si nadie cobró, de la última en cerrar', cancelado('10:00'), '2'],
    ['cobrarla después no se la lleva a una que no estaba abierta', cancelado('08:30', { cajaId: '2' }), '1'],
    ['sin ninguna abierta, de la siguiente', cancelado('07:30', { canceloId: 'quien-2' }), '1'],
    ['en el instante en que abre ya es suya', cancelado('08:00'), '1'],
    ['en el instante en que cierra todavía es suya', cancelado('22:00'), '2'],
    ['después de la última, de nadie todavía', cancelado('23:00'), null],
  ])('%s', (_, platillo, esperada) => {
    expect(de(platillo, [uno, dos])).toBe(esperada);
    expect(de(platillo, [dos, uno])).toBe(esperada);
  });

  it('quien tiene abierta la de ayer y la de hoy cancela en la de hoy', () => {
    const ayer = caja('9', '01:00', null, 'cajera');
    const hoy = caja('1', '08:00', null, 'cajera');
    expect(de(cancelado('10:00', { canceloId: 'cajera' }), [ayer, hoy])).toBe('1');
  });

  it('con dos abiertas y sin cobrar, no es de ninguna hasta que una cierre', () => {
    const abiertas = [caja('1', '08:00', null), caja('2', '09:00', null)];
    expect(de(cancelado('10:00'), abiertas)).toBeNull();
    expect(de(cancelado('10:00'), [uno, caja('2', '09:00', null)])).toBe('2');
  });

  it('si cierran en el mismo instante, siempre la misma', () => {
    const [a, b] = [caja('1', '08:00', '20:00'), caja('2', '08:00', '20:00')];
    expect(de(cancelado('10:00'), [a, b])).toBe('2');
    expect(de(cancelado('10:00'), [b, a])).toBe('2');
  });
});

describe('en cualquier noche', () => {
  /** Azar repetible: si falla, falla siempre igual. */
  const azar = (semilla: number) => () => {
    semilla = (semilla * 1_103_515_245 + 12_345) % 2_147_483_648;
    return semilla / 2_147_483_648;
  };
  const minuto = (m: number) => new Date(Date.UTC(2026, 11, 22, 0, m));

  /** Cajas que abren y cierran, y platillos que se cancelan y a veces se cobran después. */
  function noche(semilla: number) {
    const al = azar(semilla);
    const entre = (desde: number, hasta: number) => desde + Math.floor(al() * (hasta - desde + 1));
    const cajas = Array.from({ length: entre(1, 4) }, (_, i) => {
      const abre = entre(0, 60);
      const quien = `persona-${String(entre(1, 3))}`;
      return { id: String(i), abrioId: quien, abre, cierra: abre + entre(1, 60) };
    });
    const platillos = Array.from({ length: 12 }, () => {
      const cuando = entre(0, 100);
      const cobra = cajas[entre(0, cajas.length)];
      const cobrada = cobra === undefined ? 0 : entre(cobra.abre, cobra.cierra);
      const seCobro = cobra !== undefined && cobrada >= cuando;
      return {
        cuando,
        canceloId: `persona-${String(entre(1, 5))}`,
        cobro: seCobro ? { cajaId: cobra.id, minuto: cobrada } : null,
      };
    });
    /** Lo que se sabía a cierta hora: qué cajas había, cuáles seguían abiertas y qué se había cobrado. */
    const aLas = (hasta: number) => ({
      cajas: cajas
        .filter((c) => c.abre <= hasta)
        .map((c) => ({
          id: c.id,
          abrioId: c.abrioId,
          abiertaEn: minuto(c.abre),
          cerradaEn: c.cierra <= hasta ? minuto(c.cierra) : null,
        })),
      platillos: platillos
        .filter((p) => p.cuando <= hasta)
        .map((p) =>
          cancelado('00:00', {
            canceladoEn: minuto(p.cuando),
            canceloId: p.canceloId,
            cajaId: p.cobro !== null && p.cobro.minuto <= hasta ? p.cobro.cajaId : null,
          }),
        ),
    });
    return { cajas, platillos, aLas };
  }

  it('ninguna sale en dos cortes ni se pierde, y un corte cerrado ya no cambia', () => {
    for (let semilla = 1; semilla <= 2_000; semilla += 1) {
      const { cajas, platillos, aLas } = noche(semilla);
      const alFinal = aLas(1_000);
      const cuando = (lista: readonly PlatilloCancelado[]) =>
        lista.map((p) => [p.canceladoEn.getTime(), p.canceloId]);
      const cortes = cajas.map((una) =>
        cancelacionesDelCorte(una, alFinal.cajas, alFinal.platillos),
      );
      // Sólo quedan fuera las de después de la última caja: serán de la próxima que se abra.
      const ultimoCierre = Math.max(...cajas.map((c) => c.cierra));
      const conCorte = platillos.filter((p) => p.cuando <= ultimoCierre);
      expect(cortes.flat(), `noche ${String(semilla)}`).toHaveLength(conCorte.length);
      expect(new Set(cortes.flat()).size).toBe(conCorte.length);
      for (const [i, una] of cajas.entries()) {
        const antes = aLas(una.cierra);
        const suCorte = cancelacionesDelCorte(una, antes.cajas, antes.platillos);
        expect(cuando(suCorte), `noche ${String(semilla)}`).toEqual(cuando(cortes[i] ?? []));
      }
    }
  });
});
