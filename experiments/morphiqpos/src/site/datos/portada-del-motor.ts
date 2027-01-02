import { PIEZAS } from '@morphiqpos/domain/imagenes'

import { ligeras } from '../ligera'
import { FalloMotor } from './motor'
import { subirImagen } from './subir-imagen'

// LA FOTO DE PORTADA del portal y de las reservas en línea, guardada en el servidor. Aquí sólo se sube: su dirección se guarda con lo demás
// de esa página, y con eso se deshace.

const CALIDAD = 0.8

/** Su dirección. Nulo si entre tanto salió quien la puso. Si no se pudo, truena con el porqué. */
async function subir(lienzo: HTMLCanvasElement, alEsperar: () => void): Promise<string | null> {
  const piezas = await ligeras({ grande: { lienzo, calidad: CALIDAD, bytes: PIEZAS.portada.grande.bytes } }, 'image/jpeg')
  try {
    return await subirImagen('portada', piezas, { que: 'la foto de portada', alEsperar }).listo
  } catch (e) {
    if (!(e instanceof FalloMotor)) throw e
    throw new Error(e.message || 'Falló el servidor. Ponla otra vez en un momento.')
  }
}

/** Con esto apagado, todo lo del servidor se queda fuera del archivo. */
export const subirPortada = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? subir : null
