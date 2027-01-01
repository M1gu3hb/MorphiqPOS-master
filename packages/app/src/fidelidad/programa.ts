import {
  CODIGOS_ERROR,
  ErrorDominio,
  QUIEN_CANJEA,
  type CambiaLoJuntado,
  type ProgramaDeTarjeta,
  type ProgramaGuardado,
  type TarjetaEnServicio,
} from '@morphiqpos/contracts';
import { repoFidelidad, repoFidelidadEnNumeros, type Transaccion } from '@morphiqpos/data';
import { loQueCambia, type Programa } from '@morphiqpos/domain/fidelidad';
import { z } from 'zod';

import { idsEntrada } from '../carta/entradas.ts';
import { definirComando } from '../definicion.ts';
import { Rechazo } from '../fallos.ts';
import type { Ruta } from '../http/puerta.ts';
import { rutaDeComando } from '../http/ruta.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { DE_LA_DIRECCION, DEL_PISO } from '../mesas/roles.ts';
import { leerCara } from './cara.ts';

/** Las reglas de la tarjeta. Mientras el negocio no las guarde encendidas, no hay tarjeta. */

const entero = (menos: number, mas: number) => z.number().int().min(menos).max(mas);
const CINCO_MIL_PESOS = 500_000;

const premiosEntrada = (hasta: number) =>
  z
    .array(
      z.strictObject({
        id: z.string().regex(/^[\w-]{1,40}$/),
        // Sin lo que no se ve: con una marca de dirección el nombre se lee al revés.
        nombre: z.string().trim().min(1).max(40).regex(/^[^\p{C}<>]*$/u),
        en: entero(1, hasta),
        costo: entero(0, CINCO_MIL_PESOS),
      }),
    )
    .min(1)
    .max(5)
    .readonly()
    .refine((premios) => new Set(premios.map((uno) => uno.id)).size === premios.length)
    .refine((premios) => premios.every((uno, lugar) => lugar === 0 || (premios[lugar - 1]?.en ?? 0) <= uno.en));

export const programaEntrada = z.strictObject({
  encendido: z.boolean(),
  como: z.enum(['visitas', 'puntos']),
  visitas: z
    .strictObject({ cuantas: entero(3, 20), minimo: entero(0, CINCO_MIL_PESOS), premios: premiosEntrada(20) })
    // El último llena la tarjeta, y en una visita se gana uno solo.
    .refine(({ cuantas, premios }) => premios.at(-1)?.en === cuantas)
    .refine(({ premios }) => new Set(premios.map((uno) => uno.en)).size === premios.length),
  puntos: z.strictObject({ porCada: entero(1_000, 100_000), da: entero(1, 1_000), premios: premiosEntrada(5_000) }),
  fuera: idsEntrada(200).readonly(),
  conDescuento: z.boolean(),
  paraLlevar: z.boolean(),
  caduca: z.literal([3, 6, 12, 24]).nullable(),
  canjea: z.enum(QUIEN_CANJEA),
  enCobrar: z.boolean(),
  topes: z.strictObject({ porDia: entero(1, 5) }),
  guardaDias: z.literal([180, 365, 730]),
}) satisfies z.ZodType<ProgramaDeTarjeta>;

const cafe = { id: 'cafe', nombre: 'Café de olla', costo: 1_400 };
const postre = { id: 'postre', nombre: 'Postre de la casa', costo: 3_600 };

export const DE_FABRICA: ProgramaDeTarjeta = {
  encendido: false,
  como: 'visitas',
  visitas: { cuantas: 8, minimo: 0, premios: [{ ...cafe, en: 4 }, { ...postre, en: 8 }] },
  puntos: { porCada: 10_000, da: 10, premios: [{ ...cafe, en: 80 }, { ...postre, en: 150 }] },
  fuera: [],
  conDescuento: true,
  paraLlevar: true,
  caduca: 12,
  canjea: 'piso',
  enCobrar: false,
  topes: { porDia: 1 },
  guardaDias: 365,
};

/** Uno guardado que no se entiende vale como de fábrica: apagado. */
export async function leerPrograma(
  tx: Transaccion,
  organizacionId: string,
): Promise<{ readonly programa: Programa; readonly guardado: ProgramaGuardado }> {
  const fila = await repoFidelidad.leerPrograma(tx, organizacionId);
  const programa = programaEntrada.safeParse(fila?.programa).data ?? DE_FABRICA;
  return {
    programa: {
      ...programa,
      caducaDesde: fila?.caducaDesde?.getTime() ?? null,
      guardaDesde: fila?.guardaDesde?.getTime() ?? null,
    },
    guardado: { programa, version: fila?.version ?? 0 },
  };
}

