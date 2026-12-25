import { expect, it } from 'vitest';

import { permisoParaCanjear, permisoParaDeshacer, permisoParaSumarAMano } from './quien-puede.ts';

it('a mano: la caja sola, poco y una vez por tarjeta; lo demás, con gerencia', () => {
  const una = { de: 'visitas', cuanto: 1, enLaTarjeta: 0, deEstaPersona: 4 } as const;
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
  const si = { canjea: 'piso', conCodigo: true, canjesDeHoy: 2 } as const;
  expect(permisoParaCanjear('mesero', si)).toBe('libre');
  expect(permisoParaCanjear('mesero', { ...si, canjesDeHoy: 3 })).toBe('con_pin');
  expect(permisoParaCanjear('mesero', { ...si, conCodigo: false })).toBe('con_pin');
  expect(permisoParaCanjear('mesero', { ...si, canjea: 'caja' })).toBe('con_pin');
  expect(permisoParaCanjear('cajero', { ...si, canjea: 'caja' })).toBe('libre');
  expect(permisoParaCanjear('cajero', { ...si, canjea: 'gerencia' })).toBe('con_pin');
  expect(permisoParaCanjear('dueno', { canjea: 'gerencia', conCodigo: false, canjesDeHoy: 9 })).toBe('libre');
});

it('deshacer: lo suyo en cinco minutos; un canje, siempre gerencia', () => {
  const suyo = { esCanje: false, esSuyo: true, hace: 299_999 };
  expect(permisoParaDeshacer('mesero', suyo)).toBe('libre');
  expect(permisoParaDeshacer('mesero', { ...suyo, hace: 300_000 })).toBe('con_pin');
  expect(permisoParaDeshacer('mesero', { ...suyo, esSuyo: false })).toBe('con_pin');
  expect(permisoParaDeshacer('cajero', { ...suyo, esCanje: true })).toBe('con_pin');
  expect(permisoParaDeshacer('gerente', { esCanje: true, esSuyo: false, hace: 9e9 })).toBe('libre');
});
