import { describe, expect, it } from 'vitest';

import { huella, huellaSellada, payloadDeAuditoria, sanear } from './saneado.ts';

describe('lo que se guarda no lleva secretos', () => {
  it('los tapa a cualquier profundidad y deja lo que sólo se parece', () => {
    expect(
      sanear({ a: [{ pin: '1', deviceToken: 'x' }], dispositivo: 'id', dispositivoId: 'ok' }),
    ).toEqual({
      a: [{ pin: '[redactado]', deviceToken: '[redactado]' }],
      dispositivo: '[redactado]',
      dispositivoId: 'ok',
    });
  });

  it('la propina no es un PIN: el corte la necesita leer', () => {
    expect(sanear({ propinaCentavos: 500, propina: 5n, pinDeGerencia: '1', pin_hash: 'x' })).toEqual({
      propinaCentavos: 500,
      propina: '5',
      pinDeGerencia: '[redactado]',
      pin_hash: '[redactado]',
    });
  });

  it('el teléfono de un cliente tampoco se guarda; que lo dio, sí', () => {
    expect(sanear({ telefono: '55 1234 5678', conTelefono: true })).toEqual({
      telefono: '[redactado]',
      conTelefono: true,
    });
  });

  it('tapa la firma del supervisor y conserva su número de un solo uso', () => {
    expect(sanear({ autorizacion: 'cuerpo.firma' })).toEqual({ autorizacion: '[redactado]' });
    expect(sanear({ autorizacion: 'abc123' })).toEqual({ autorizacion: 'abc123' });
  });

  it('un objeto que se contiene a sí mismo no cuelga', () => {
    const circular: Record<string, unknown> = {};
    circular['yo'] = circular;
    expect(JSON.stringify(sanear(circular))).toContain('demasiado profundo');
  });

  it('uno enorme deja sólo la constancia', () => {
    expect(payloadDeAuditoria({ texto: 'a'.repeat(40_000) })).toMatchObject({ truncado: true });
  });
});

describe('la huella de una petición', () => {
  it('no depende del orden de los campos, y sí del dinero', () => {
    expect(huella({ a: 1n, b: [2] })).toBe(huella({ b: [2], a: 1n, c: undefined }));
    expect(huella({ a: 1n })).not.toBe(huella({ a: 2n }));
  });

  it('la que se guarda depende del secreto: sin él no se puede cotejar con lo que se tecleó', () => {
    const [una, otra] = ['p'.repeat(32), 'q'.repeat(32)];
    const entrada = { telefono: '5512345678', b: 1n };
    expect(huellaSellada(entrada, una)).toMatch(/^[0-9a-f]{64}$/);
    expect(huellaSellada(entrada, una)).toBe(huellaSellada({ b: 1n, telefono: '5512345678' }, una));
    expect(huellaSellada(entrada, una)).not.toBe(huellaSellada(entrada, otra));
    expect(huellaSellada(entrada, una)).not.toBe(huella(entrada));
  });
});
