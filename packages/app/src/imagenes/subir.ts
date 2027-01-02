import { createHash, randomBytes, randomUUID } from 'node:crypto';

import type { ImagenGuardada } from '@morphiqpos/contracts';
import { obtenerDb, repoImagenes } from '@morphiqpos/data';
import { caben, EXTENSION, limpiarImagen, PIEZAS, USOS, type ImagenLimpia, type UsoDeImagen } from '@morphiqpos/domain/imagenes';
import { z } from 'zod';

import { definirComando } from '../definicion.ts';
import { fallo } from '../errores.ts';
import { Rechazo } from '../fallos.ts';
import { COOKIE_SESION, leerCookie } from '../http/cookies.ts';
import type { Llamada, Ruta } from '../http/puerta.ts';
import { rutaDeComando } from '../http/ruta.ts';
import { DE_GERENCIA } from '../inventario/roles.ts';
import type { Contexto } from '../mesas/apartar.ts';
import { esDeLaDireccion } from '../mesas/roles.ts';
import { claseDelFallo, registrar } from '../observabilidad.ts';
import { resolverSesion } from '../sesion/resolver.ts';
import { ponerArchivo, type AlmacenDeImagenes } from './almacen.ts';
import { barrer } from './barrer.ts';

/**
 * Subir una imagen: llega ya cortada en sus tamaños, se revisa por dentro, se le aparta su lugar y se manda al almacén. Aquí no se pone
 * en ningún lado: eso lo hacen guardar el platillo o el negocio, con la dirección que esto contesta.
 */

/** La foto de un platillo la pone la gerencia; lo que dice quién es el negocio, la dirección. */
const puede = (rol: string, uso: unknown) => DE_GERENCIA.some((uno) => uno === rol) && (uso === 'platillo' || esDeLaDireccion(rol));

/** Las que caben en el almacén por negocio, contando las que se acaban de quitar. */
const POR_NEGOCIO = 600;
const AL_DIA = { intentos: 300, ventanaSegundos: 86_400 } as const;
const YA_SE_QUITO = { codigo: 'CONFLICTO_ESTADO', mensaje: 'Esa imagen ya se había quitado. Súbela otra vez.' } as const;

const pieza = z.strictObject({
  ancho: z.number().int().min(1),
  alto: z.number().int().min(1),
  bytes: z.number().int().min(1),
  huella: z.string().regex(/^[0-9a-f]{64}$/),
});

/** Le aparta su lugar. De la imagen sólo se anota cuánto mide y su huella: con ella, la misma clave no sirve para otra. */
const apartarImagen = ({ seVen }: AlmacenDeImagenes) =>
  definirComando({
    nombre: 'imagenes.apartar',
    entidad: 'imagen',
    escribe: true,
    roles: DE_GERENCIA,
    tope: AL_DIA,
    entrada: z.strictObject({ uso: z.enum(USOS), formato: z.enum(['webp', 'png', 'jpeg']), piezas: z.record(z.string(), pieza) }),
    ejecutar: async ({ tx, ambito, ahora, auditar }: Contexto, { uso, formato, piezas }): Promise<ImagenGuardada> => {
      const { organizacionId, rol } = ambito;
      if (!puede(rol, uso)) throw new Rechazo('SIN_PERMISO', 'denegado');
      if ((await repoImagenes.contar(tx, organizacionId)) >= POR_NEGOCIO) {
        throw new Rechazo('REGLA_DE_NEGOCIO', null, { codigo: 'REGLA_DE_NEGOCIO', mensaje: `Ya hay ${String(POR_NEGOCIO)} imágenes guardadas. Quita algunas y vuelve a subirla en unos días.` });
      }
      const id = randomUUID();
      // Al azar: por una dirección no se llega a las demás, ni se sabe de quién es.
      const carpeta = randomBytes(16).toString('hex');
      const cuales = Object.keys(PIEZAS[uso]);
      const archivos = cuales.map((cual) => `${carpeta}/${cual}.${EXTENSION[formato]}`);
      const direccion = `${seVen}/${archivos[0] ?? ''}`;
      const bytes = Object.values(piezas).reduce((suma, una) => suma + una.bytes, 0);
      await repoImagenes.apartarLugar(tx, organizacionId, { id, uso, direccion, archivos, bytes, creadaEn: ahora });
      auditar({ entidadId: id, payload: {} });
      return { id, direccion };
    },
  });

