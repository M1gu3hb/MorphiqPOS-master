import { describe, expect, it } from 'vitest';

import { centavos } from '../dinero/index.ts';
import {
  calcularDivision,
  consumoPorPersona,
  repartirElPago,
  repartirLoDevuelto,
  repartirOtraVez,
  unidadesRepartibles,
  type LineaDivisible,
  type ParticionPedida,
} from './division.ts';
import { impuestoDe } from './totales.ts';

const linea = (lineaId: string, cantidad: number, importeCentavos: bigint): LineaDivisible => ({
  lineaId,
  cantidad,
  importeCentavos,
});
/** Una parte: `parte({ a: 1, b: 2 })` se lleva una pieza de «a» y dos de «b». */
const parte = (tomas: Readonly<Record<string, number>>): ParticionPedida => ({
  tomas: Object.entries(tomas).map(([lineaId, cantidad]) => ({ lineaId, cantidad })),
});
const suma = (montos: readonly bigint[]) => montos.reduce((a, b) => a + b, 0n);
const noCuadra = expect.objectContaining({ name: 'ErrorDominio', codigo: 'DIVISION_NO_CUADRA' }) as Error;

describe('dividir por platillo', () => {
  it('cada parte paga lo que se llevó', () => {
    const r = calcularDivision([linea('a', 1, 32_900n), linea('b', 2, 11_000n)], [parte({ a: 1 }), parte({ b: 2 })]);
    expect(r.particiones.map((p) => p.totalCentavos)).toEqual([32_900n, 11_000n]);
    expect(r).toMatchObject({ totalCentavos: 43_900n, particiones: [{ indice: 1 }, { indice: 2 }] });
  });

  it('cuatro cervezas: dos para uno y una para cada otro', () => {
    const r = calcularDivision([linea('c', 4, 22_000n)], [parte({ c: 2 }), parte({ c: 1 }), parte({ c: 1 })]);
    expect(r.particiones.map((p) => p.totalCentavos)).toEqual([11_000n, 5_500n, 5_500n]);
  });

  it('$437 entre tres: el centavo suelto se ve en una parte', () => {
    const r = calcularDivision([linea('vino', 3, 43_700n)], [parte({ vino: 1 }), parte({ vino: 1 }), parte({ vino: 1 })]);
    expect(r.particiones.map((p) => p.totalCentavos)).toEqual([14_567n, 14_567n, 14_566n]);
  });

  it('siempre suma la cuenta, también con más personas que centavos', () => {
    for (let importe = 1n; importe <= 400n; importe += 1n) {
      for (let partes = 2; partes <= 7; partes += 1) {
        const r = calcularDivision([linea('x', partes, importe)], Array.from({ length: partes }, () => parte({ x: 1 })));
        expect(suma(r.particiones.map((p) => p.totalCentavos))).toBe(importe);
      }
    }
  });

  it('una devolución se divide en espejo de su cobro', () => {
    const entreTres = (importe: bigint) =>
      calcularDivision([linea('x', 3, importe)], [parte({ x: 1 }), parte({ x: 1 }), parte({ x: 1 })]).particiones.map((p) => p.totalCentavos);
    expect(entreTres(-43_700n)).toEqual(entreTres(43_700n).map((t) => -t));
  });

  it('la misma pieza pedida en dos renglones de una parte se junta', () => {
    const dosVeces = { tomas: [{ lineaId: 'a', cantidad: 1 }, { lineaId: 'a', cantidad: 1 }] };
    const r = calcularDivision([linea('a', 3, 300n)], [dosVeces, parte({ a: 1 })]);
    expect(r.particiones.map((p) => p.totalCentavos)).toEqual([200n, 100n]);
  });
});

describe('a quien no le toca nada', () => {
  it('con centavos nones paga cero, nunca un centavo ni menos', () => {
    for (let total = 1n; total <= 10_001n; total += 40n) {
      const [ana, beto, caro] = repartirElPago(total, 0n, [5_000n, 5_001n, 0n]).map((p) => p.consumoCentavos);
      expect(caro).toBe(0n);
      expect((ana ?? 0n) + (beto ?? 0n)).toBe(total);
    }
    expect(repartirElPago(10_001n, 0n, [1n, 1n, 0n]).map((p) => p.consumoCentavos)).toEqual([5_001n, 5_000n, 0n]);
    expect(consumoPorPersona([5_001n, 5_000n, 0n], 0n)).toEqual([5_001n, 5_000n, 0n]);
  });

  it('nadie queda en negativo, repartan como repartan', () => {
    let semilla = 7;
    const n = (tope: number) => (semilla = (semilla * 48_271) % 2_147_483_647) % tope;
    for (let vuelta = 0; vuelta < 2_000; vuelta += 1) {
      const suyo = Array.from({ length: 2 + n(5) }, () => (n(3) === 0 ? 0n : BigInt(n(20_000))));
      const total = BigInt(n(60_000));
      const partes = repartirElPago(total, 0n, consumoPorPersona(suyo, BigInt(n(2) * n(9_999))));
      expect(partes.every((p) => p.consumoCentavos >= 0n)).toBe(true);
      expect(suma(partes.map((p) => p.consumoCentavos))).toBe(total);
    }
  });
});

