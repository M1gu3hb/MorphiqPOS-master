import { esRol, type PersonaDelEquipo, type PersonasDelNegocio, type Rol } from '@morphiqpos/contracts';
import { repoPersonas } from '@morphiqpos/data';
import { puedeCambiarA, puestosQueDa } from '@morphiqpos/domain';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { elQueSeDeshace } from './deshacer.ts';
import { lasDeMorphiq, seFue } from './equipo.ts';
import type { Pines } from './pines.ts';

/** El equipo de todo el negocio, con quien ya no está. Sin ningún PIN. */
export const verPersonas = (pines: Pines) =>
  definirComando({
    nombre: 'persona.ver_todas',
    entidad: 'empleo',
    escribe: false,
    roles: DE_LA_DIRECCION,
    entrada: z.object({}),
    ejecutar: async (ctx: Contexto): Promise<PersonasDelNegocio> => {
      const { tx, ambito } = ctx;
      const leidas = await repoPersonas.leerEquipo(tx, ambito.organizacionId);
      const deMorphiq = await lasDeMorphiq(ctx);
      const seCambia = (id: string, puesto: Rol) =>
        id === ambito.empleoId || (puedeCambiarA(ambito.rol, puesto) && !deMorphiq.has(id));
      const todas = leidas.flatMap((una) => {
        const { id, nombre, rol: puesto, conPin, ultima } = una;
        if (!esRol(puesto)) return [];
        const persona: PersonaDelEquipo = {
          id,
          nombre,
          puesto,
          conPin,
          ultima: ultima?.toISOString() ?? null,
          esYo: id === ambito.empleoId,
          seCambia: seCambia(id, puesto),
        };
        return [{ ...una, persona }];
      });
      const cambio = await elQueSeDeshace(ctx);
      return {
        personas: todas.filter(({ activo }) => activo).map(({ persona }) => persona),
        yaNoEstan: todas
          .filter((una) => seFue(todas, una))
          .map(({ persona: { id, nombre, puesto, seCambia: se } }) => ({ id, nombre, puesto, seCambia: se })),
        doy: puestosQueDa(ambito.rol),
        veoPin: pines.seVen,
        seDeshace: cambio?.id ?? null,
      };
    },
  });
