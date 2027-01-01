import { expect, it } from 'vitest';

import { permisoParaCanjear, permisoParaDeshacer, permisoParaSumar, permisoParaSumarAMano } from './quien-puede.ts';

it('en la tarjeta de alguien del equipo, siempre gerencia', () => {
  expect(permisoParaSumar('mesero', false)).toBe('libre');
  expect(permisoParaSumar('mesero', true)).toBe('con_pin');
  expect(permisoParaSumar('gerente', true)).toBe('libre');
  const mano = { de: 'visitas', cuanto: 1, enLaTarjeta: 0, deEstaPersona: 0, delEquipo: true } as const;
  expect(permisoParaSumarAMano('cajero', mano)).toBe('con_pin');
  const canje = { canjea: 'piso', conCodigo: true, canjesDeHoy: 0, delEquipo: true, suya: false, otroPlatillo: false } as const;
  expect(permisoParaCanjear('mesero', canje)).toBe('con_pin');
  expect(permisoParaCanjear('dueno', canje)).toBe('libre');
  // En la suya, también la dueña pone su PIN.
  expect(permisoParaCanjear('dueno', { ...canje, suya: true })).toBe('con_pin');
});

it('a mano: la caja sola, poco y una vez por tarjeta; lo demás, con gerencia', () => {
  const una = { de: 'visitas', cuanto: 1, enLaTarjeta: 0, deEstaPersona: 4, delEquipo: false } as const;
  expect(permisoParaSumarAMano('cajero', una)).toBe('libre');
  expect(permisoParaSumarAMano('cajero', { ...una, cuanto: 2 })).toBe('con_pin');
  expect(permisoParaSumarAMano('cajero', { ...una, enLaTarjeta: 1 })).toBe('con_pin');
  expect(permisoParaSumarAMano('cajero', { ...una, deEstaPersona: 5 })).toBe('con_pin');
  expect(permisoParaSumarAMano('cajero', { ...una, de: 'puntos', cuanto: 50 })).toBe('libre');
  expect(permisoParaSumarAMano('cajero', { ...una, de: 'puntos', cuanto: 51 })).toBe('con_pin');
  expect(permisoParaSumarAMano('mesero', una)).toBe('con_pin');
  expect(permisoParaSumarAMano('gerente', { ...una, cuanto: 3, enLaTarjeta: 9 })).toBe('libre');
});

it('canjear: quien diga el negocio, con el código enfrente y hasta tres al día', () => {
  const si = { canjea: 'piso', conCodigo: true, canjesDeHoy: 2, delEquipo: false, suya: false, otroPlatillo: false } as const;
  expect(permisoParaCanjear('mesero', si)).toBe('libre');
  expect(permisoParaCanjear('mesero', { ...si, canjesDeHoy: 3 })).toBe('con_pin');
  expect(permisoParaCanjear('mesero', { ...si, conCodigo: false })).toBe('con_pin');
  expect(permisoParaCanjear('mesero', { ...si, canjea: 'caja' })).toBe('con_pin');
  expect(permisoParaCanjear('cajero', { ...si, canjea: 'caja' })).toBe('libre');
  expect(permisoParaCanjear('cajero', { ...si, canjea: 'gerencia' })).toBe('con_pin');
  expect(permisoParaCanjear('dueno', { ...si, canjea: 'gerencia', conCodigo: false, canjesDeHoy: 9 })).toBe('libre');
  // Otro platillo que no es el del premio: siempre con gerencia, aunque haya leído su código.
  expect(permisoParaCanjear('mesero', { ...si, otroPlatillo: true })).toBe('con_pin');
  expect(permisoParaCanjear('cajero', { ...si, canjea: 'caja', otroPlatillo: true })).toBe('con_pin');
  expect(permisoParaCanjear('gerente', { ...si, otroPlatillo: true })).toBe('libre');
});

it('deshacer: lo suyo en cinco minutos; un canje, siempre gerencia', () => {
  const suyo = { esCanje: false, esSuyo: true, hace: 299_999 };
  expect(permisoParaDeshacer('mesero', suyo)).toBe('libre');
  expect(permisoParaDeshacer('mesero', { ...suyo, hace: 300_000 })).toBe('con_pin');
  expect(permisoParaDeshacer('mesero', { ...suyo, esSuyo: false })).toBe('con_pin');
  expect(permisoParaDeshacer('cajero', { ...suyo, esCanje: true })).toBe('con_pin');
  expect(permisoParaDeshacer('gerente', { esCanje: true, esSuyo: false, hace: 9e9 })).toBe('libre');
});
