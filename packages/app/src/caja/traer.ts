import { CODIGOS_ERROR, ErrorDominio } from '@morphiqpos/contracts';
import { repoCajas } from '@morphiqpos/data';
import { conPinDeGerencia } from '@morphiqpos/domain';
import { exigirCajaAbierta } from '@morphiqpos/domain/caja';
import { diaDeTrabajo } from '@morphiqpos/domain/tiempo';
import { z } from 'zod';

import { leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { id } from '../entradas.ts';
import { exigirPermiso } from '../identidad/gerencia.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DEL_PISO } from '../mesas/roles.ts';
import { siCabeOtraCaja } from './abrir.ts';
import { comoCajaDelTurno, exigirCaja } from './elegir.ts';
import { cajasEnPantalla } from './ver.ts';

/**
 * Pasar una caja abierta de un aparato a otro, y devolverla. Es la misma caja, con su dinero, su nombre y
 * su turno: el corte sigue siendo de quien la abrió.
 */

const COMUN = {
  entidad: 'sesion_caja',
  escribe: true,
  roles: DEL_PISO,
  pideGerencia: true,
  sucursal: { cajaId: 'sesiones_caja' },
} as const;

/** La caja, ya apartada, y el aparato desde donde se pide. */
async function cajaPorPasar(ctx: Contexto, cajaId: string) {
  const { tx, ambito } = ctx;
  const { organizacionId, terminalId, rol } = ambito;
  exigirPermiso(ctx, conPinDeGerencia(rol));
  if (terminalId === null) {
    throw new ErrorDominio(
      CODIGOS_ERROR.VENTA_SIN_TERMINAL,
      'Hazlo desde el aparato donde se usa la caja.',
    );
  }
  // Espera a los cobros que ya empezaron en ella, y a quien la esté trayendo o cortando.
  await repoCajas.apartarCajas(tx, organizacionId, [cajaId], 'mover');
  const caja = exigirCaja(await repoCajas.leerCaja(tx, organizacionId, cajaId));
  exigirCajaAbierta(comoCajaDelTurno(caja));
  return { caja, terminalId };
}

async function pasar(
  ctx: Contexto,
  caja: repoCajas.CajaGuardada,
  terminalId: string,
  vieneDeId: string | null,
): Promise<void> {
  const { tx, ahora } = ctx;
  const { organizacionId } = ctx.ambito;
  const dia = diaDeTrabajo(caja.abiertaEn, await leerAjustes(tx, organizacionId, ahora));
  await siCabeOtraCaja(ctx, terminalId, () =>
    repoCajas.cambiarDeAparato(tx, organizacionId, caja.id, { terminalId, vieneDeId, dia }),
  );
}

const yaSeMovio = ({ aparato }: repoCajas.CajaGuardada) =>
  new ErrorDominio(
    CODIGOS_ERROR.TRANSICION_INVALIDA,
    `Esa caja acaba de cambiar de aparato: ahora está en ${aparato}.`,
  );

export const traerCaja = definirComando({
  ...COMUN,
  nombre: 'caja.traer',
  entrada: z.object({
    cajaId: id,
    /** Dónde la vio quien la pide. Si ya no está ahí, alguien más la tomó y no se le quita. */
    aparatoId: id,
  }),
  ejecutar: async (ctx: Contexto, { cajaId, aparatoId }) => {
    const { caja, terminalId } = await cajaPorPasar(ctx, cajaId);
    const yaEstaba = caja.terminalId === terminalId;
    if (!yaEstaba) {
      if (caja.terminalId !== aparatoId) throw yaSeMovio(caja);
      await pasar(ctx, caja, terminalId, aparatoId);
    }
    ctx.auditar({
      entidadId: cajaId,
      payload: { yaEstaba, deAparatoId: caja.terminalId, aAparatoId: terminalId, turnoDe: caja.abrioId },
    });
    return cajasEnPantalla(ctx);
  },
});

/**
 * Deshace `traer`: la regresa al aparato de donde salió, que es el que guardó la base. Sólo mientras siga
 * en éste, y si allá no abrieron otra.
 */
export const devolverCaja = definirComando({
  ...COMUN,
  nombre: 'caja.devolver',
  entrada: z.object({ cajaId: id }),
  ejecutar: async (ctx: Contexto, { cajaId }) => {
    const { caja, terminalId } = await cajaPorPasar(ctx, cajaId);
    if (caja.terminalId !== terminalId) throw yaSeMovio(caja);
    if (caja.vieneDeId === null) {
      throw new ErrorDominio(
        CODIGOS_ERROR.TRANSICION_INVALIDA,
        'Esa caja no se trajo de otro aparato.',
      );
    }
    await pasar(ctx, caja, caja.vieneDeId, null);
    ctx.auditar({
      entidadId: cajaId,
      payload: { deAparatoId: terminalId, aAparatoId: caja.vieneDeId, turnoDe: caja.abrioId },
    });
    return cajasEnPantalla(ctx);
  },
});
