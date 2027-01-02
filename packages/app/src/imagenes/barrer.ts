import { conTransaccion, obtenerDb, repoImagenes } from '@morphiqpos/data';

import { claseDelFallo, registrar } from '../observabilidad.ts';
import { quitarArchivo, type AlmacenDeImagenes } from './almacen.ts';

/** Lo que una imagen que nadie usa se queda guardada, por si alguien se arrepiente del cambio. */
const SE_GUARDA_MS = 7 * 86_400_000;

/**
 * Quita del almacén las que el negocio ya no usa. Corre al terminar de subir otra: nunca antes de que la nueva esté guardada, y si algo
 * no sale se intenta en la siguiente. Por esto nadie deja de subir la suya.
 */
export async function barrer(almacen: AlmacenDeImagenes, organizacionId: string, correlationId: string, ahora = new Date()): Promise<void> {
  try {
    await conTransaccion(async (tx) => {
      await repoImagenes.anotarLasSueltas(tx, organizacionId, ahora);
      await repoImagenes.retirarLasSueltas(tx, organizacionId, new Date(ahora.getTime() - SE_GUARDA_MS), ahora);
    });
    for (const { id, archivos } of await repoImagenes.porBorrar(obtenerDb(), organizacionId)) {
      await Promise.all(archivos.map((archivo) => quitarArchivo(almacen, archivo)));
      await repoImagenes.borrar(obtenerDb(), organizacionId, id);
    }
  } catch (error) {
    registrar({ nivel: 'alerta', modulo: 'imagenes', correlationId, organizacionId, mensaje: `No se pudieron quitar las que ya no se usan. ${claseDelFallo(error)}` });
  }
}
