import { CODIGOS_ERROR, ErrorDominio, type PinDado } from '@morphiqpos/contracts';
import { repoPareja, repoPersonas, type Transaccion } from '@morphiqpos/data';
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
      const pin = suya.identidadId === null ? null : await leerlo(ctx.tx, pines, ctx.ambito.organizacionId, suya.identidadId);
      if (pin === null) {
        throw new ErrorDominio(CODIGOS_ERROR.PIN_QUE_NO_SE_VE, 'Ése no se puede ver. Dale otro.');
      }
      ctx.auditar({ entidadId: suya.id, payload: { nombre: suya.nombre } });
      return { id: suya.id, pin };
    },
  });

/** En la demostración, el PIN de alguien puede estar guardado con la misma persona del otro negocio. */
async function leerlo(tx: Transaccion, pines: Pines, organizacionId: string, identidadId: string): Promise<string | null> {
  const suya = await repoPersonas.copiaDelPin(tx, identidadId);
  if (suya !== undefined) return suya === null ? null : pines.descifrar(suya, identidadId);
  const alla = await repoPareja.laMismaAlla(tx, organizacionId, identidadId);
  const copia = alla && (await repoPersonas.copiaDelPin(tx, alla.identidadId));
  return alla !== null && typeof copia === 'string' ? pines.descifrar(copia, alla.identidadId) : null;
}
