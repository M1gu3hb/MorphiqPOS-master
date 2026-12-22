import { describe, expect, it } from 'vitest';

import {
  IMAN,
  atraer,
  distanciaEntre,
  grupoDe,
  medidasDeMesa,
  revisarUnion,
  seTocan,
  type MesaEnPlano,
} from './union.ts';

const mesa = (id: string, x: number, y: number, ancho = 80, alto = 80): MesaEnPlano => ({ id, x, y, ancho, alto });

describe('lo que mide una mesa', () => {
  it('va por forma y tamaño', () => {
    expect(medidasDeMesa('redonda', 'mediana')).toEqual({ ancho: 80, alto: 80 });
    expect(medidasDeMesa('rectangular', 'mediana')).toEqual({ ancho: 120, alto: 70 });
    expect(medidasDeMesa('cuadrada', 'chica')).toEqual({ ancho: 60, alto: 60 });
  });

  it.each([
    [null, undefined],
    ['triangular', 'enorme'],
    ['constructor', 'mediana'],
    ['redonda', 'toString'],
    ['__proto__', '__proto__'],
  ])('con %j y %j que no conoce, la mediana redonda', (forma, tamano) => {
    expect(medidasDeMesa(forma, tamano)).toEqual({ ancho: 80, alto: 80 });
  });
});

describe('cuándo dos mesas se tocan', () => {
  it('pegadas, o a unos pocos puntos', () => {
    expect(seTocan(mesa('a', 0, 0), mesa('b', 80, 0))).toBe(true);
    expect(seTocan(mesa('a', 0, 0), mesa('b', 86, 10))).toBe(true);
  });

  it('con un pasillo en medio, no', () => {
    expect(seTocan(mesa('a', 0, 0), mesa('b', 120, 0))).toBe(false);
    expect(seTocan(mesa('a', 0, 0), mesa('b', 0, 100))).toBe(false);
  });
});

describe('el imán', () => {
  const fija = mesa('fija', 200, 200);

  it('pega la mesa al lado más cercano, sin encimarla', () => {
    expect(atraer(mesa('m', 300, 205), [fija])).toMatchObject({ x: 280, y: 205 });
    expect(atraer(mesa('m', 210, 100), [fija])).toMatchObject({ x: 210, y: 120 });
    expect(atraer(mesa('m', 250, 210), [fija])).toMatchObject({ x: 280, y: 210 });
  });

  it('lejos no atrae', () => {
    const lejos = mesa('m', 280 + IMAN + 10, 200);
    expect(atraer(lejos, [fija])).toEqual(lejos);
  });

  it('se pega a la más cercana, no a la primera de la lista', () => {
    expect(atraer(mesa('m', 100, 0), [mesa('otra', 200, 0), mesa('cerca', 10, 0)])).toMatchObject({ x: 90, y: 0 });
  });

  it('soltada en diagonal queda pegada de verdad: lo que el imán pega, se puede unir', () => {
    for (const [x, y] of [[300, 300], [100, 100], [300, 100], [100, 300]] as const) {
      const pegada = atraer(mesa('m', x, y), [fija]);
      expect(distanciaEntre(pegada, fija)).toBe(0);
      expect(revisarUnion([fija, pegada])).toBeNull();
    }
  });

  it('no la deja encima de una tercera mesa', () => {
    const pegada = atraer(mesa('m', 70, 150), [mesa('a', 0, 100), mesa('b', 80, 100)]);
    expect(pegada).toMatchObject({ x: 70, y: 180 });
  });

  it('no la saca del plano: el servidor no acepta posiciones negativas', () => {
    const pegada = atraer(mesa('m', 0, 10), [mesa('f', 60, 10)]);
    expect(pegada.x).toBeGreaterThanOrEqual(0);
    expect(pegada.y).toBeGreaterThanOrEqual(0);
  });

  it('sin lugar a ningún lado, se queda donde la soltaron', () => {
    const rodeada = [mesa('c', 80, 80), mesa('o', 0, 80), mesa('e', 160, 80), mesa('n', 80, 0), mesa('s', 80, 160)];
    const esquinas = [mesa('no', 0, 0), mesa('ne', 160, 0), mesa('so', 0, 160), mesa('se', 160, 160)];
    const soltada = mesa('m', 85, 85, 60, 60);
    const orilla = [mesa('n2', 0, 240, 240), mesa('e2', 240, 0, 80, 320)];
    expect(atraer(soltada, [...rodeada, ...esquinas, ...orilla])).toEqual(soltada);
  });
});

describe('el grupo', () => {
  const fila = [mesa('1', 0, 0), mesa('2', 80, 0), mesa('3', 160, 0), mesa('4', 400, 0)];

  it('son las que se tocan, y las que tocan a ésas', () => {
    expect(grupoDe('1', fila).sort()).toEqual(['1', '2', '3']);
    expect(grupoDe('4', fila)).toEqual(['4']);
  });

  it('de dos en adelante, y se le puede ir sumando', () => {
    expect(revisarUnion(fila.slice(0, 2))).toBeNull();
    expect(revisarUnion(fila.slice(0, 3))).toBeNull();
    expect(revisarUnion(fila.slice(0, 1))).toMatch(/dos o más/);
    expect(revisarUnion([])).toMatch(/dos o más/);
  });

  it('la misma mesa dos veces no es un grupo', () => {
    expect(revisarUnion([mesa('1', 0, 0), mesa('1', 80, 0)])).toMatch(/dos o más/);
  });

  it('si una queda suelta, no se une', () => {
    expect(revisarUnion([fila[0]!, fila[1]!, fila[3]!])).toMatch(/pegadas/);
  });

  it('cabe una hilera de cinco o un bloque de seis; medio salón, no', () => {
    const hilera = (n: number) => Array.from({ length: n }, (_, i) => mesa(String(i), i * 120, 0, 120, 70));
    expect(revisarUnion(hilera(5))).toBeNull();
    expect(revisarUnion(hilera(6))).toMatch(/demasiado/);
    const bloque = [0, 1, 2].flatMap((c) => [0, 1].map((f) => mesa(`${String(c)}-${String(f)}`, c * 80, f * 80)));
    expect(revisarUnion(bloque)).toBeNull();
    expect(revisarUnion(Array.from({ length: 9 }, (_, f) => mesa(String(f), 0, f * 80)))).toMatch(/demasiado/);
    // Seis por seis no pasa del largo, pero ya es un cuadro de medio salón.
    const cuadro = Array.from({ length: 36 }, (_, i) => mesa(String(i), (i % 6) * 80, Math.floor(i / 6) * 80));
    expect(revisarUnion(cuadro)).toMatch(/demasiado/);
  });
});
