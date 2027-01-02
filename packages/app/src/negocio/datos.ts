import { createHash } from 'node:crypto';

import { ANCHOS_DE_PAPEL, LARGOS_DEL_NEGOCIO, META_MAXIMA, ROLES, type Ambito, type AparienciaDelNegocio, type NegocioEnPantalla } from '@morphiqpos/contracts';
import { leyendoConReintento, obtenerDb, repoAjustes, repoNegocio, repoReservasEnLinea } from '@morphiqpos/data';
import { esDeGerencia } from '@morphiqpos/domain';
import { z } from 'zod';

import { AJUSTE_DE_FOTOS, fotosEn } from '../carta/fotos.ts';
import { definirComando } from '../definicion.ts';
import { exigirImagen } from '../imagenes/usar.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { sucursalDe } from '../mesas/donde.ts';
import { DE_LA_DIRECCION } from '../mesas/roles.ts';
import { comoAjuste, sinHuecos } from '../por-partes.ts';
import { CLAVE_PORTAL } from '../portal/ajustes-guardados.ts';
import { ajustesEn, texto } from '../reservas/ajustes.ts';
import { CLAVE_LOGO, logoEn, logoEntrada } from './logo.ts';

/**
 * Cómo se llama el negocio, dónde está y qué dice su ticket. El nombre es del negocio; la dirección y el teléfono, de la sucursal,
 * que es de donde los toman las páginas de los clientes. Lo del papel usa las claves que ya conocía el motor viejo.
 */

const DE_FABRICA = { mensaje: '¡Gracias por tu visita!', anchoMm: 80 } as const;

const delPapel = z.object({
  mensaje_ticket: z.string().trim().min(1).catch(DE_FABRICA.mensaje),
  ancho_papel_ticket: z.literal(ANCHOS_DE_PAPEL).catch(DE_FABRICA.anchoMm),
});
/** Cuánto quiere vender al día. Es de todo el negocio, y sólo la ve quien lo lleva. */
const metaEntrada = z.number().int().min(100).max(META_MAXIMA);
const deLaMeta = z.object({ meta_del_dia_centavos: metaEntrada.nullable().catch(null) });
/** Una dirección general, de cuando no había una por sucursal. Vale mientras la sucursal no tenga la suya. */
const deAntes = z.object({ direccion: z.string().nullable().catch(null), telefono: z.string().nullable().catch(null) });

/** Cómo se ve en todos sus aparatos. Aquí se cuida la forma; qué hay para escoger lo sabe la pantalla, y es un solo catálogo. */
const unaPalabra = z.string().regex(/^[a-z][a-zA-Z]{0,23}$/);
const deCeroAUno = z.number().min(0).max(1);
const DE_LA_APARIENCIA = {
  tema: unaPalabra,
  paleta: unaPalabra,
  movimiento: unaPalabra,
  transparencia: deCeroAUno,
  fondoEstilo: unaPalabra,
  fondoIntensidad: deCeroAUno,
  cifras: unaPalabra,
  colorCategoria: z.boolean(),
} as const;
const guardada = z.object({ apariencia_del_pos: z.record(z.string(), z.unknown()).catch({}) });
/** Lo guardado que no sirve se ignora, y lo demás se queda. */
const aparienciaEn = (valores: unknown): AparienciaDelNegocio =>
  Object.fromEntries(
    Object.entries(guardada.parse(valores).apariencia_del_pos).filter(
      ([cual, valor]) => Object.hasOwn(DE_LA_APARIENCIA, cual) && DE_LA_APARIENCIA[cual as keyof typeof DE_LA_APARIENCIA].safeParse(valor).success,
    ),
  );
const { tema, paleta, movimiento, transparencia, fondoEstilo, fondoIntensidad, cifras, colorCategoria } = DE_LA_APARIENCIA;
const aparienciaEntrada = z
  .strictObject({
    tema: tema.nullable(),
    paleta: paleta.nullable(),
    movimiento: movimiento.nullable(),
    transparencia: transparencia.nullable(),
    fondoEstilo: fondoEstilo.nullable(),
    fondoIntensidad: fondoIntensidad.nullable(),
    cifras: cifras.nullable(),
    colorCategoria: colorCategoria.nullable(),
  })
  .partial()
  .refine((cambio) => Object.keys(cambio).length > 0, 'No dice qué cambia.');

const limpio = (valor: string | null) => (valor === null || valor.trim() === '' ? null : valor.trim());

/** Las claves de sus ajustes que lee cualquiera del equipo. */
const DE_TODOS = [...Object.keys({ ...delPapel.shape, ...deAntes.shape, ...guardada.shape }), CLAVE_LOGO, AJUSTE_DE_FOTOS];

/** Lo que el negocio dice de sí mismo y lee cualquiera del equipo. */
function loDeTodos({ nombre, direccion, telefono }: repoNegocio.SenasDelNegocio, valores: unknown) {
  const [papel, general] = [delPapel.parse(valores), deAntes.parse(valores)];
  return {
    nombre,
    direccion: limpio(direccion) ?? limpio(general.direccion),
    telefono: limpio(telefono) ?? limpio(general.telefono),
    papel: { mensaje: papel.mensaje_ticket, anchoMm: papel.ancho_papel_ticket },
    apariencia: aparienciaEn(valores),
    logo: logoEn(valores),
    fotos: fotosEn(valores),
  };
}
const versionDe = (lo: ReturnType<typeof loDeTodos>) => createHash('sha256').update(JSON.stringify(lo)).digest('base64url').slice(0, 22);

