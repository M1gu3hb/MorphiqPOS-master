import { leerCajas, type CajasDelNegocio } from '~/data/cajas'

// Las cajas que el negocio dio de alta y con cuánto abren, como están guardadas en este equipo. La pantalla para
// cambiarlas (P05) todavía no existe: mientras, son las de muestra.

const CLAVE = 'morphiqpos-cajas'

function leer(): CajasDelNegocio {
  try {
    return leerCajas(JSON.parse(localStorage.getItem(CLAVE) ?? 'null'))
  } catch {
    return leerCajas(null)
  }
}
const guardadas = leer()

export const cajasDelNegocio = () => guardadas
/** «Barra». Sin caja a la mano (la vitrina, un turno viejo), «Caja». */
export const nombreDeCaja = (id: string | null) => guardadas.cajas.find((c) => c.id === id)?.nombre ?? 'Caja'
