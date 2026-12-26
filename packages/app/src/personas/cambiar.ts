import { ROLES, type PinDado } from '@morphiqpos/contracts';
import { repoPersonas } from '@morphiqpos/data';
import { pideSuPin, puestosQueDa } from '@morphiqpos/domain';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirSuPin } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import {
  apartarEquipo,
  cerrarLoSuyo,
  exigirOtroNombre,
  exigirQuePueda,
  laPersona,
  noEsTuyo,
  nombreEntrada,
  type Empleado,
} from './equipo.ts';
import { ponerPin, type Pines } from './pines.ts';

/** Añadir a alguien, su nombre, su puesto y su PIN. Las que dan un PIN se arman con `Pines` en cada petición. */

const puesto = z.enum(ROLES);
/** Un reintento contesta sin él: el PIN se enseña una vez y no se guarda en ningún lado que se pueda leer. */
export const sinElPin = <S extends PinDado>(salida: S): S => ({ ...salida, pin: null });

function exigirQueLoDe({ ambito }: Contexto, cual: Empleado['rol']): void {
  if (!puestosQueDa(ambito.rol).includes(cual)) throw noEsTuyo('Ese puesto no lo puedes dar.');
}

export const anadirPersona = (pines: Pines) =>
  definirComando({
    nombre: 'persona.anadir',
    entidad: 'empleo',
    escribe: true,
    roles: DE_LA_DIRECCION,
    pideGerencia: 'el_suyo',
    entrada: z.object({ nombre: nombreEntrada, puesto }),
    seGuarda: sinElPin<PinDado>,
    ejecutar: async (ctx: Contexto, { nombre, puesto: suPuesto }): Promise<PinDado> => {
      const { tx, ambito, ahora } = ctx;
      const { organizacionId, sucursalId } = ambito;
      const equipo = await apartarEquipo(ctx);
      exigirQueLoDe(ctx, suPuesto);
      if (pideSuPin(suPuesto)) exigirSuPin(ctx);
      exigirOtroNombre(equipo, nombre, null);
      const nueva = await repoPersonas.crear(tx, organizacionId, { nombre, rol: suPuesto, sucursalId });
      const pin = await ponerPin(tx, pines, { organizacionId, identidadId: nueva.identidadId }, ahora);
      ctx.auditar({ entidadId: nueva.id, payload: { nombre, puesto: suPuesto } });
      return { id: nueva.id, pin };
    },
  });

export const ponerNombre = definirComando({
  nombre: 'persona.nombrar',
  entidad: 'empleo',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada: z.object({ persona: id, nombre: nombreEntrada }),
  ejecutar: async (ctx: Contexto, { persona, nombre }): Promise<null> => {
    const equipo = await apartarEquipo(ctx);
    const suya = laPersona(equipo, persona);
    await exigirQuePueda(ctx, suya, null);
    exigirOtroNombre(equipo, nombre, suya.id);
    await repoPersonas.ponerNombre(ctx.tx, ctx.ambito.organizacionId, suya.personaId, nombre);
    ctx.auditar({ entidadId: suya.id, payload: { antes: suya.nombre, nombre } });
    return null;
  },
});

export const ponerPuesto = definirComando({
  nombre: 'persona.cambiar_puesto',
  entidad: 'empleo',
  escribe: true,
  roles: DE_LA_DIRECCION,
  pideGerencia: 'el_suyo',
  entrada: z.object({ persona: id, puesto }),
  ejecutar: async (ctx: Contexto, { persona, puesto: nuevo }): Promise<null> => {
    const suya = laPersona(await apartarEquipo(ctx), persona);
    await exigirQuePueda(ctx, suya, 'Tu propio puesto no lo puedes cambiar.');
    exigirQueLoDe(ctx, nuevo);
    if (pideSuPin(suya.rol, nuevo)) exigirSuPin(ctx);
    if (suya.rol !== nuevo) {
      await repoPersonas.cambiarEmpleo(ctx.tx, ctx.ambito.organizacionId, suya.id, { rol: nuevo });
      await cerrarLoSuyo(ctx, suya.id);
    }
    ctx.auditar({ entidadId: suya.id, payload: { nombre: suya.nombre, antes: suya.rol, puesto: nuevo } });
    return null;
  },
});

/** `desde`: la sesión con la que se pide. */
export const darPin = (pines: Pines, desde: string | null) =>
  definirComando({
    nombre: 'persona.dar_pin',
    entidad: 'empleo',
    escribe: true,
    roles: DE_LA_DIRECCION,
    pideGerencia: 'el_suyo',
    entrada: z.object({ persona: id }),
    seGuarda: sinElPin<PinDado>,
    ejecutar: async (ctx: Contexto, { persona }): Promise<PinDado> => {
      const { tx, ambito, ahora } = ctx;
      const { organizacionId } = ambito;
      const suya = laPersona(await apartarEquipo(ctx), persona);
      await exigirQuePueda(ctx, suya, null);
      if (pideSuPin(suya.rol)) exigirSuPin(ctx);
      const identidadId = suya.identidadId ?? (await repoPersonas.crearIdentidad(tx, suya.personaId));
      const pin = await ponerPin(tx, pines, { organizacionId, identidadId }, ahora);
      // Quien cambia el suyo sigue donde está; en sus otros aparatos se le cierra, como a cualquiera.
      await cerrarLoSuyo(ctx, suya.id, desde);
      ctx.auditar({ entidadId: suya.id, payload: { nombre: suya.nombre, loEligio: pines.elegido !== null } });
      return { id: suya.id, pin };
    },
  });