/** La versión de eso, para el pulso. Sale sólo de lo que lee cualquiera: ni por ella se sabe que cambió algo de la gerencia. */
export async function versionDelNegocio({ organizacionId, sucursalId }: Pick<Ambito, 'organizacionId' | 'sucursalId'>): Promise<string | null> {
  if (sucursalId === null) return null;
  const leido = await leyendoConReintento(() => repoNegocio.leerConClaves(obtenerDb(), { organizacionId, sucursalId }, DE_TODOS));
  return leido === null ? null : versionDe(loDeTodos(leido, leido.valores ?? {}));
}

async function leerNegocio({ tx, ambito, modulos }: Contexto): Promise<NegocioEnPantalla> {
  const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
  const senas = await repoNegocio.leerSenas(tx, donde);
  const valores = (await repoAjustes.verValores(tx, donde.organizacionId)) ?? {};
  const loLleva = esDeGerencia(ambito.rol);
  const lo = loDeTodos(senas, valores);
  const reservas = await repoReservasEnLinea.leerAjustes(tx, donde);
  const { semana, cerrados } = ajustesEn(reservas?.ajustes);
  return {
    ...lo,
    version: versionDe(lo),
    metaDiaCentavos: loLleva ? deLaMeta.parse(valores).meta_del_dia_centavos : null,
    portalPuesto: loLleva && modulos.has('portal_qr') ? Object.hasOwn(valores, CLAVE_PORTAL) : null,
    horario: reservas === null ? null : { semana, cerrados, version: reservas.version },
  };
}

/** Lo leen todos: va en los papeles que imprime cualquiera. */
export const verNegocio = definirComando({
  nombre: 'negocio.ver',
  entidad: 'organizacion',
  escribe: false,
  roles: ROLES,
  entrada: z.object({}),
  ejecutar: (ctx: Contexto): Promise<NegocioEnPantalla> => leerNegocio(ctx),
});

const { nombre, direccion, telefono, mensaje } = LARGOS_DEL_NEGOCIO;
const entrada = z
  .strictObject({
    nombre: texto(nombre).min(1).optional(),
    direccion: texto(direccion).optional(),
    telefono: texto(telefono).optional(),
    metaDiaCentavos: metaEntrada.nullable().optional(),
    apariencia: aparienciaEntrada.optional(),
    logo: logoEntrada.nullable().optional(),
    papel: z.strictObject({ mensaje: texto(mensaje).optional(), anchoMm: z.literal(ANCHOS_DE_PAPEL).optional() }).optional(),
  })
  .refine(({ papel, ...lo }) => Object.keys({ ...lo, ...papel }).length > 0, 'No dice qué cambia.');

/** La que queda. Lo que va como de fábrica no se guarda; si no queda nada, nada. */
function conLaApariencia(valores: unknown, cambio: z.infer<typeof aparienciaEntrada>) {
  const queda = Object.entries({ ...aparienciaEn(valores), ...sinHuecos(cambio) }).filter(([, valor]) => valor !== null);
  return queda.length > 0 ? comoAjuste(Object.fromEntries(queda)) : null;
}

/** Sólo cambia lo que viene. Un texto vacío lo quita. */
export const guardarNegocio = definirComando({
  nombre: 'negocio.guardar',
  entidad: 'organizacion',
  escribe: true,
  roles: DE_LA_DIRECCION,
  entrada,
  ejecutar: async (ctx: Contexto, { papel = {}, ...lo }): Promise<NegocioEnPantalla> => {
    const { tx, ambito, auditar } = ctx;
    const donde = { organizacionId: ambito.organizacionId, sucursalId: sucursalDe(ambito) };
    // En fila con los demás que cambian los ajustes del negocio.
    const valores = z.record(z.string(), z.unknown()).catch({}).parse(await repoAjustes.apartarValores(tx, donde.organizacionId));

    if (lo.logo) await exigirImagen(ctx, 'logo', lo.logo.direccion, logoEn(valores)?.direccion ?? null);
    if (lo.nombre !== undefined) await repoNegocio.ponerNombre(tx, donde.organizacionId, lo.nombre);
    const senas = {
      ...(lo.direccion !== undefined && { direccion: limpio(lo.direccion) }),
      ...(lo.telefono !== undefined && { telefono: limpio(lo.telefono) }),
    };
    await repoNegocio.ponerSenas(tx, donde, senas);
    const ajustes = {
      // La general la sigue imprimiendo el motor viejo: si la hay, dice lo mismo.
      ...Object.fromEntries(Object.entries(senas).filter(([clave]) => clave in valores)),
      ...(lo.metaDiaCentavos !== undefined && { meta_del_dia_centavos: lo.metaDiaCentavos }),
      ...(lo.apariencia !== undefined && { apariencia_del_pos: conLaApariencia(valores, lo.apariencia) }),
      ...(lo.logo !== undefined && { [CLAVE_LOGO]: lo.logo }),
      ...(papel.mensaje !== undefined && { mensaje_ticket: limpio(papel.mensaje) }),
      ...(papel.anchoMm !== undefined && { ancho_papel_ticket: papel.anchoMm }),
    };
    if (Object.keys(ajustes).length > 0) await repoAjustes.guardarAjustes(tx, donde.organizacionId, ajustes);

    auditar({ entidadId: donde.organizacionId, payload: { cambio: Object.keys({ ...lo, ...papel }) } });
    return leerNegocio(ctx);
  },
});
