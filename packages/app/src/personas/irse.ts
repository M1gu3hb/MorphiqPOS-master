import { CODIGOS_ERROR, ErrorDominio, type PinDado } from '@morphiqpos/contracts';
import { repoPersonas } from '@morphiqpos/data';
import { pideSuPin } from '@morphiqpos/domain';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirSuPin } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { sinElPin } from './cambiar.ts';
import { apartarEquipo, cerrarLoSuyo, exigirOtroNombre, exigirQuePueda, laPersona, type Empleado } from './equipo.ts';
import { ponerPin, type Pines } from './pines.ts';

/** Darse de baja y regresar. Nada se borra: lo que hizo sigue con su nombre. */

/** Deja de entrar en ese momento. Contesta las mesas que atendía y quedaron para quien las tome. */
export async function sacarDelEquipo(ctx: Contexto, persona: Empleado, nuncaEmpezo = false): Promise<readonly string[]> {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  const caja = await repoPersonas.cajaAbiertaDe(tx, organizacionId, persona.id);
  if (caja !== null) {
    throw new ErrorDominio(
      CODIGOS_ERROR.PERSONA_CON_CAJA_ABIERTA,
      `Primero hay que hacer el corte de su caja, ${caja}.`,
      { caja },
    );
  }
  await repoPersonas.cambiarEmpleo(tx, organizacionId, persona.id, { activo: false, nuncaEmpezo });
  await cerrarLoSuyo(ctx, persona.id);
  return repoPersonas.soltarSusMesas(tx, organizacionId, persona.id);
}

/** A quien manda, con su PIN: igual que cambiarle el puesto. */
export const bajaDePersona = definirComando({
  nombre: 'persona.dar_de_baja',
  entidad: 'empleo',
  escribe: true,
  roles: DE_LA_DIRECCION,
  pideGerencia: 'el_suyo',
  entrada: z.object({ persona: id }),
  ejecutar: async (ctx: Contexto, { persona }): Promise<{ readonly mesas: number }> => {
    const suya = laPersona(await apartarEquipo(ctx), persona);
    await exigirQuePueda(ctx, suya, 'No te puedes dar de baja.');
    if (pideSuPin(suya.rol)) exigirSuPin(ctx);
    const mesas = await sacarDelEquipo(ctx, suya);
    ctx.auditar({ entidadId: suya.id, payload: { nombre: suya.nombre, puesto: suya.rol, mesas } });
    return { mesas: mesas.length };
  },
});

/** Con el puesto que tenía y un PIN nuevo: el de antes ya lo pudo ver alguien más. */
export const regresarPersona = (pines: Pines) =>
  definirComando({
    nombre: 'persona.regresar',
    entidad: 'empleo',
    escribe: true,
    roles: DE_LA_DIRECCION,
    pideGerencia: 'el_suyo',
    entrada: z.object({ persona: id }),
    seGuarda: sinElPin<PinDado>,
    ejecutar: async (ctx: Contexto, { persona }): Promise<PinDado> => {
      const { tx, ambito, ahora } = ctx;
      const { organizacionId } = ambito;
      const equipo = await apartarEquipo(ctx);
      const suya = laPersona(equipo, persona, true);
      await exigirQuePueda(ctx, suya, null);
      if (pideSuPin(suya.rol)) exigirSuPin(ctx);
      exigirOtroNombre(equipo, suya.nombre, null);
      await repoPersonas.cambiarEmpleo(tx, organizacionId, suya.id, { activo: true });
      const identidadId = suya.identidadId ?? (await repoPersonas.crearIdentidad(tx, suya.personaId));
      const pin = await ponerPin(tx, pines, { organizacionId, identidadId }, ahora);
      await cerrarLoSuyo(ctx, suya.id);
      ctx.auditar({ entidadId: suya.id, payload: { nombre: suya.nombre, puesto: suya.rol } });
      return { id: suya.id, pin };
    },
  });