/** Nulo si no vienen todas las de ese uso, si alguna no es una imagen o si no cabe. */
function leerPiezas(entrada: unknown): { readonly uso: UsoDeImagen; readonly piezas: Readonly<Record<string, ImagenLimpia>> } | null {
  const leida = z.strictObject({ uso: z.enum(USOS), piezas: z.record(z.string(), z.base64()) }).safeParse(entrada);
  if (!leida.success) return null;
  const { uso, piezas } = leida.data;
  const limpias = Object.entries(piezas).flatMap(([cual, texto]) => {
    const limpia = limpiarImagen(Buffer.from(texto, 'base64'));
    return limpia === null ? [] : [[cual, limpia] as const];
  });
  const todas = Object.fromEntries(limpias);
  return limpias.length === Object.keys(piezas).length && caben(uso, todas) ? { uso, piezas: todas } : null;
}

const resumen = ({ ancho, alto, bytes }: ImagenLimpia) => ({ ancho, alto, bytes: bytes.length, huella: createHash('sha256').update(bytes).digest('hex') });

async function suSesion({ cabeceras, entorno }: Llamada) {
  const sesion = await resolverSesion(leerCookie(cabeceras.get('cookie'), COOKIE_SESION), entorno.secretoSesion, new Date(), false);
  return sesion.ok ? sesion.ambito : null;
}

export const rutaSubirImagen: Ruta = async (llamada) => {
  const { entorno, entrada, correlationId } = llamada;
  const almacen = entorno.almacenDeImagenes;
  const no = (error: Rechazo['error']) => ({ resultado: { ok: false, error, correlationId } }) as const;
  if (almacen === null || !(await repoImagenes.hayImagenes(obtenerDb()))) return no(fallo('PAQUETE_NO_INCLUYE'));

  const ambito = await suSesion(llamada);
  const apartar = rutaDeComando(apartarImagen(almacen));
  // Sin sesión o sin permiso ni se abre lo que trae: que lo conteste la acción, como en todas.
  if (ambito === null || !DE_GERENCIA.includes(ambito.rol)) return apartar({ ...llamada, entrada: null });
  const leida = leerPiezas(entrada);
  if (leida === null) return no({ codigo: 'ENTRADA_INVALIDA', mensaje: 'Esa imagen no se puede usar. Prueba con otra.' });
  const { uso, piezas } = leida;
  const [primera] = Object.values(piezas);
  const suya = {
    ...llamada,
    entrada: { uso, formato: primera?.formato, piezas: Object.fromEntries(Object.entries(piezas).map(([cual, una]) => [cual, resumen(una)])) },
  };
  let salida = await apartar(suya);
  // Ya no caben: se quitan las que nadie usa y se vuelve a ver. Como sólo se barre al subir, si no, nunca volverían a caber.
  if (!salida.resultado.ok && salida.resultado.error.codigo === 'REGLA_DE_NEGOCIO') {
    await barrer(almacen, ambito.organizacionId, correlationId);
    salida = await apartar(suya);
  }
  if (!salida.resultado.ok) return salida;

  const { id, direccion } = salida.resultado.datos as ImagenGuardada;
  const { organizacionId } = ambito;
  const estado = await repoImagenes.comoVa(obtenerDb(), organizacionId, id);
  if (estado === null) return no(YA_SE_QUITO);
  if (estado === 'lista') return salida;
  const carpeta = direccion.slice(almacen.seVen.length + 1).split('/')[0] ?? '';
  try {
    await Promise.all(
      Object.entries(piezas).map(([cual, { formato, bytes }]) => ponerArchivo(almacen, `${carpeta}/${cual}.${EXTENSION[formato]}`, `image/${formato}`, bytes)),
    );
  } catch (error) {
    registrar({ nivel: 'error', modulo: 'imagenes', correlationId, organizacionId, mensaje: `No se pudo subir una imagen. ${claseDelFallo(error)}` });
    return no({ codigo: 'ERROR_INTERNO', mensaje: 'La imagen no se pudo guardar. Inténtalo otra vez.' });
  }
  if (!(await repoImagenes.yaLlego(obtenerDb(), organizacionId, id, new Date()))) return no(YA_SE_QUITO);
  await barrer(almacen, organizacionId, correlationId);
  return salida;
};
