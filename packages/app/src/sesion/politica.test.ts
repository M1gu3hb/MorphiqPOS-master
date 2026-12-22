import { ROLES, type Rol } from '@morphiqpos/contracts';
import { describe, expect, it } from 'vitest';

import { nuevaExpiracion, politicaDeSesion } from './politica.ts';

const AHORA = new Date('2026-06-01T12:00:00Z');
const dentroDe = (minutos: number) => new Date(AHORA.getTime() + minutos * 60_000);

describe('cuánto dura la sesión de cada puesto', () => {
  it.each(['dueno', 'administrador', 'gerente'] satisfies Rol[])(
    '%s: 30 minutos que se renuevan, 12 horas de tope, y se va al cerrar',
    (rol) => {
      expect(politicaDeSesion(rol)).toEqual({
        cookieRecordada: false,
        vigenciaSegundos: 1800,
        seRenueva: true,
        topeSegundos: 43_200,
      });
    },
  );

  it.each(['cajero', 'almacen'] satisfies Rol[])('%s: la jornada, 12 horas sin renovar', (rol) => {
    expect(politicaDeSesion(rol)).toMatchObject({ vigenciaSegundos: 43_200, seRenueva: false });
  });

  it.each(['mesero', 'cocina'] satisfies Rol[])('%s: se recuerda y se renueva con el uso', (rol) => {
    expect(politicaDeSesion(rol)).toMatchObject({
      cookieRecordada: true,
      seRenueva: true,
      topeSegundos: 604_800,
    });
  });

  it('ninguna vigencia pasa de su tope', () => {
    for (const rol of ROLES) {
      const { vigenciaSegundos, topeSegundos } = politicaDeSesion(rol);
      expect(vigenciaSegundos).toBeLessThanOrEqual(topeSegundos);
    }
  });
});

describe('correr el vencimiento con el uso', () => {
  const correr = (rol: Rol, expiraEn: Date, topeDelToken = dentroDe(600)) =>
    nuevaExpiracion({ rol, ahora: AHORA, expiraEn, topeDelToken });

  it('el mando que sigue usando el sistema tiene otros 30 minutos', () => {
    expect(correr('dueno', dentroDe(10))).toEqual(dentroDe(30));
  });

  it('no escribe en cada petición, no renueva al cajero y nunca acorta', () => {
    expect(correr('dueno', dentroDe(29.5))).toBeNull();
    expect(correr('cajero', dentroDe(10))).toBeNull();
    expect(correr('dueno', dentroDe(300))).toBeNull();
  });

  it('no pasa del tope del token', () => {
    expect(correr('dueno', dentroDe(5), dentroDe(20))).toEqual(dentroDe(20));
  });
});
