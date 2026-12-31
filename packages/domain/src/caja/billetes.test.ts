import { describe, expect, it } from 'vitest';

import { billetesCambiados, billetesDe, billetesDelCorte, billetesDelPago, exigirQueHaya, type Billetes, type LoQueSeMovio } from './billetes.ts';

const falla = (mensaje: RegExp) => expect.objectContaining({ codigo: 'IMPORTE_INVALIDO', message: expect.stringMatching(mensaje) as string }) as Error;
/** `{ 50000: 1 }`: uno de $500. */
const piezas = (cuantas: Readonly<Record<number, number>>) =>
  Object.entries(cuantas).map(([denominacion, n]) => ({ denominacionCentavos: Number(denominacion), piezas: n }));
const anota = (entran: Readonly<Record<number, number>>, salen: Readonly<Record<number, number>> = {}): Billetes => ({
  entran: piezas(entran),
  salen: piezas(salen),
});
const efectivo = (montoCentavos: bigint, recibidoCentavos: bigint | null, propinaCentavos = 0n) => ({
  metodo: 'efectivo' as const,
  montoCentavos,
  propinaCentavos,
  recibidoCentavos,
});

describe('unos billetes por otros', () => {
  it('entra justo lo que sale; las que van en cero no se guardan', () => {
    expect(billetesCambiados(anota({ 50_000: 1, 100: 0 }, { 10_000: 5 }))).toEqual(anota({ 50_000: 1 }, { 10_000: 5 }));
    // Aquí no se redondea: nadie cobró.
    expect(() => billetesCambiados(anota({ 100: 1 }, { 50: 1 }))).toThrow(falla(/no valen lo mismo/));
    expect(() => billetesCambiados(anota({ 50_000: 1 }))).toThrow(falla(/no valen lo mismo/));
    expect(() => billetesCambiados(anota({}, { 100: 0 }))).toThrow(falla(/Di qué billetes/));
    expect(() => billetesCambiados(anota({ 30_000: 1 }, { 10_000: 3 }))).toThrow(falla(/no existe/));
  });

  it('sólo se da de lo que hay; con algo sin anotar, nada más de lo que debe haber', () => {
    const { salen } = anota({}, { 10_000: 3 });
    const hay = (deberiaHaber: number, sinAnotar: readonly bigint[] = []) => ({
      piezas: [{ denominacionCentavos: 10_000n, entraron: deberiaHaber, salieron: 0, deberiaHaber, contadas: null }],
      sinAnotar: sinAnotar.map((centavos) => ({ concepto: 'cobros' as const, cuantos: 1, centavos })),
    });
    expect(() => exigirQueHaya(salen, hay(3), 30_000n)).not.toThrow();
    expect(() => exigirQueHaya(salen, hay(2), 90_000n)).toThrow(falla(/no hay tantos/));
    expect(() => exigirQueHaya(anota({}, { 5_000: 1 }).salen, hay(3), 90_000n)).toThrow(falla(/no hay tantos/));
    expect(() => exigirQueHaya(salen, hay(2, [100n]), 30_000n)).not.toThrow();
    expect(() => exigirQueHaya(salen, null, 30_000n)).not.toThrow();
    expect(() => exigirQueHaya(salen, hay(3, [100n]), 29_999n)).toThrow(falla(/no hay tanto dinero/));
  });
});

