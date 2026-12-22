import { rootCertificates } from 'node:tls';

import { describe, expect, it } from 'vitest';

import { RAIZ_SUPABASE } from './certificados/supabase-root-2021.ts';
import { tlsPara } from './tls.ts';

describe('TLS de Postgres', () => {
  it.each(['localhost', '127.0.0.1', '[::1]'])('lo omite sólo en esta computadora: %s', (host) => {
    expect(tlsPara(`postgresql://u@${host}:5432/base`)).toBe(false);
  });

  it.each([
    'postgresql://u@localhost.ejemplo.com:5432/base',
    'postgresql://localhost@db.ejemplo.com:5432/base',
    'postgresql://u@db.ejemplo.com:5432/localhost',
  ])('no se deja engañar por un parecido: %s', (cadena) => {
    expect(tlsPara(cadena)).toEqual({
      rejectUnauthorized: true,
      ca: [...rootCertificates, RAIZ_SUPABASE],
    });
  });
});
