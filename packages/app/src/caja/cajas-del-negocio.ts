import {
  CODIGOS_ERROR,
  colorDeCaja,
  ErrorDominio,
  nombreDelColor,
  type CajasDelNegocio,
} from '@morphiqpos/contracts';
import { repoAjustes, repoCajas, repoCajasDelNegocio } from '@morphiqpos/data';
import { z } from 'zod';

import { CLAVE_FONDO_FIJO, leerAjustes } from '../ajustes.ts';
import { definirComando } from '../definicion.ts';
import { aNumero, centavosEntrada } from '../entradas.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';

/** Las cajas de la sucursal en la configuración: agregarlas, nombrarlas, ordenarlas y quitarlas. */

type Caja = repoCajasDelNegocio.CajaDelNegocio;

const { LUGARES_DE_CAJA } = repoCajasDelNegocio;
const COMUN = { entidad: 'sucursal', escribe: true, roles: DE_LA_DIRECCION } as const;

const lugar = z.number().int().min(1).max(LUGARES_DE_CAJA);
const nombre = z.string().trim().min(1).max(40);
/** Llega el color y se guarda su nombre. */
const color = z.string().transform((elegido, ctx) => {
  const suNombre = nombreDelColor(elegido);
  if (suNombre !== null) return suNombre;
  ctx.addIssue({ code: 'custom', message: 'Ese color no está en la lista.' });
  return z.NEVER;
});
const enCentavos = (monto: bigint | null) => (monto === null ? null : aNumero(monto));

async function enPantalla(ctx: Contexto, sucursalId: string): Promise<CajasDelNegocio> {
  const { tx, ambito, ahora } = ctx;
  const { organizacionId } = ambito;
  const cajas = await repoCajasDelNegocio.leerCajasDelNegocio(tx, organizacionId, sucursalId);
  const { fondoFijo, reglas } = await leerAjustes(tx, organizacionId, ahora);
  const puesta = (una: Caja) => ({
    lugar: una.lugar,
    nombre: una.nombre,
    color: colorDeCaja(una.color),
    fondoFijoCentavos: enCentavos(una.fondoFijoCentavos),
  });
  return {
    cajas: cajas
      .filter((una) => una.activa)
      .map((una) => ({ ...puesta(una), abierta: una.abierta })),
    quitadas: cajas.filter((una) => !una.activa && una.conocida).map(puesta),
    tope: LUGARES_DE_CAJA,
    fondoFijoCentavos: enCentavos(fondoFijo),
    reglas,
  };
}

/** Aparta la sucursal y lee sus cajas: dos personas cambiándolas, o alguien abriendo una, van en fila. */
async function apartar(ctx: Contexto) {
  const { tx, ambito } = ctx;
  const { organizacionId } = ambito;
  const sucursalId = sucursalDe(ambito);
  await repoCajasDelNegocio.apartarCajasDelNegocio(tx, organizacionId, sucursalId);
  const todas = await repoCajasDelNegocio.leerCajasDelNegocio(tx, organizacionId, sucursalId);
  return { organizacionId, sucursalId, todas, puestas: todas.filter((una) => una.activa) };
}

function exigirPuesta(puestas: readonly Caja[], cual: number): Caja {
  const caja = puestas.find((una) => una.lugar === cual);
  if (caja !== undefined) return caja;
  throw new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_CONFLICTO, 'Esa caja ya se quitó.', { lugar: cual });
}

/** ¿Ya hay una que se llame así? «caja 2» y «CAJA 2» son la misma. */
function yaSeUsa(puestas: readonly Caja[], nombre: string): boolean {
  return puestas.some((una) => una.nombre.localeCompare(nombre, 'es', { sensitivity: 'base' }) === 0);
}

/** En el corte y en el ticket las cajas se distinguen por su nombre. */
function exigirOtroNombre(puestas: readonly Caja[], nuevo: string, menos?: number): void {
  if (!yaSeUsa(puestas.filter((una) => una.lugar !== menos), nuevo)) return;
  throw new ErrorDominio(
    CODIGOS_ERROR.CONFIGURACION_INVALIDA,
    `Ya hay una caja que se llama «${nuevo}».`,
    { nombre: nuevo },
  );
}

/** «Caja 3», o el número que siga si alguna ya se llama así. */
function nombreLibre(puestas: readonly Caja[], desde: number): string {
  const candidatos = Array.from({ length: LUGARES_DE_CAJA + 1 }, (_, i) => `Caja ${String(desde + i)}`);
  const libre = candidatos.find((uno) => !yaSeUsa(puestas, uno));
  return libre ?? `Caja ${String(desde)}`;
}