describe('con qué billetes se pagó', () => {
  it('sin anotar no hay nada que revisar', () => {
    expect(billetesDelPago(null, efectivo(10_000n, 50_000n))).toBeNull();
    expect(billetesDelPago(anota({}), efectivo(10_000n, 50_000n))).toBeNull();
    expect(billetesDelPago(anota({ 50_000: 0 }), efectivo(10_000n, 50_000n))).toBeNull();
    expect(billetesDelPago(anota({}), { ...efectivo(10_000n, null), metodo: 'tarjeta' })).toBeNull();
  });

  it('lo que dieron suma lo recibido y lo que se dio, el cambio', () => {
    const bien = anota({ 50_000: 1 }, { 20_000: 1, 5_000: 1 });
    expect(billetesDelPago(bien, efectivo(20_000n, 50_000n, 5_000n))).toEqual(bien);
    // Sin decir con cuánto pagó, pagó justo.
    expect(billetesDelPago(anota({ 20_000: 1 }), efectivo(20_000n, null))).toEqual(anota({ 20_000: 1 }));
  });

  it('las que van en cero no se guardan', () => {
    expect(billetesDelPago(anota({ 50_000: 1, 100: 0 }, { 100: 0 }), efectivo(50_000n, 50_000n))).toEqual(anota({ 50_000: 1 }));
  });

  it('los centavos que nadie puede dar no lo detienen; una moneda de menos, sí', () => {
    // $123.45 con uno de $500: de cambio tocan $376.55 y se dan $376.50.
    const cambio = { 20_000: 1, 10_000: 1, 5_000: 1, 2_000: 1, 500: 1, 100: 1, 50: 1 };
    expect(billetesDelPago(anota({ 50_000: 1 }, cambio), efectivo(12_345n, 50_000n))).not.toBeNull();
    expect(() => billetesDelPago(anota({ 50_000: 1 }, { ...cambio, 50: 0 }), efectivo(12_345n, 50_000n))).toThrow(falla(/cambio/));
    expect(() => billetesDelPago(anota({ 50_000: 1 }, { 20_000: 1, 5_000: 1 }), efectivo(24_950n, 50_000n))).toThrow(falla(/cambio/));
  });

  it('si no suman, dice cuál de los dos', () => {
    expect(() => billetesDelPago(anota({ 20_000: 1 }), efectivo(20_000n, 50_000n))).toThrow(falla(/no suman lo que dieron/));
    expect(() => billetesDelPago(anota({ 50_000: 1 }), efectivo(20_000n, 50_000n))).toThrow(falla(/no suma el cambio/));
    expect(() => billetesDelPago(anota({}, { 10_000: 1 }), efectivo(20_000n, 30_000n))).toThrow(falla(/no suman lo que dieron/));
  });

  it('sólo en efectivo, con piezas que existen y una vez cada una', () => {
    expect(() => billetesDelPago(anota({ 20_000: 1 }), { ...efectivo(20_000n, null), metodo: 'tarjeta' })).toThrow(falla(/efectivo/));
    expect(() => billetesDelPago(anota({ 30_000: 1 }), efectivo(30_000n, null))).toThrow(falla(/no existe/));
    const dosVeces = { entran: [...piezas({ 10_000: 1 }), ...piezas({ 10_000: 1 })], salen: [] };
    expect(() => billetesDelPago(dosVeces, efectivo(20_000n, null))).toThrow(falla(/dos veces/));
    expect(() => billetesDelPago(anota({ 10_000: 1.5 }), efectivo(15_000n, null))).toThrow(falla(/enteras/));
  });
});

describe('lo demás que entra o sale del cajón', () => {
  it('lo que entra menos lo que sale es lo que se movió', () => {
    expect(billetesDe(anota({}, { 50_000: 1 }), -50_000n)).toEqual(anota({}, { 50_000: 1 }));
    expect(billetesDe(anota({ 20_000: 1 }, { 50_000: 1 }), -30_000n)).not.toBeNull();
    expect(billetesDe(anota({ 1_000: 10 }), 10_000n)).not.toBeNull();
    expect(billetesDe(null, -50_000n)).toBeNull();
    expect(() => billetesDe(anota({ 50_000: 1 }), -50_000n)).toThrow(falla(/no suman/));
    expect(() => billetesDe(anota({}, { 20_000: 1 }), -50_000n)).toThrow(falla(/no suman/));
  });

  it('si nada fue en efectivo no hay billetes que anotar', () => {
    expect(() => billetesDe(anota({ 10_000: 1 }, { 10_000: 1 }), 0n)).toThrow(falla(/efectivo/));
    expect(billetesDe(anota({}), 0n)).toBeNull();
  });
});

