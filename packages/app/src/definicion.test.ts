import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { definirComando } from './definicion.ts';

const base = {
  nombre: 'mesa.abrir',
  entidad: 'mesa',
  escribe: true,
  roles: ['mesero'],
  entrada: z.object({ mesaId: z.uuid() }),
  ejecutar: async () => null,
} as const;

describe('declarar una acción', () => {
  it('una bien declarada pasa', () => {
    expect(definirComando(base).nombre).toBe('mesa.abrir');
  });

  it.each([
    'organizacion_id',
    'organizacionId',
    'sucursalId',
    'terminalId',
    'empleoId',
    'identidadId',
    'rol',
    'ambito',
  ])('no puede pedirle «%s» a la pantalla: eso sale de la sesión', (clave) => {
    const entrada = z.object({ [clave]: z.string() });
    expect(() => definirComando({ ...base, entrada })).toThrow(clave);
  });

  it('un PIN no pasa por la entrada: de su huella se sacaría', () => {
    expect(() => definirComando({ ...base, entrada: z.object({ pin: z.string() }) })).toThrow(/huella/);
  });

  it('el nombre es dominio.verbo, y alguien tiene que poder usarla', () => {
    expect(() => definirComando({ ...base, nombre: 'abrirMesa' })).toThrow(/dominio\.verbo/);
    expect(() => definirComando({ ...base, roles: [] })).toThrow(/ningún puesto/);
  });
});

describe('declarar la frontera de sucursal', () => {
  const entrada = z.object({
    ordenId: z.uuid().optional(),
    partes: z.array(z.object({ lineaId: z.uuid().nullable() })).default([]),
  });

  it('acepta campos que existen, aunque sean opcionales o vayan en una lista', () => {
    const sucursal = { ordenId: 'ordenes', 'partes[].lineaId': 'orden_lineas' } as const;
    expect(() => definirComando({ ...base, entrada, sucursal })).not.toThrow();
  });

  it.each(['ordenID', 'partes.lineaId', 'partes[].linea', 'constructor'])(
    'un campo mal escrito («%s») no protegería nada: no carga',
    (camino) => {
      const sucursal = { [camino]: 'ordenes' } as const;
      expect(() => definirComando({ ...base, entrada, sucursal })).toThrow(camino);
    },
  );
});
