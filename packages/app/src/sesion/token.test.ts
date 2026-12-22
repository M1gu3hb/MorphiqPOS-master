import { describe, expect, it } from 'vitest';

import { firmarSesion, nuevoIdDeSesion, verificarSesion, type CargaSesion } from './token.ts';

const SECRETO = 's'.repeat(32);
const AHORA = new Date('2026-06-01T12:00:00Z');
const carga: CargaSesion = {
  sid: nuevoIdDeSesion(),
  identidadId: 'identidad',
  empleoId: 'empleo',
  terminalId: null,
  exp: AHORA.getTime() / 1000 + 60,
};
const verificar = (token: string | undefined, ahora = AHORA) => verificarSesion(token, SECRETO, ahora);

describe('el token de la sesión', () => {
  it('lo firmado se verifica y devuelve lo mismo', () => {
    expect(verificar(firmarSesion(carga, SECRETO))).toEqual({ ok: true, carga });
  });

  it('no acepta otro secreto ni un cuerpo cambiado', () => {
    expect(verificar(firmarSesion(carga, 'x'.repeat(32)))).toEqual({ ok: false, motivo: 'invalida' });
    const [, firma] = firmarSesion(carga, SECRETO).split('.');
    const otro = Buffer.from(JSON.stringify({ ...carga, empleoId: 'dueno' })).toString('base64url');
    expect(verificar(`${otro}.${firma ?? ''}`)).toEqual({ ok: false, motivo: 'invalida' });
  });

  it('distingue la que venció de la que no sirve y de no haber entrado', () => {
    const token = firmarSesion(carga, SECRETO);
    expect(verificar(token, new Date(AHORA.getTime() + 60_000))).toEqual({
      ok: false,
      motivo: 'expirada',
    });
    expect(verificar(undefined)).toEqual({ ok: false, motivo: 'ausente' });
    expect(verificar('')).toEqual({ ok: false, motivo: 'ausente' });
  });

  it('la basura no lanza, y un cuerpo bien firmado al que le faltan datos no pasa', () => {
    for (const basura of ['a', '.', 'a.b', '....', '%%.%%']) {
      expect(verificar(basura)).toEqual({ ok: false, motivo: 'invalida' });
    }
    const incompleta = { sid: 'x', exp: carga.exp } as unknown as CargaSesion;
    expect(verificar(firmarSesion(incompleta, SECRETO))).toEqual({ ok: false, motivo: 'invalida' });
  });
});
