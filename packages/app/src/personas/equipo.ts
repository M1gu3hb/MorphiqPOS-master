import { CODIGOS_ERROR, ErrorDominio, esRol, type Rol } from '@morphiqpos/contracts';
import { repoAjustes, repoDemostracion, repoPareja, repoPersonas, repoSesion } from '@morphiqpos/data';
import { puedeCambiarA } from '@morphiqpos/domain';
import { z } from 'zod';

import { Rechazo } from '../fallos.ts';
import type { Contexto } from '../mesas/apartar.ts';

/** A quién se le puede tocar algo, y lo que comparten todas las acciones del equipo. */

export type Empleado = Omit<repoPersonas.Empleado, 'rol'> & { readonly rol: Rol };

const NOMBRE_MAS_LARGO = 40;
/** Con los espacios en su lugar, y sin nada que no se vea. */
export const nombreEntrada = z
  .string()
  .max(200)
  .transform((texto) => texto.normalize('NFC').replace(/\s+/g, ' ').trim())
  .pipe(z.string().min(2).max(NOMBRE_MAS_LARGO).regex(/^[^\p{C}]*\p{L}[^\p{C}]*$/u));

/**
 * Aparta al equipo. Si a quien lo pide le acaban de quitar el mando, hasta aquí llegó. En la demostración aparta antes la pareja:
 * lo que se cambia aquí vale en los dos, y nadie está pasando de un lado al otro mientras tanto.
 */
export async function apartarEquipo({ tx, ambito }: Contexto): Promise<readonly Empleado[]> {
  await repoDemostracion.apartarPareja(tx, ambito.organizacionId);
  const equipo = (await repoPersonas.apartarEquipo(tx, ambito.organizacionId)).flatMap((uno) =>
    esRol(uno.rol) ? [{ ...uno, rol: uno.rol }] : [],
  );
  const yo = equipo.find(({ id }) => id === ambito.empleoId);
  if (yo?.activo !== true || yo.rol !== ambito.rol) throw new Rechazo('SIN_PERMISO', 'denegado');
  return equipo;
}

type EstaONo = Pick<repoPersonas.Empleado, 'personaId' | 'activo'>;
/** Ya no trabaja aquí, ni regresó en otro empleo. */
export const seFue = (equipo: readonly EstaONo[], { personaId }: EstaONo): boolean =>
  !equipo.some((uno) => uno.activo && uno.personaId === personaId);

/** La persona, si sigue trabajando aquí; con `fuera`, si ya no. */
export function laPersona(equipo: readonly Empleado[], id: string, fuera = false): Empleado {
  const persona = equipo.find((uno) => uno.id === id);
  if (persona !== undefined && (fuera ? seFue(equipo, persona) : persona.activo)) return persona;
  const mensaje = fuera ? 'Esa persona ya está en el equipo.' : 'Esa persona ya no está en el equipo.';
  throw new ErrorDominio(CODIGOS_ERROR.ACCESO_NO_ENCONTRADO, mensaje);
}

const igual = (uno: string, otro: string) =>
  uno.localeCompare(otro, 'es', { sensitivity: 'base', ignorePunctuation: true }) === 0;

/** Dos con el mismo nombre no se distinguen en una comanda ni en el corte. */
export function exigirOtroNombre(equipo: readonly Empleado[], nombre: string, menos: string | null): void {
  if (equipo.some((uno) => uno.activo && uno.id !== menos && igual(uno.nombre, nombre))) {
    throw new ErrorDominio(
      CODIGOS_ERROR.NOMBRE_DE_PERSONA_REPETIDO,
      'Ya hay alguien con ese nombre. Ponle su apellido.',
    );
  }
}

export const noEsTuyo = (mensaje: string) => new ErrorDominio(CODIGOS_ERROR.PUESTO_NO_OTORGABLE, mensaje);

/** Lo que anota el motor viejo sobre las cuentas de Morphiq: con ellas se entra a otros negocios. */
const deMorphiq = z.object({
  presentacion_dueno_empleo: z.string().optional().catch(undefined),
  plataforma: z.object({ empleos: z.array(z.string()) }).optional().catch(undefined),
});

/** Quien manda aquí no puede quedarse con una cuenta que abre otros negocios: esa sólo la cambia su titular. */
export async function lasDeMorphiq({ tx, ambito }: Contexto): Promise<ReadonlySet<string>> {
  const leido = deMorphiq.safeParse(await repoAjustes.verValores(tx, ambito.organizacionId));
  if (!leido.success) return new Set();
  const { presentacion_dueno_empleo: general, plataforma } = leido.data;
  return new Set([...(general === undefined ? [] : [general]), ...(plataforma?.empleos ?? [])]);
}

/** A sí mismo sólo se le cambia el nombre y el PIN (`aSiMismo` nulo); lo demás contesta por qué no. */
export async function exigirQuePueda(ctx: Contexto, persona: Empleado, aSiMismo: string | null): Promise<void> {
  if (persona.id === ctx.ambito.empleoId) {
    if (aSiMismo !== null) throw noEsTuyo(aSiMismo);
    return;
  }
  if (!puedeCambiarA(ctx.ambito.rol, persona.rol)) {
    throw noEsTuyo('Con tu puesto no puedes cambiarle nada a esa persona.');
  }
  if ((await lasDeMorphiq(ctx)).has(persona.id)) throw noEsTuyo('Esa cuenta sólo la cambia su titular.');
}

/** Lo que tenga abierto en cualquier aparato deja de servir: al volver a entrar ya es lo nuevo. `menos`: la sesión que sigue. */
export async function cerrarLoSuyo({ tx, ambito, ahora }: Contexto, id: string, menos: string | null = null): Promise<void> {
  await repoSesion.revocarLasDe(tx, ambito.organizacionId, id, ahora, menos);
  // En la demostración, también del otro negocio.
  await repoPareja.tambienAlla(tx, ambito.organizacionId, id, ahora);
}