describe('lo que no deja pasar', () => {
  const cuenta = [linea('a', 2, 20_000n), linea('b', 1, 5_000n)];

  it.each<[string, readonly ParticionPedida[], RegExp]>([
    ['una sola parte', [parte({ a: 2, b: 1 })], /dos partes/],
    ['una parte vacía', [parte({ a: 2, b: 1 }), parte({})], /parte 2 quedó vacía/],
    ['un platillo de otra cuenta', [parte({ a: 2, b: 1 }), parte({ z: 1 })], /no es de la cuenta/],
    ['piezas sin dueño: nadie las paga', [parte({ a: 1 }), parte({ b: 1 })], /Quedaron 1 pieza/],
    ['piezas de más: se cobran dos veces', [parte({ a: 2, b: 1 }), parte({ a: 1 })], /1 pieza\(s\) de más/],
    ['media pieza', [parte({ a: 1.5, b: 1 }), parte({ a: 0.5 })], /piezas completas/],
    ['cero piezas', [parte({ a: 2, b: 1 }), parte({ a: 0 })], /piezas completas/],
    ['piezas en negativo', [parte({ a: 3, b: 1 }), parte({ a: -1 })], /piezas completas/],
  ])('%s', (_, partes, mensaje) => {
    expect(() => calcularDivision(cuenta, partes)).toThrowError(noCuadra);
    expect(() => calcularDivision(cuenta, partes)).toThrowError(mensaje);
  });

  it('un renglón repetido, o sin piezas pero con importe: ninguna parte lo cobraría', () => {
    expect(() => calcularDivision([linea('a', 2, 200n), linea('a', 2, 200n)], [parte({ a: 1 }), parte({ a: 1 })])).toThrowError(noCuadra);
    expect(() => calcularDivision([linea('a', 2, 200n), linea('b', 0, 50n)], [parte({ a: 1 }), parte({ a: 1 })])).toThrowError(noCuadra);
  });
});

describe('en cuántas piezas se reparte un renglón', () => {
  it.each([
    ['precio_fijo', '3.0000', 3],
    ['precio_fijo', '1', 1],
    ['precio_fijo', '0.5000', 1],
    ['precio_fijo', '2.5', 1],
    ['variable_medida', '2.0000', 1],
    ['variable_medida', '0.3500', 1],
  ])('%s × %s: %i', (tipo, cantidad, piezas) => {
    expect(unidadesRepartibles(tipo, cantidad)).toBe(piezas);
  });

  it.each(['', '0', '-1', 'dos'])('%j no son piezas', (cantidad) => {
    expect(() => unidadesRepartibles('precio_fijo', cantidad)).toThrowError(
      expect.objectContaining({ codigo: 'CANTIDAD_INVALIDA' }) as Error,
    );
  });
});

describe('volver a repartir cuando la cuenta cambia y alguien ya pagó', () => {
  const parte = (totalCentavos: bigint, pagadoCentavos = 0n) => ({ totalCentavos, pagadoCentavos });

  it('si iban parejo, siguen parejo', () => {
    expect(repartirOtraVez([parte(3_333n), parte(3_334n, 1_000n)], 11_667n)).toEqual([5_834n, 5_833n]);
    expect(repartirOtraVez([parte(5_834n), parte(5_833n)], 6_000n)).toEqual([3_000n, 3_000n]);
  });

  it('si sólo queda uno, lo que falta es suyo', () => {
    expect(repartirOtraVez([parte(1_000n)], 6_000n)).toEqual([6_000n]);
  });

  it('cada quien lo suyo, o alguien ya dio más de lo que le tocaría: no se adivina', () => {
    expect(repartirOtraVez([parte(1_000n), parte(1_002n)], 9_000n)).toBeNull();
    expect(repartirOtraVez([parte(3_333n, 3_000n), parte(3_333n)], 5_000n)).toBeNull();
    expect(repartirOtraVez([parte(3_333n, 3_000n), parte(3_333n)], 6_000n)).toEqual([3_000n, 3_000n]);
    expect(repartirOtraVez([], 5_000n)).toBeNull();
    expect(repartirOtraVez([parte(0n)], -1n)).toBeNull();
  });
});

