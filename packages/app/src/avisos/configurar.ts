import { ROLES, type Aviso, type AvisosDelNegocio, type VozDelNegocio } from '@morphiqpos/contracts';
import { repoAjustes } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { comoAjuste, partesDistintas, sinHuecos } from '../por-partes.ts';
import { avisosGuardados, CLAVE_AVISOS, REGLAS_DE_AVISO, vozEntrada } from './ajustes-guardados.ts';

/** «Avisos y sonido» en la configuración: de qué se avisa, a quién, y con qué suena. */

/** Los leen todos: cada aparato tiene que saber qué le toca y cómo suena. */
export const verAvisos = definirComando({
  nombre: 'avisos.ver_ajustes',
  entidad: 'configuracion',
  escribe: false,
  roles: ROLES,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: Contexto): Promise<AvisosDelNegocio> =>
    avisosGuardados(await repoAjustes.verValores(tx, ambito.organizacionId)),
});

const { llama, cuenta, lista, comanda, acaba, corte } = REGLAS_DE_AVISO;
const algo = (cambio: object) => Object.keys(cambio).length > 0;
const DI_ALGO = 'Di qué cambia.';

/**
 * Cambia lo que venga y deja lo demás. La lista de sonidos a mano llega entera, y gana la última: se eligen muchos de
 * corrido. No se cruza con quien cambia otra parte.
 */
export const fijarAvisos = definirComando({
  nombre: 'avisos.fijar_ajustes',
  entidad: 'configuracion',
  escribe: true,
  roles: ROLES.filter(esDeGerencia),
  entrada: z.strictObject({
    reglas: z.strictObject({ llama, cuenta, lista, comanda, acaba, corte }).partial().refine(algo, DI_ALGO).optional(),
    voz: vozEntrada.partial().refine(algo, DI_ALGO).optional(),
    /** Un aparato sube la voz que ya tenía. Si alguien del negocio ya eligió, vale aquélla. */
    soloSiNadieEligio: z.literal(true).optional(),
  }),
  ejecutar: async (ctx: Contexto, pedido): Promise<AvisosDelNegocio> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    // Los aparta: dos personas cambiándolos a la vez van en fila.
    const antes = avisosGuardados(await repoAjustes.apartarValores(tx, organizacionId));
    const suVoz = pedido.soloSiNadieEligio && antes.vozElegida ? undefined : pedido.voz;
    const voz = suVoz && sinHuecos(suVoz);
    const reglas = sinHuecos(pedido.reglas ?? {});
    const queda: AvisosDelNegocio = {
      reglas: { ...antes.reglas, ...reglas },
      voz: { ...antes.voz, ...voz },
      vozElegida: antes.vozElegida || voz !== undefined,
    };
    await repoAjustes.guardarAjustes(tx, organizacionId, {
      [CLAVE_AVISOS]: comoAjuste({ reglas: queda.reglas, ...(queda.vozElegida && { voz: queda.voz }) }),
    });
    ctx.auditar({ entidadId: organizacionId, payload: loQueCambio(antes, queda) });
    return queda;
  },
});

/** Sólo lo distinto: la lista de sonidos entera, sesenta veces seguidas, no diría nada. */
function loQueCambio(antes: AvisosDelNegocio, queda: AvisosDelNegocio) {
  const reglas = (partesDistintas(antes.reglas, queda.reglas) as readonly Aviso[]).map((aviso) => ({
    aviso,
    antes: antes.reglas[aviso],
    despues: queda.reglas[aviso],
  }));
  const suelta = (cual: Exclude<keyof VozDelNegocio, 'aMano'>) =>
    antes.voz[cual] === queda.voz[cual] ? null : { antes: antes.voz[cual], despues: queda.voz[cual] };
  const momentos = new Set([...Object.keys(antes.voz.aMano), ...Object.keys(queda.voz.aMano)]);
  const sonidos = [...momentos].flatMap((momento) => {
    const [era, es] = [antes.voz.aMano[momento] ?? null, queda.voz.aMano[momento] ?? null];
    return era === es ? [] : [{ momento, antes: era, despues: es }];
  });
  return { reglas, familia: suelta('familia'), portal: suelta('portal'), sonidos };
}
