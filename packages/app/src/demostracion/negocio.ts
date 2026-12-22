import type { FormaDeMesa, Rol, TamanoDeMesa } from '@morphiqpos/contracts';
import { PAQUETE_RESTAURANTE } from '@morphiqpos/contracts';
import type { Transaccion } from '@morphiqpos/data';

/**
 * Da de alta un restaurante completo: sucursal, zonas, mesas y equipo, sin PIN.
 *
 * Lo usan el guion de la demostración y las pruebas. No es la puerta para dar de alta clientes: sólo se
 * llama en una base de esta computadora.
 */
export interface NegocioNuevo {
  readonly nombre: string;
  readonly slug: string;
  readonly zonaHoraria: string;
  readonly sucursal: string;
  readonly zonas: readonly {
    readonly nombre: string;
    readonly mesas: readonly {
      readonly numero: number;
      readonly capacidad: number;
      readonly forma: FormaDeMesa;
      readonly tamano: TamanoDeMesa;
      readonly x: number;
      readonly y: number;
    }[];
  }[];
  readonly equipo: readonly { readonly nombre: string; readonly rol: Rol }[];
}

export interface PersonaCreada {
  readonly nombre: string;
  readonly rol: Rol;
  readonly identidadId: string;
  readonly empleoId: string;
}

export interface NegocioCreado {
  readonly organizacionId: string;
  readonly sucursalId: string;
  readonly equipo: readonly PersonaCreada[];
}

export async function crearNegocio(tx: Transaccion, datos: NegocioNuevo): Promise<NegocioCreado> {
  const { id: organizacionId } = await tx
    .insertInto('organizaciones')
    .values({
      nombre: datos.nombre,
      slug: datos.slug,
      paquete: PAQUETE_RESTAURANTE,
      giro: 'restaurante',
      zona_horaria: datos.zonaHoraria,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  const { id: sucursalId } = await tx
    .insertInto('sucursales')
    .values({ organizacion_id: organizacionId, nombre: datos.sucursal })
    .returning('id')
    .executeTakeFirstOrThrow();

  for (const [orden, zona] of datos.zonas.entries()) {
    const { id: zonaId } = await tx
      .insertInto('zonas')
      .values({ organizacion_id: organizacionId, nombre: zona.nombre, orden })
      .returning('id')
      .executeTakeFirstOrThrow();
    if (zona.mesas.length === 0) continue;
    await tx
      .insertInto('mesas')
      .values(
        zona.mesas.map(({ x, y, ...mesa }) => ({
          ...mesa,
          organizacion_id: organizacionId,
          sucursal_id: sucursalId,
          zona_id: zonaId,
          posicion_x: x,
          posicion_y: y,
          orden: mesa.numero,
        })),
      )
      .execute();
  }

  const equipo: PersonaCreada[] = [];
  for (const { nombre, rol } of datos.equipo) {
    equipo.push({ nombre, rol, ...(await darDeAlta(tx, organizacionId, sucursalId, nombre, rol)) });
  }
  return { organizacionId, sucursalId, equipo };
}

async function darDeAlta(
  tx: Transaccion,
  organizacionId: string,
  sucursalId: string,
  nombre: string,
  rol: Rol,
): Promise<{ readonly identidadId: string; readonly empleoId: string }> {
  const persona = await tx
    .insertInto('personas')
    .values({ organizacion_id: organizacionId, nombre })
    .returning('id')
    .executeTakeFirstOrThrow();
  const identidad = await tx
    .insertInto('identidades')
    .values({ persona_id: persona.id })
    .returning('id')
    .executeTakeFirstOrThrow();
  const empleo = await tx
    .insertInto('empleos')
    .values({
      persona_id: persona.id,
      organizacion_id: organizacionId,
      sucursal_id: sucursalId,
      rol,
    })
    .returning('id')
    .executeTakeFirstOrThrow();
  return { identidadId: identidad.id, empleoId: empleo.id };
}
