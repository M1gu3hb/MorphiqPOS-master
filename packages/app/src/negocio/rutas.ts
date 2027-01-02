import type { NegocioEnPantalla, Resultado } from '@morphiqpos/contracts';
import { obtenerDb, repoImagenes } from '@morphiqpos/data';

import type { Entorno } from '../entorno.ts';
import type { Ruta } from '../http/puerta.ts';
import { rutaDeComando } from '../http/ruta.ts';
import { guardarNegocio, verNegocio } from './datos.ts';

/** Si aquí se pueden guardar imágenes lo sabe el servidor, no el negocio: se agrega a lo que contesta la acción, pedida sola o en el pulso. */
export async function conImagenes(resultado: Resultado<unknown>, { almacenDeImagenes }: Entorno): Promise<Resultado<unknown>> {
  if (!resultado.ok) return resultado;
  const imagenes = almacenDeImagenes !== null && (await repoImagenes.hayImagenes(obtenerDb()));
  return { ...resultado, datos: { ...(resultado.datos as NegocioEnPantalla), imagenes } };
}

const diciendolo =
  (ruta: Ruta): Ruta =>
  async (llamada) => {
    const salida = await ruta(llamada);
    return { ...salida, resultado: await conImagenes(salida.resultado, llamada.entorno) };
  };

export const rutaNegocio = diciendolo(rutaDeComando(verNegocio));
export const rutaGuardarNegocio = diciendolo(rutaDeComando(guardarNegocio));
