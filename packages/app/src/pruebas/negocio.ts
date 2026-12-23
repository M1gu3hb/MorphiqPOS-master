import { randomUUID } from 'node:crypto';

import type { Ambito, Rol } from '@morphiqpos/contracts';
import { conTransaccion } from '@morphiqpos/data';

import { crearNegocio, type NegocioCreado, type NegocioNuevo } from '../demostracion/negocio.ts';

/** Un restaurante nuevo para cada prueba con base: así no se estorban ni hay que limpiar. */
export interface NegocioDePrueba extends NegocioCreado {
  readonly slug: string;
  /** La sesión de alguien con ese puesto, sin aparato. */
  ambito(rol: Rol, cambios?: Partial<Ambito>): Ambito;
}

export async function negocioDePrueba(
  cambios: Partial<NegocioNuevo> = {},
): Promise<NegocioDePrueba> {
  const slug = `prueba-${randomUUID()}`;
  const mesa = (numero: number, x: number) =>
    ({ numero, capacidad: 4, forma: 'redonda', tamano: 'mediana', x, y: 20 }) as const;
  const creado = await conTransaccion((tx) =>
    crearNegocio(tx, {
      nombre: 'Restaurante de prueba',
      slug,
      zonaHoraria: 'America/Mexico_City',
      sucursal: 'Matriz',
      zonas: [
        { nombre: 'Salón', mesas: [mesa(2, 40), mesa(1, 20)] },
        { nombre: 'Terraza', mesas: [mesa(3, 60)] },
        { nombre: 'Sin mesas', mesas: [] },
      ],
      equipo: [
        { nombre: 'Dueña', rol: 'dueno' },
        { nombre: 'Cajero', rol: 'cajero' },
        { nombre: 'Mesera', rol: 'mesero' },
        { nombre: 'Cocinero', rol: 'cocina' },
      ],
      ...cambios,
    }),
  );
  return {
    ...creado,
    slug,
    ambito: (rol, otros = {}) => {
      const persona = creado.equipo.find((una) => una.rol === rol);
      if (persona === undefined) throw new Error(`No hay ${rol} en el negocio de prueba.`);
      return {
        organizacionId: creado.organizacionId,
        sucursalId: creado.sucursalId,
        terminalId: null,
        identidadId: persona.identidadId,
        empleoId: persona.empleoId,
        rol,
        ...otros,
      };
    },
  };
}