export const verCajasDelNegocio = definirComando({
  ...COMUN,
  nombre: 'caja.ver_cajas',
  escribe: false,
  entrada: z.object({}),
  ejecutar: (ctx: Contexto) => enPantalla(ctx, sucursalDe(ctx.ambito)),
});

export const agregarCaja = definirComando({
  ...COMUN,
  nombre: 'caja.agregar',
  entrada: z.object({
    nombre: nombre.optional(),
    color: color.optional(),
    /** De una que se quitó: vuelve con su nombre, su color y sus cortes. */
    lugar: lugar.optional(),
  }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CajasDelNegocio> => {
    const { tx } = ctx;
    const { organizacionId, sucursalId, todas, puestas } = await apartar(ctx);
    if (puestas.length >= LUGARES_DE_CAJA) {
      throw new ErrorDominio(
        CODIGOS_ERROR.CONFIGURACION_INVALIDA,
        `En una sucursal caben ${String(LUGARES_DE_CAJA)} cajas.`,
        { tope: LUGARES_DE_CAJA },
      );
    }
    const faltan = todas.filter((una) => !una.activa).sort((a, b) => a.lugar - b.lugar);
    const vuelve = faltan.find((una) => una.lugar === entrada.lugar && una.conocida);
    if (entrada.lugar !== undefined && vuelve === undefined) {
      throw new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_CONFLICTO, 'Esa caja no está quitada.', {
        lugar: entrada.lugar,
      });
    }
    // Un lugar que nunca ha tenido caja, para no revolver sus cortes con los de otra.
    const nueva = vuelve ?? faltan.find((una) => !una.conocida) ?? faltan[0];
    if (nueva === undefined) throw new Error('Cabía otra caja y no hubo lugar.');
    const queda =
      entrada.nombre ?? (vuelve === undefined ? nombreLibre(puestas, nueva.lugar) : vuelve.nombre);
    exigirOtroNombre(puestas, queda);
    if (vuelve === undefined && nueva.conocida) {
      await repoCajasDelNegocio.soltarCortesDelLugar(tx, organizacionId, sucursalId, nueva);
    }
    await repoCajasDelNegocio.guardarCajas(tx, organizacionId, sucursalId, [
      ...puestas.map((una, i) => ({ lugar: una.lugar, orden: i })),
      {
        lugar: nueva.lugar,
        nombre: queda,
        color: entrada.color ?? vuelve?.color ?? null,
        // La que vuelve abre como antes; una nueva no hereda lo de quien estuvo en su lugar.
        fondo_fijo_centavos: vuelve?.fondoFijoCentavos ?? null,
        orden: puestas.length,
      },
    ]);
    await repoCajasDelNegocio.dejarPuestas(tx, organizacionId, sucursalId, [
      ...puestas.map((una) => una.lugar),
      nueva.lugar,
    ]);
    ctx.auditar({
      entidadId: sucursalId,
      payload: { lugar: nueva.lugar, nombre: queda, vuelve: vuelve !== undefined },
    });
    return enPantalla(ctx, sucursalId);
  },
});

export const cambiarCaja = definirComando({
  ...COMUN,
  nombre: 'caja.cambiar',
  entrada: z
    .object({
      lugar,
      nombre: nombre.optional(),
      color: color.nullable().optional(),
      /** Con cuánto abre ella. Nulo: como todas. */
      fondoFijoCentavos: centavosEntrada.nullable().optional(),
    })
    .refine(({ lugar: _, ...cambio }) => Object.values(cambio).some((uno) => uno !== undefined), 'Di qué cambia.'),
  ejecutar: async (ctx: Contexto, entrada): Promise<CajasDelNegocio> => {
    const { tx } = ctx;
    const { organizacionId, sucursalId, puestas } = await apartar(ctx);
    const antes = exigirPuesta(puestas, entrada.lugar);
    if (entrada.nombre !== undefined) exigirOtroNombre(puestas, entrada.nombre, antes.lugar);
    const queda = {
      nombre: entrada.nombre ?? antes.nombre,
      color: entrada.color === undefined ? antes.color : entrada.color,
      fondoFijoCentavos:
        entrada.fondoFijoCentavos === undefined
          ? enCentavos(antes.fondoFijoCentavos)
          : entrada.fondoFijoCentavos,
    };
    await repoCajasDelNegocio.guardarCajas(tx, organizacionId, sucursalId, [
      {
        lugar: antes.lugar,
        nombre: queda.nombre,
        color: queda.color,
        fondo_fijo_centavos:
          queda.fondoFijoCentavos === null ? null : BigInt(queda.fondoFijoCentavos),
      },
    ]);
    await repoCajasDelNegocio.pasarNombres(tx, organizacionId, sucursalId);
    ctx.auditar({
      entidadId: sucursalId,
      payload: {
        lugar: antes.lugar,
        antes: {
          nombre: antes.nombre,
          color: antes.color,
          fondoFijoCentavos: enCentavos(antes.fondoFijoCentavos),
        },
        despues: queda,
      },
    });
    return enPantalla(ctx, sucursalId);
  },
});

