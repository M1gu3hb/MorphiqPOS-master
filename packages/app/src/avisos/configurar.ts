import {
  ROLES,
  type Aviso,
  type AvisosDelNegocio,
  type ReglaDeAviso,
  type VozDelNegocio,
} from '@morphiqpos/contracts';
import { repoAjustes } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { Rechazo } from '../fallos.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { comoAjuste, partesDistintas, sinHuecos } from '../por-partes.ts';
import {
  avisosGuardados,
  CLAVE_AVISOS,
  dicenAlgoDeLaVoz,
  REGLAS_DE_AVISO,
  sonidosSueltos,
  vozEntrada,
} from './ajustes-guardados.ts';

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
/** De cada regla, lo que venga: quién se entera, o en cuánto sube. */
const reglasEntrada = z.strictObject({
  llama: llama.partial(),
  cuenta: cuenta.partial(),
  lista: lista.partial(),
  comanda: comanda.partial(),
  acaba: acaba.partial(),
  corte: corte.partial(),
});
type CambioDeRegla = { a?: ReglaDeAviso['a'] | undefined; sube?: number | undefined };
type CambioDeReglas = { readonly [aviso in Aviso]?: CambioDeRegla | undefined };
const algo = (cambio: object) => Object.keys(cambio).length > 0;
const DI_ALGO = 'Di qué cambia.';

function conReglas(hay: AvisosDelNegocio['reglas'], cambio: CambioDeReglas): AvisosDelNegocio['reglas'] {
  const nuevas = (Object.keys(cambio) as Aviso[]).map((aviso) => [
    aviso,
    { ...hay[aviso], ...sinHuecos(cambio[aviso] ?? {}) },
  ]);
  return { ...hay, ...Object.fromEntries(nuevas) };
}

function conSonidos(hay: VozDelNegocio['aMano'], pon: Readonly<Record<string, string | null>>) {
  const quedan = Object.entries({ ...hay, ...pon }).filter((uno): uno is [string, string] => uno[1] !== null);
  const lista = vozEntrada.shape.aMano.safeParse(Object.fromEntries(quedan));
  if (!lista.success) throw new Rechazo('ENTRADA_INVALIDA', null);
  return lista.data;
}

/**
 * Cambia lo que venga y deja lo demás: así dos personas cambian a la vez dos sonidos, o a quién se avisa y en cuánto sube,
 * y quedan los dos. `aMano` es la lista entera, para subir la que ya tenía un aparato.
 */
export const fijarAvisos = definirComando({
  nombre: 'avisos.fijar_ajustes',
  entidad: 'configuracion',
  escribe: true,
  roles: ROLES.filter(esDeGerencia),
  entrada: z.strictObject({
    reglas: reglasEntrada.partial().refine(algo, DI_ALGO).optional(),
    voz: vozEntrada.partial().extend({ pon: sonidosSueltos.optional() }).refine(algo, DI_ALGO).optional(),
    /** Un aparato sube la voz que ya tenía. Si alguien del negocio ya eligió, vale aquélla. */
    soloSiNadieEligio: z.literal(true).optional(),
  }),
  ejecutar: async (ctx: Contexto, pedido): Promise<AvisosDelNegocio> => {
    const { tx, ambito } = ctx;
    const { organizacionId } = ambito;
    // Los aparta: dos personas cambiándolos a la vez van en fila.
    const valores = await repoAjustes.apartarValores(tx, organizacionId);
    const antes = avisosGuardados(valores);
    const suVoz = pedido.soloSiNadieEligio && antes.vozElegida ? undefined : pedido.voz;
    const { pon = {}, ...voz } = sinHuecos(suVoz ?? {});
    const eligen = voz.familia !== undefined || voz.aMano !== undefined || algo(pon);
    const queda: AvisosDelNegocio = {
      reglas: conReglas(antes.reglas, pedido.reglas ?? {}),
      voz: { ...antes.voz, ...voz, aMano: conSonidos(voz.aMano ?? antes.voz.aMano, pon) },
      vozElegida: antes.vozElegida || eligen,
    };
    const { portal } = queda.voz;
    const suya = queda.vozElegida ? queda.voz : { portal };
    await repoAjustes.guardarAjustes(tx, organizacionId, {
      [CLAVE_AVISOS]: comoAjuste({
        reglas: queda.reglas,
        ...((queda.vozElegida || voz.portal !== undefined || dicenAlgoDeLaVoz(valores)) && { voz: suya }),
      }),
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
