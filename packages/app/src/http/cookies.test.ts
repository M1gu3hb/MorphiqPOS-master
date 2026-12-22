import { describe, expect, it } from 'vitest';

import { borrarCookie, escribirCookie, leerCookie } from './cookies.ts';

describe('leer una cookie', () => {
  it('la encuentra entre otras, con espacios y con signos de igual en el valor', () => {
    expect(leerCookie('a=1; sesion = x=y== ; b=2', 'sesion')).toBe('x=y==');
  });

  it('no confunde un nombre que empieza igual, ni inventa la que no está', () => {
    expect(leerCookie('sesion_vieja=1', 'sesion')).toBeUndefined();
    expect(leerCookie(null, 'sesion')).toBeUndefined();
  });

  it('una mal escrita es una cookie que no sirve, no un error del servidor', () => {
    expect(leerCookie('sesion=%E0%A4%A', 'sesion')).toBeUndefined();
  });
});

describe('escribir una cookie', () => {
  it('lleva HttpOnly y SameSite siempre, y Secure cuando toca', () => {
    const cookie = escribirCookie('sesion', 'a b;c', { maxEdadSegundos: 60, segura: true });
    expect(cookie).toBe('sesion=a%20b%3Bc; Path=/; HttpOnly; SameSite=Lax; Max-Age=60; Secure');
  });

  it('sin edad se va al cerrar el navegador', () => {
    const cookie = escribirCookie('sesion', 'x', { maxEdadSegundos: null, segura: false });
    expect(cookie).toBe('sesion=x; Path=/; HttpOnly; SameSite=Lax');
  });

  it('borrarla la caduca de verdad', () => {
    expect(borrarCookie('sesion', false)).toContain('sesion=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
  });
});