export const ordenarCajas = definirComando({
  ...COMUN,
  nombre: 'caja.ordenar',
  entrada: z.object({
    /** Los lugares de todas las que hay, en su orden nuevo. */
    lugares: z.array(lugar).min(1).max(LUGARES_DE_CAJA),
  }),
  ejecutar: async (ctx: Contexto, { lugares }): Promise<CajasDelNegocio> => {
    const { organizacionId, sucursalId, puestas } = await apartar(ctx);
    const lasMismas =
      new Set(lugares).size === lugares.length &&
      lugares.length === puestas.length &&
      puestas.every((una) => lugares.includes(una.lugar));
    if (!lasMismas) {
      throw new ErrorDominio(
        CODIGOS_ERROR.CONFIGURACION_CONFLICTO,
        'Las cajas cambiaron mientras las ordenabas. Vuelve a verlas.',
      );
    }
    await repoCajasDelNegocio.guardarCajas(
      ctx.tx,
      organizacionId,
      sucursalId,
      lugares.map((uno, orden) => ({ lugar: uno, orden })),
    );
    ctx.auditar({
      entidadId: sucursalId,
      payload: { antes: puestas.map((una) => una.lugar), despues: lugares },
    });
    return enPantalla(ctx, sucursalId);
  },
});

/** No la borra: la da de baja. Sus cortes se siguen viendo y puede volver. */
export const quitarCaja = definirComando({
  ...COMUN,
  nombre: 'caja.quitar',
  entrada: z.object({ lugar }),
  ejecutar: async (ctx: Contexto, entrada): Promise<CajasDelNegocio> => {
    const { tx } = ctx;
    const { organizacionId, sucursalId, puestas } = await apartar(ctx);
    const caja = exigirPuesta(puestas, entrada.lugar);
    const quedan = puestas.filter((una) => una !== caja);
    const abiertas = await repoCajas.cajasAbiertas(tx, organizacionId, sucursalId);
    if (caja.abierta) {
      throw new ErrorDominio(
        CODIGOS_ERROR.CAJA_YA_ABIERTA,
        `«${caja.nombre}» está abierta. Haz su corte y después quítala.`,
        { lugar: caja.lugar },
      );
    }
    if (quedan.length === 0) {
      throw new ErrorDominio(CODIGOS_ERROR.CONFIGURACION_INVALIDA, 'Es la única caja: tiene que quedar una.');
    }
    // Las muy viejas no dicen en qué lugar están: pueden ser justo ésta.
    if (abiertas.length > quedan.length) {
      throw new ErrorDominio(
        CODIGOS_ERROR.CAJA_YA_ABIERTA,
        'Hay tantas cajas abiertas como cajas. Haz un corte y después quítala.',
        { abiertas: abiertas.length },
      );
    }
    // El renglón se escribe aunque sea la última: así vuelve con su nombre.
    await repoCajasDelNegocio.guardarCajas(tx, organizacionId, sucursalId, [
      { lugar: caja.lugar, nombre: caja.nombre, color: caja.color, activa: false },
    ]);
    await repoCajasDelNegocio.dejarPuestas(
      tx,
      organizacionId,
      sucursalId,
      quedan.map((una) => una.lugar),
    );
    ctx.auditar({ entidadId: sucursalId, payload: { lugar: caja.lugar, nombre: caja.nombre } });
    return enPantalla(ctx, sucursalId);
  },
});

/** Con cuánto abren siempre. La pantalla de abrir caja lo trae puesto; lo que se cuenta manda. */
export const fijarFondo = definirComando({
  ...COMUN,
  nombre: 'caja.fijar_fondo',
  entidad: 'configuracion',
  // Nulo: se vuelve a escribir cada vez.
  entrada: z.object({ fondoFijoCentavos: centavosEntrada.nullable() }),
  ejecutar: async (ctx: Contexto, { fondoFijoCentavos }) => {
    const { tx, ambito, ahora } = ctx;
    const { organizacionId } = ambito;
    const { fondoFijo } = await leerAjustes(tx, organizacionId, ahora);
    await repoAjustes.guardarAjustes(tx, organizacionId, { [CLAVE_FONDO_FIJO]: fondoFijoCentavos });
    ctx.auditar({
      entidadId: organizacionId,
      payload: {
        antesCentavos: enCentavos(fondoFijo),
        despuesCentavos: fondoFijoCentavos,
      },
    });
    return { fondoFijoCentavos };
  },
});
