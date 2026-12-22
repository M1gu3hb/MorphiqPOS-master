import { describe, expect, it } from 'vitest';

import {
  ESTADOS_DE_PLATILLO,
  avanzarPlatillo,
  estadoAlCancelar,
  estadoDeLaComanda,
  mesaSegunLaCocina,
  puedeMoverLaCocina,
  regresarPlatillo,
  type EstadoDePlatillo,
} from './index.ts';

const noSePuede = expect.objectContaining({ name: 'ErrorDominio', codigo: 'TRANSICION_INVALIDA' }) as Error;

describe('avanzar un platillo', () => {
  it.each([
    ['pendiente', 'en_preparacion'],
    // La cocina que no marca «Empezar» también puede sacarlo.
    ['pendiente', 'listo'],
    ['en_preparacion', 'listo'],
    ['listo', 'entregado'],
  ] as const)('%s → %s', (desde, hacia) => {
    expect(avanzarPlatillo(desde, hacia)).toBe(hacia);
  });

  it.each([
    ['en_preparacion', 'en_preparacion'],
    ['listo', 'listo'],
    ['entregado', 'entregado'],
    // Llegan tarde: otra pantalla ya lo adelantó.
    ['listo', 'en_preparacion'],
    ['entregado', 'en_preparacion'],
    ['entregado', 'listo'],
  ] as const)('en %s, un toque repetido o tardío (%s) no hace nada', (desde, hacia) => {
    expect(avanzarPlatillo(desde, hacia)).toBe(desde);
  });

  it.each(['pendiente', 'en_preparacion'] as const)('no se sirve lo que nadie marcó listo: %s', (desde) => {
    expect(() => avanzarPlatillo(desde, 'entregado')).toThrow(noSePuede);
  });

  it.each(['en_preparacion', 'listo', 'entregado'] as const)('lo cancelado no se prepara: %s', (hacia) => {
    expect(() => avanzarPlatillo('cancelado', hacia)).toThrow(noSePuede);
  });
});

describe('regresar un platillo', () => {
  it.each([
    ['listo', true, 'en_preparacion'],
    ['entregado', true, 'en_preparacion'],
    // El de para llevar, pagado y todavía en el mostrador.
    ['listo', false, 'en_preparacion'],
    // Dos toques en «Regresar»: el segundo no hace nada.
    ['en_preparacion', true, 'en_preparacion'],
    ['pendiente', true, 'pendiente'],
  ] as const)('%s, con la cuenta abierta: %s → %s', (desde, abierta, queda) => {
    expect(regresarPlatillo(desde, abierta)).toBe(queda);
  });

  it('lo servido de una cuenta cerrada ya no regresa', () => {
    expect(() => regresarPlatillo('entregado', false)).toThrow(noSePuede);
  });

  it('lo cancelado tampoco', () => {
    expect(() => regresarPlatillo('cancelado', true)).toThrow(noSePuede);
  });
});

describe('cancelar en la cocina', () => {
  it.each([
    ['pendiente', 'cancelado'],
    ['en_preparacion', 'cancelado'],
    ['listo', 'cancelado'],
    ['entregado', 'entregado'],
    ['cancelado', 'cancelado'],
  ] as const)('entero, %s queda %s', (estado, queda) => {
    expect(estadoAlCancelar(estado, true)).toBe(queda);
  });

  it('quitar unas piezas deja a las demás donde iban', () => {
    for (const estado of ESTADOS_DE_PLATILLO) expect(estadoAlCancelar(estado, false)).toBe(estado);
  });
});

describe('la comanda va como su platillo más atrasado', () => {
  it.each<[EstadoDePlatillo[], EstadoDePlatillo | null]>([
    [['pendiente', 'pendiente'], 'pendiente'],
    [['listo', 'listo', 'en_preparacion'], 'en_preparacion'],
    [['listo', 'entregado'], 'listo'],
    [['entregado', 'entregado'], 'entregado'],
    // El cancelado no cuenta…
    [['cancelado', 'listo'], 'listo'],
    // …y el que faltaba no deja la comanda atorada: lo demás ya se sirvió.
    [['entregado', 'cancelado'], 'entregado'],
    [['cancelado', 'cancelado'], 'cancelado'],
    [[], null],
  ])('%j → %s', (platillos, comanda) => {
    expect(estadoDeLaComanda(platillos)).toBe(comanda);
  });
});

describe('la mesa sigue a su cocina', () => {
  it.each<[string, EstadoDePlatillo[], string]>([
    ['esperando_orden', ['pendiente'], 'pedido_enviado'],
    ['pedido_enviado', ['en_preparacion', 'pendiente'], 'en_preparacion'],
    // Se canceló uno y el otro sigue por empezar: nadie ha empezado nada.
    ['pedido_enviado', ['cancelado', 'pendiente'], 'pedido_enviado'],
    // La barra acabó y la cocina sigue: todavía no hay que ir por todo.
    ['en_preparacion', ['listo', 'en_preparacion'], 'en_preparacion'],
    ['en_preparacion', ['listo', 'listo'], 'en_espera_entrega'],
    ['en_espera_entrega', ['entregado', 'listo'], 'en_espera_entrega'],
    ['en_espera_entrega', ['entregado', 'entregado'], 'ocupada'],
    // Se canceló lo único que había pedido.
    ['pedido_enviado', ['cancelado'], 'ocupada'],
    // Sólo pidió refrescos, que no pasan por la cocina.
    ['esperando_orden', [], 'ocupada'],
    // Ya come y pide otra ronda: sigue comiendo.
    ['ocupada', ['entregado', 'pendiente'], 'ocupada'],
    ['ocupada', ['entregado', 'listo'], 'ocupada'],
    // Regresó lo único que tenía en la mesa: vuelve a esperar.
    ['ocupada', ['en_preparacion'], 'en_preparacion'],
  ])('%s con %j → %s', (mesa, platillos, queda) => {
    expect(mesaSegunLaCocina(mesa, platillos)).toBe(queda);
  });

  it.each(['cuenta_solicitada', 'pagada', 'cancelada', 'libre', 'limpieza'])('la cocina no mueve una mesa en %s', (mesa) => {
    for (const estado of ESTADOS_DE_PLATILLO) expect(mesaSegunLaCocina(mesa, [estado])).toBe(mesa);
  });
});

it.each([
  ['cocina', true],
  ['mesero', true],
  ['cajero', true],
  ['gerente', true],
  ['dueno', true],
  ['almacen', false],
  ['otro', false],
])('%s mueve la cocina: %s', (rol, puede) => {
  expect(puedeMoverLaCocina(rol)).toBe(puede);
});
