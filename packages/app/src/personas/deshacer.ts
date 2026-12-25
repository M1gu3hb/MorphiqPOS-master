import { CODIGOS_ERROR, ErrorDominio, ROLES } from '@morphiqpos/contracts';
import { repoPersonas } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { apartarEquipo, cerrarLoSuyo, exigirQuePueda, type Empleado } from './equipo.ts';
import { sacarDelEquipo } from './irse.ts';

/**
 * Deshacer el último cambio del equipo, uno solo: el de quien mira, si nadie cambió nada después y no ha pasado una hora. Lo que
 * llevó PIN no se deshace de un toque: sería la forma de saltárselo. Un PIN cambiado tampoco: el de antes ya no existe.
 */
const HORA_MS = 60 * 60 * 1000;

type Deshacer = (ctx: Contexto, persona: Empleado, payload: unknown) => Promise<unknown>;

const cambiarle = (ctx: Contexto, { id }: Empleado, cambio: Parameters<typeof repoPersonas.cambiarEmpleo>[3]) =>
  repoPersonas.cambiarEmpleo(ctx.tx, ctx.ambito.organizacionId, id, cambio);

const COMO: Readonly<Record<string, Deshacer>> = {
  'persona.anadir': async (ctx, persona) => {
    const yaEntro = await repoPersonas.yaEntro(ctx.tx, ctx.ambito.organizacionId, persona.id);
    await sacarDelEquipo(ctx, persona, !yaEntro);
  },
  'persona.nombrar': (ctx, { personaId }, payload) => {
    const { antes } = z.object({ antes: z.string() }).parse(payload);
    return repoPersonas.ponerNombre(ctx.tx, ctx.ambito.organizacionId, personaId, antes);
  },
  'persona.cambiar_puesto': async (ctx, persona, payload) => {
    const { antes } = z.object({ antes: z.enum(ROLES) }).parse(payload);
    await cambiarle(ctx, persona, { rol: antes });
    await cerrarLoSuyo(ctx, persona.id);
  },
  'persona.dar_de_baja': async (ctx, persona, payload) => {
    const { mesas } = z.object({ mesas: z.array(z.string()) }).parse(payload);
    await cambiarle(ctx, persona, { activo: true });
    await repoPersonas.regresarSusMesas(ctx.tx, ctx.ambito.organizacionId, persona.id, mesas);
  },
  'persona.regresar': (ctx, persona) => sacarDelEquipo(ctx, persona),
};

/** Lo que cuenta como «el último cambio». */
const CAMBIOS = [...Object.keys(COMO), 'persona.dar_pin', 'persona.deshacer'];

export async function elQueSeDeshace({ tx, ambito, ahora }: Contexto): Promise<repoPersonas.CambioAnotado | null> {
  const desde = new Date(ahora.getTime() - HORA_MS);
  const ultimo = await repoPersonas.ultimoCambio(tx, ambito.organizacionId, CAMBIOS, desde);
  if (ultimo === null || !(ultimo.accion in COMO) || ultimo.identidadId !== ambito.identidadId) return null;
  const llevoPin = z.object({ autoriza: z.unknown() }).safeParse(ultimo.payload);
  return llevoPin.success && llevoPin.data.autoriza !== undefined ? null : ultimo;
}

export const deshacerPersona = definirComando({
  nombre: 'persona.deshacer',
  entidad: 'empleo',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada: z.object({ cambio: z.string().regex(/^\d{1,19}$/) }),
  ejecutar: async (ctx: Contexto, { cambio }): Promise<null> => {
    const equipo = await apartarEquipo(ctx);
    const ultimo = await elQueSeDeshace(ctx);
    const persona = equipo.find(({ id }) => id === ultimo?.personaId);
    if (ultimo?.id !== cambio || persona === undefined) {
      throw new ErrorDominio(CODIGOS_ERROR.CAMBIO_QUE_NO_SE_DESHACE, 'Ese cambio ya no se puede deshacer.');
    }
    await exigirQuePueda(ctx, persona, null);
    await COMO[ultimo.accion]?.(ctx, persona, ultimo.payload);
    ctx.auditar({ entidadId: persona.id, payload: { nombre: persona.nombre, que: ultimo.accion, cambio } });
    return null;
  },
});
