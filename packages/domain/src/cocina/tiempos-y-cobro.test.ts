import { describe, expect, it } from 'vitest';

import {
  ESTADOS_DE_PLATILLO,
  estadoAlCobrar,
  estadoAlTerminar,
  faltaPorServir,
  tiempoEnCocina,
  urgenciaDe,
  type EstadoDePlatillo,
} from './index.ts';

const MANDADA = new Date('2026-12-22T01:40:00Z');
const minutos = (n: number) => new Date(MANDADA.getTime() + n * 60_000);

describe('cuánto lleva y cuándo va atrasada', () => {
  it.each([
    [0, 'bien'],
    [7.99, 'bien'],
    [8, 'alerta'],
    [13.99, 'alerta'],
    [14, 'mal'],
    [90, 'mal'],
  ] as const)('a los %s minutos va %s', (n, urgencia) => {
    expect(urgenciaDe(tiempoEnCocina(MANDADA, null, minutos(n)))).toBe(urgencia);
  });

  it('el negocio puede poner sus minutos', () => {
    const meta = { alertaMinutos: 15, atrasadaMinutos: 25 };
    expect(urgenciaDe(tiempoEnCocina(MANDADA, null, minutos(14)), meta)).toBe('bien');
    expect(urgenciaDe(tiempoEnCocina(MANDADA, null, minutos(25)), meta)).toBe('mal');
  });

  it('se detiene cuando sale, y si regresa sigue desde el principio', () => {
    expect(tiempoEnCocina(MANDADA, minutos(6), minutos(30))).toBe(6 * 60_000);
    expect(tiempoEnCocina(MANDADA, null, minutos(30))).toBe(30 * 60_000);
  });

  it('un reloj atrasado no da minutos negativos', () => {
    expect(tiempoEnCocina(MANDADA, null, minutos(-3))).toBe(0);
  });
});

describe('cobrar no apaga la cocina', () => {
  it('avisa de lo que falta por servir', () => {
    const platillos = ESTADOS_DE_PLATILLO.map((estado) => ({ estado }));
    expect(faltaPorServir(platillos)).toEqual({
      sinPreparar: [{ estado: 'pendiente' }, { estado: 'en_preparacion' }],
      listos: [{ estado: 'listo' }],
    });
  });

  it.each<[EstadoDePlatillo, EstadoDePlatillo]>([
    ['pendiente', 'pendiente'],
    ['en_preparacion', 'en_preparacion'],
    ['listo', 'entregado'],
    ['entregado', 'entregado'],
    ['cancelado', 'cancelado'],
  ])('al cobrar, %s queda %s', (estado, queda) => {
    expect(estadoAlCobrar(estado)).toBe(queda);
  });

  it.each([
    [false, false, 'listo'],
    [true, false, 'entregado'],
    [false, true, 'listo'],
    [true, true, 'listo'],
  ] as const)('cobrada %s, para llevar %s: al terminar queda %s', (cobrada, paraLlevar, queda) => {
    expect(estadoAlTerminar({ cobrada, paraLlevar })).toBe(queda);
  });
});