describe('cuánto debería haber de cada uno', () => {
  const movio = (concepto: LoQueSeMovio['concepto'], centavos: bigint, billetes: Billetes | null = null): LoQueSeMovio => ({
    concepto,
    centavos,
    billetes,
  });
  const suma = (movido: readonly LoQueSeMovio[]) => movido.reduce((todo, uno) => todo + uno.centavos, 0n);

  it('si nadie anotó nada, no hay nada que decir', () => {
    expect(billetesDelCorte([movio('fondo', 100_000n), movio('cobros', 20_000n)], null)).toBeNull();
  });

  it('suma lo anotado, resta el cambio y dice qué quedó sin anotar: juntos dan lo que debe haber', () => {
    const movido = [
      movio('fondo', 100_000n),
      movio('propina_guardada', 0n),
      movio('cobros', 20_000n, anota({ 50_000: 1 }, { 10_000: 3 })),
      movio('cobros', 9_633n),
      movio('cobros', 9_633n, anota({ 10_000: 1 }, { 200: 1, 100: 1, 50: 1 })),
      movio('movimientos', -50_000n, anota({}, { 50_000: 1 })),
      movio('movimientos', -3_000n),
      movio('devoluciones', -20_000n, anota({}, { 20_000: 1 })),
    ];
    const corte = billetesDelCorte(movido, null);
    expect(corte).toEqual({
      piezas: [
        // El de $500 entró en un cobro y salió en un retiro: no queda ninguno, y se dice que pasó por aquí.
        { denominacionCentavos: 50_000n, entraron: 1, salieron: 1, deberiaHaber: 0, contadas: null },
        { denominacionCentavos: 20_000n, entraron: 0, salieron: 1, deberiaHaber: -1, contadas: null },
        { denominacionCentavos: 10_000n, entraron: 1, salieron: 3, deberiaHaber: -2, contadas: null },
        { denominacionCentavos: 200n, entraron: 0, salieron: 1, deberiaHaber: -1, contadas: null },
        { denominacionCentavos: 100n, entraron: 0, salieron: 1, deberiaHaber: -1, contadas: null },
        { denominacionCentavos: 50n, entraron: 0, salieron: 1, deberiaHaber: -1, contadas: null },
      ],
      cobrosAnotados: 2,
      anotadoCentavos: -40_350n,
      sinAnotar: [
        { concepto: 'fondo', cuantos: 1, centavos: 100_000n },
        { concepto: 'cobros', cuantos: 1, centavos: 9_633n },
        { concepto: 'movimientos', cuantos: 1, centavos: -3_000n },
      ],
      sueltosCentavos: -17n,
    });
    const juntos = (corte?.anotadoCentavos ?? 0n) + (corte?.sueltosCentavos ?? 0n);
    expect(juntos + 100_000n + 9_633n - 3_000n).toBe(suma(movido));
  });

  it('cuántos entraron y cuántos salieron de cada uno, con el fondo y los que se cambiaron por otros', () => {
    const movido = [
      movio('fondo', 40_000n, anota({ 10_000: 4 })),
      movio('cobros', 60_000n, anota({ 50_000: 2 }, { 10_000: 4 })),
      movio('cobros', 15_000n, anota({ 10_000: 2 }, { 5_000: 1 })),
      movio('movimientos', 0n, anota({ 10_000: 5 }, { 50_000: 1 })),
    ];
    const cuantos = billetesDelCorte(movido, null)?.piezas.map((una) => [Number(una.denominacionCentavos), una.entraron, una.salieron, una.deberiaHaber]);
    expect(cuantos).toEqual([
      [50_000, 2, 1, 1],
      [10_000, 11, 4, 7],
      [5_000, 0, 1, -1],
    ]);
  });

  it('lo anotado vale mientras lo que se cobró siga igual', () => {
    const cobro = (centavos: bigint) => movio('cobros', centavos, anota({ 50_000: 1 }, { 20_000: 1 }));
    expect(billetesDelCorte([cobro(30_000n)], null)).toMatchObject({ cobrosAnotados: 1, sinAnotar: [] });
    // Se le corrigió la propina: ya no fue ese cambio.
    expect(billetesDelCorte([cobro(30_000n), cobro(32_000n)], null)).toMatchObject({
      cobrosAnotados: 1,
      sinAnotar: [{ concepto: 'cobros', cuantos: 1, centavos: 32_000n }],
    });
  });

  describe('contra lo contado', () => {
    const fondo = [movio('fondo', 70_000n, anota({ 50_000: 1, 10_000: 2 }))];
    const contadas = (contadoCentavos: bigint, cuantas: Readonly<Record<number, number>>) =>
      billetesDelCorte(fondo, { contadoCentavos, piezas: piezas(cuantas) })?.piezas.map((una) => [
        Number(una.denominacionCentavos),
        una.deberiaHaber,
        una.contadas,
      ]);

    it('contado pieza por pieza, la que no se contó es que no hay', () => {
      expect(contadas(20_000n, { 10_000: 1, 5_000: 2 })).toEqual([
        [50_000, 1, 0],
        [10_000, 2, 1],
        [5_000, 0, 2],
      ]);
    });

    it('con monedas contadas juntas, o de un jalón, no se inventa cuántas eran', () => {
      expect(contadas(63_000n, { 50_000: 1 })).toEqual([
        [50_000, 1, 1],
        [10_000, 2, null],
      ]);
      expect(contadas(70_000n, {})).toEqual([
        [50_000, 1, null],
        [10_000, 2, null],
      ]);
    });

    it('un cajón vacío contado sin piezas en ceros sí se sabe: no hay ninguna', () => {
      expect(contadas(0n, {})).toEqual([
        [50_000, 1, 0],
        [10_000, 2, 0],
      ]);
    });
  });
});
