import { describe, expect, it } from 'vitest';

import {
  comoEstaLaMesa,
  exigirMesaDisponible,
  minutosPara,
  moverReserva,
  sacarDeServicio,
  sePuedeSentar,
  type MesaDeSala,
} from './index.ts';

const HOY = '2026-12-22';
const RESERVA = { dia: HOY, hora: '20:30', nombre: 'Familia Robles', personas: 4 };
const LIBRE: MesaDeSala = { estado: 'libre', capacidad: 4, reserva: null, fuera: null };
const RESERVADA = { ...LIBRE, reserva: RESERVA };
const FUERA = { ...LIBRE, fuera: 'Mesa coja' };
const falla = (codigo: string) => expect.objectContaining({ name: 'ErrorDominio', codigo }) as Error;

describe('cómo está la mesa', () => {
  it.each([
    [LIBRE, 'libre', true],
    [RESERVADA, 'reservada', true],
    [FUERA, 'fuera', false],
    [{ ...RESERVADA, fuera: 'Silla rota' }, 'fuera', false],
    [{ ...LIBRE, estado: 'ocupada' }, 'ocupada', false],
    [{ ...LIBRE, estado: 'limpieza' }, 'limpieza', false],
    // Ya se sentaron: manda la cuenta.
    [{ ...RESERVADA, estado: 'ocupada' }, 'ocupada', false],
  ])('%j → %s; se puede sentar gente: %s', (mesa, como, sentar) => {
    expect(comoEstaLaMesa(mesa, HOY)).toBe(como);
    expect(sePuedeSentar(mesa, HOY)).toBe(sentar);
  });

  it('la reserva de anoche que nadie canceló ya no aparta la mesa', () => {
    expect(comoEstaLaMesa(RESERVADA, '2026-12-23')).toBe('libre');
    expect(() => exigirMesaDisponible(RESERVADA, 4, '2026-12-23')).not.toThrow();
  });
});

describe('reservar', () => {
  it('una mesa libre donde caben', () => {
    expect(() => exigirMesaDisponible(LIBRE, 4, HOY)).not.toThrow();
  });

  it.each([
    ['no caben', LIBRE, 5],
    ['ya está reservada', RESERVADA, 2],
    ['está fuera de servicio', FUERA, 2],
    ['tiene gente', { ...LIBRE, estado: 'ocupada' }, 2],
    ['está por limpiar', { ...LIBRE, estado: 'limpieza' }, 2],
  ])('no se puede si %s', (_, mesa, personas) => {
    expect(() => exigirMesaDisponible(mesa, personas, HOY)).toThrow(falla('MESA_NO_DISPONIBLE'));
  });
});

describe('en una sección cerrada', () => {
  const CERRADA = { ...LIBRE, cerrada: 'Terraza' };
  it('la libre no se da, y se dice cuál sección es', () => {
    expect(() => exigirMesaDisponible(CERRADA, 2, HOY)).toThrow('«Terraza» está cerrada.');
    expect(() => moverReserva(RESERVADA, CERRADA, HOY)).toThrow(falla('MESA_NO_DISPONIBLE'));
    expect(() => exigirMesaDisponible({ ...LIBRE, cerrada: null }, 2, HOY)).not.toThrow();
  });

  it('su reserva sale a otra, y la mesa se puede sacar de servicio', () => {
    expect(moverReserva({ ...RESERVADA, cerrada: 'Terraza' }, LIBRE, HOY)).toEqual(RESERVA);
    expect(sacarDeServicio(CERRADA, 'Mesa coja', HOY)).toBe('Mesa coja');
    expect(comoEstaLaMesa(CERRADA, HOY)).toBe('libre');
  });
});

describe('la reserva cambia de mesa', () => {
  it('se lleva su hora, su nombre y su gente', () => {
    expect(moverReserva(RESERVADA, { ...LIBRE, capacidad: 6 }, HOY)).toEqual(RESERVA);
  });

  it.each([
    ['la otra es más chica', RESERVADA, { ...LIBRE, capacidad: 2 }],
    ['la otra se ocupó', RESERVADA, { ...LIBRE, estado: 'esperando_orden' }],
    // El segundo toque, u otro aparato que ya la movió o la sentó.
    ['ya no está', LIBRE, LIBRE],
    ['ya se sentaron', { ...RESERVADA, estado: 'ocupada' }, LIBRE],
  ])('no se puede si %s', (_, origen, destino) => {
    expect(() => moverReserva(origen, destino, HOY)).toThrow(falla('MESA_NO_DISPONIBLE'));
  });
});

describe('cuánto falta', () => {
  // 23:40 en la Ciudad de México; en Londres ya es otro día.
  const NOCHE = new Date('2026-12-23T05:40:00Z');
  it.each([
    ['23:40', 0],
    ['23:00', -40],
    ['00:30', 50],
    ['04:59', 319],
  ])('a las 23:40, para las %s: %s minutos', (hora, faltan) => {
    expect(minutosPara(hora, NOCHE)).toBe(faltan);
  });

  it('las reservas se ordenan como llegan, aunque la noche pase de las doce', () => {
    const horas = ['00:30', '23:30', '21:00'].sort((a, b) => minutosPara(a, NOCHE) - minutosPara(b, NOCHE));
    expect(horas).toEqual(['21:00', '23:30', '00:30']);
  });

  it('en otra zona y con otro cambio de día', () => {
    expect(minutosPara('23:00', NOCHE, { zona: 'America/Tijuana', horaCambio: '06:00' })).toBe(80);
  });
});

describe('fuera de servicio', () => {
  it.each([
    ['libre', LIBRE],
    ['por limpiar', { ...LIBRE, estado: 'limpieza' }],
    ['con una reserva de otro día', { ...LIBRE, reserva: { ...RESERVA, dia: '2026-12-21' } }],
  ])('sale una mesa %s', (_, mesa) => {
    expect(sacarDeServicio(mesa, ' Mesa coja ', HOY)).toBe('Mesa coja');
  });

  it.each([
    ['con gente', { ...LIBRE, estado: 'ocupada' }],
    ['con la cuenta pedida', { ...LIBRE, estado: 'cuenta_solicitada' }],
    ['reservada', RESERVADA],
  ])('no sale una mesa %s', (_, mesa) => {
    expect(() => sacarDeServicio(mesa, 'Mesa coja', HOY)).toThrow(falla('MESA_NO_DISPONIBLE'));
  });

  it('pide el porqué', () => {
    expect(() => sacarDeServicio(LIBRE, '  ', HOY)).toThrow(falla('MOTIVO_OBLIGATORIO'));
  });

  it('dos toques: se queda con el primer motivo', () => {
    expect(sacarDeServicio(FUERA, 'Silla rota', HOY)).toBe('Mesa coja');
  });
});
