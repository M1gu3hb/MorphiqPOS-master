import { CODIGOS_ERROR, ErrorDominio, type PinDado } from '@morphiqpos/contracts';
import { repoPersonas } from '@morphiqpos/data';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirSuPin } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { sinElPin } from './cambiar.ts';
import { apartarEquipo, exigirQuePueda, laPersona } from './equipo.ts';
import type { Pines } from './pines.ts';

/**
 * Decirle su PIN a quien lo olvidó. Quien es dueño o administración, con el suyo cada vez y sólo el de quien puede cambiar; queda
 * anotado quién vio el de quién.
 */
export const verPin = (pines: Pines) =>
  definirComando({
    nombre: 'persona.ver_pin',
    entidad: 'empleo',
    // Deja rastro: por eso va como lo que escribe.
    escribe: true,
    roles: DE_LA_DIRECCION,
    pideGerencia: 'el_suyo',
    entrada: z.object({ persona: id }),
    seGuarda: sinElPin<PinDado>,
    ejecutar: async (ctx: Contexto, { persona }): Promise<PinDado> => {
      const suya = laPersona(await apartarEquipo(ctx), persona);
      await exigirQuePueda(ctx, suya, null);
      exigirSuPin(ctx);
      const copia = suya.identidadId === null ? null : await repoPersonas.copiaDelPin(ctx.tx, suya.identidadId);
      const pin = copia === null || suya.identidadId === null ? null : pines.descifrar(copia, suya.identidadId);
      if (pin === null) {
        throw new ErrorDominio(CODIGOS_ERROR.PIN_QUE_NO_SE_VE, 'Ése no se puede ver. Dale otro.');
      }
      ctx.auditar({ entidadId: suya.id, payload: { nombre: suya.nombre } });
      return { id: suya.id, pin };
    },
  });