export const verPrograma = definirComando({
  nombre: 'fidelidad.programa',
  entidad: 'programa_de_tarjeta',
  escribe: false,
  roles: DE_GERENCIA,
  entrada: z.object({}),
  ejecutar: async ({ tx, ambito }: Contexto): Promise<ProgramaGuardado> =>
    (await leerPrograma(tx, ambito.organizacionId)).guardado,
});

export const verEnServicio = (secretoDeClientes: string | null) =>
  definirComando({
    nombre: 'fidelidad.en_servicio',
    entidad: 'programa_de_tarjeta',
    escribe: false,
    roles: DEL_PISO,
    entrada: z.object({}),
    ejecutar: async ({ tx, ambito }: Contexto): Promise<TarjetaEnServicio> => {
      const { programa } = await leerPrograma(tx, ambito.organizacionId);
      const { encendido, enCobrar, como, canjea, visitas } = programa;
      const { cara } = await leerCara(tx, ambito.organizacionId);
      return {
        encendido, enCobrar, como, canjea, cuantas: visitas.cuantas, cara, enlaces: encendido && secretoDeClientes !== null,
      };
    },
  });

export const rutaEnServicio: Ruta = (llamada) =>
  rutaDeComando(verEnServicio(llamada.entorno.secretoDeClientes))(llamada);

const clientes = (cuantos: number) => (cuantos === 1 ? '1 cliente' : `${cuantos} clientes`);
function aCuantos(ganan: number, seAlejan: number): string {
  const premio = ganan > 0 && `${clientes(ganan)} ${ganan === 1 ? 'gana' : 'ganan'} un premio en la próxima visita`;
  const lejos = seAlejan > 0 && `a ${clientes(seAlejan)} ${seAlejan === 1 ? 'le' : 'les'} queda más lejos ${premio ? 'el suyo' : 'su premio'}`;
  return `Con este cambio, ${[premio, lejos].filter(Boolean).join(' y ')}.`;
}

/** Quien guarda sabe a cuántos les cambia lo que ya juntaron. */
async function exigirEnterado(
  { tx, ambito, ahora }: Contexto,
  antes: Programa,
  programa: ProgramaDeTarjeta,
): Promise<void> {
  const guardadas = await repoFidelidadEnNumeros.conSaldo(tx, ambito.organizacionId, antes.como);
  const empezadas = guardadas.map(({ saldo, ultima }) => ({ saldo, ultima: ultima.getTime() }));
  const { ganan, seAlejan } = loQueCambia(antes, programa, empezadas, ahora.getTime());
  if (ganan + seAlejan === 0) return;
  const detalles: CambiaLoJuntado = { porque: 'cambia-lo-juntado', ganan, seAlejan };
  throw new ErrorDominio(
    CODIGOS_ERROR.FIDELIDAD,
    aCuantos(ganan, seAlejan),
    { ...detalles },
  );
}

/**
 * Cambiar las reglas no toca lo ya ganado. Si cambia la caducidad, o se guardan los datos menos días, a nadie se le vence
 * ni se le olvida antes de 30 días. `enterado`: ya vio a cuántos les cambia lo que juntaron.
 */
export const guardarPrograma = definirComando({
  nombre: 'fidelidad.guardar',
  entidad: 'programa_de_tarjeta',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada: z.object({
    programa: programaEntrada,
    version: z.number().int().min(0),
    enterado: z.boolean().optional(),
  }),
  ejecutar: async (ctx: Contexto, { programa, version, enterado = false }): Promise<ProgramaGuardado> => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId, empleoId } = ambito;
    const { programa: antes } = await leerPrograma(tx, organizacionId);
    if (!enterado) await exigirEnterado(ctx, antes, programa);
    const desde = (cambia: boolean, suyo: number | null) => (cambia ? ahora : suyo === null ? null : new Date(suyo));
    const queda = await repoFidelidad.guardarPrograma(tx, organizacionId, {
      programa,
      caducaDesde: desde(programa.caduca !== antes.caduca, antes.caducaDesde),
      guardaDesde: desde(programa.guardaDias < antes.guardaDias, antes.guardaDesde),
      version,
      empleadoId: empleoId,
      ahora,
    });
    if (queda === null) {
      throw new Rechazo('CONFLICTO_ESTADO', 'conflicto', {
        codigo: 'CONFLICTO_ESTADO',
        mensaje: 'Alguien más cambió las reglas de la tarjeta. Míralas antes de guardar las tuyas.',
      });
    }
    ctx.auditar({ entidadId: organizacionId, payload: { version: queda } });
    return { programa, version: queda };
  },
});
