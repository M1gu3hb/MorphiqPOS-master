import { comando } from './comandos/comando'
import { mandarLoQueFalta } from './guardar-mapa'
import { enEdicion, tocarSeccion } from './mapa-vivo'
import { lasEnUso, repintarSalon, traerMesas } from './mesas-vivas'
import { NoSePudo } from './gesto'
import { SIN_RESPUESTA } from './motor'

// CERRAR UNA SECCIÓN, contra el motor: ya no se sienta, se reserva ni se pasa a nadie ahí, y lo que está sigue hasta terminar.
// La cierra también el gerente de turno, que no cambia el mapa. Se ve al momento; si no se pudo, regresa.

export type Queda = ReturnType<typeof lasEnUso>[number]

const mandar = /* @__PURE__ */ comando('cerrarSeccion', {
  ruta: 'cerrar-seccion',
  nombre: 'mapa.cerrar_seccion',
  arma: (id: string, nombre: string, cerrada: boolean) => ({
    sobre: id,
    cuerpo: { zonaId: id, cerrada },
    si: `${nombre} quedó ${cerrada ? 'cerrada' : 'abierta'}`,
    no: `${nombre} sigue ${cerrada ? 'abierta' : 'cerrada'}`,
  }),
  luego: () => traerMesas(),
})

/** Contesta las mesas que siguen en uso o que alguien espera. */
export async function cerrarSeccion(id: string, nombre: string, cerrada: boolean): Promise<readonly Queda[]> {
  tocarSeccion(id, cerrada)
  repintarSalon()
  try {
    // Una recién dibujada: el servidor tiene que conocerla antes.
    if (enEdicion()) await mandarLoQueFalta()
    if (enEdicion()) throw new NoSePudo(`${nombre} sigue ${cerrada ? 'abierta' : 'cerrada'}`, 'Lo último que moviste todavía no se guarda.', SIN_RESPUESTA)
    await mandar(id, nombre, cerrada)
  } finally {
    tocarSeccion(id, null)
    repintarSalon()
  }
  return cerrada ? lasEnUso(id) : []
}