describe('cada quien lo suyo', () => {
  it('lo de cada persona más su parte de lo que es de todos, sin perder centavos', () => {
    const r = consumoPorPersona([12_000n, 0n, 8_500n], 10_000n);
    expect(r).toEqual([15_334n, 3_333n, 11_833n]);
    expect(suma(r)).toBe(30_500n);
  });

  it('consumo y propina suman cada uno por su lado', () => {
    for (const propina of [0n, 1n, 1_234n, 3_333n]) {
      const r = repartirElPago(29_999n, propina, [15_334n, 3_333n, 11_833n]);
      expect(suma(r.map((p) => p.consumoCentavos))).toBe(29_999n);
      expect(suma(r.map((p) => p.propinaCentavos))).toBe(propina);
    }
  });

  it('partes iguales: con el mismo peso, o si nadie consumió nada', () => {
    const parejo = [
      { consumoCentavos: 34n, propinaCentavos: 4n },
      { consumoCentavos: 33n, propinaCentavos: 3n },
      { consumoCentavos: 33n, propinaCentavos: 3n },
    ];
    expect(repartirElPago(100n, 10n, [1n, 1n, 1n])).toEqual(parejo);
    expect(repartirElPago(100n, 10n, [0n, 0n, 0n])).toEqual(parejo);
  });

  it('dos centavos entre cinco: a tres les toca cero, y suma dos', () => {
    const r = repartirElPago(2n, 0n, [1n, 1n, 1n, 1n, 1n]);
    expect(r.map((p) => p.consumoCentavos)).toEqual([1n, 1n, 0n, 0n, 0n]);
  });

  it('con el IVA aparte, recalcularlo por parte no suma el de la cuenta; repartirlo, sí', () => {
    const APARTE = { tasaPuntosBase: 1600, incluidoEnPrecio: false };
    const consumos = [34n, 33n, 33n];
    const ivaDeLaCuenta = impuestoDe(centavos(100n), APARTE);
    expect(suma(consumos.map((c) => impuestoDe(centavos(c), APARTE)))).not.toBe(ivaDeLaCuenta);
    const r = repartirElPago(100n + ivaDeLaCuenta, 0n, consumos);
    expect(suma(r.map((p) => p.consumoCentavos))).toBe(116n);
  });

  it('entre nadie no se reparte', () => {
    expect(() => repartirElPago(100n, 0n, [])).toThrowError(noCuadra);
  });
});

describe('volver a repartir cuando se devuelve un pago', () => {
  const parte = (totalCentavos: bigint, pagadoCentavos = 0n) => ({ totalCentavos, pagadoCentavos });

  it('lo devuelto se reparte entre los que faltan, aunque ya hubieran dado algo', () => {
    expect(repartirLoDevuelto([parte(2_317n), parte(2_316n)], 9_633n)).toEqual([4_817n, 4_816n]);
    expect(repartirLoDevuelto([parte(2_317n), parte(2_316n, 2_000n)], 9_633n)).toEqual([4_817n, 4_816n]);
    expect(repartirLoDevuelto([parte(0n), parte(0n)], 9_633n)).toEqual([4_817n, 4_816n]);
  });

  it('si ya suman lo que falta, cada quien sigue con lo suyo', () => {
    expect(repartirLoDevuelto([parte(1_000n), parte(8_633n)], 9_633n)).toEqual([1_000n, 8_633n]);
    expect(repartirLoDevuelto([parte(4_816n), parte(4_817n)], 9_633n)).toEqual([4_816n, 4_817n]);
  });

  it('si no iban parejo, según lo que llevaba cada uno; siempre suman, y a nadie le toca menos que antes', () => {
    expect(repartirLoDevuelto([parte(1_000n), parte(3_000n)], 6_000n)).toEqual([1_500n, 4_500n]);
    for (let total = 4_000n; total < 4_100n; total += 1n) {
      const nuevos = repartirLoDevuelto([parte(1_000n, 999n), parte(0n), parte(3_000n)], total) ?? [];
      expect(nuevos.reduce((suma, uno) => suma + uno, 0n)).toBe(total);
      expect([1_000n, 0n, 3_000n].every((antes, i) => (nuevos[i] ?? -1n) >= antes)).toBe(true);
    }
  });

  it('si no se puede, no se adivina: se cobra entera', () => {
    expect(repartirLoDevuelto([], 5_000n)).toBeNull();
    expect(repartirLoDevuelto([parte(1_000n), parte(3_000n)], -1n)).toBeNull();
    expect(repartirLoDevuelto([parte(0n), parte(0n)], -1n)).toBeNull();
    expect(repartirLoDevuelto([parte(1_000n, 900n), parte(3_000n)], 2_000n)).toBeNull();
  });
});
