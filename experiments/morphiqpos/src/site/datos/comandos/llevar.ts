import { horaDe, type Pedido } from '~/data/llevar'

import { traerPedidos } from '../llevar-vivos'
import { comando } from './comando'

// Los pedidos para llevar (entrega 3). No son acciones de site/sesion.ts: las pide site/llevar.ts. Cobrarlos va con Cobrar.
// Los nombres y los teléfonos van en el cuerpo, que no se guarda en el aparato; nunca en lo que se dice de cada intento.

type Datos = Readonly<{ nombre: string; telefono?: string; para: number }>
const comoSeManda = ({ nombre, telefono, para }: Partial<Datos>) => ({
  ...(nombre !== undefined && { nombre: nombre.trim() || null }),
  ...(telefono !== undefined && { telefono: telefono.trim() || null }),
  ...(para !== undefined && { prometida: horaDe(para) }),
})

let armados: ReturnType<typeof armar> | undefined
/** Se arman al pedirlos: sin el motor, nada de esto queda en lo publicado. */
export const llevar = () => (armados ??= armar())

const armar = () => ({
  /** `gesto`: el de esa bolsa mientras se llena. Dos toques son una bolsa; otra bolsa es otro gesto. */
  abrir: comando('abrirBolsa', {
    unica: true,
    ruta: 'abrir-para-llevar',
    nombre: 'para_llevar.abrir',
    arma: (gesto: string, datos: Datos) => ({ sobre: gesto, cuerpo: { nombre: null, telefono: null, ...comoSeManda(datos) }, si: 'La bolsa nueva se abrió', no: 'La bolsa nueva no se abrió' }),
    luego: () => traerPedidos(),
  }),
  cambiar: comando('cambiarBolsa', {
    ruta: 'cambiar-para-llevar',
    nombre: 'para_llevar.cambiar',
    arma: ({ id, numero }: Pedido, cambio: Partial<Datos>) => ({ sobre: id, cuerpo: { cuentaId: id, ...comoSeManda(cambio) }, si: `La bolsa ${numero} cambió`, no: `La bolsa ${numero} no cambió` }),
    luego: () => traerPedidos(),
  }),
  descartar: comando('descartarBolsa', {
    ruta: 'descartar-para-llevar',
    nombre: 'para_llevar.descartar',
    arma: ({ id, numero }: Pedido) => ({ sobre: id, cuerpo: { cuentaId: id }, si: `La bolsa ${numero} se canceló`, no: `La bolsa ${numero} no se canceló` }),
    luego: () => traerPedidos(),
  }),
  entregar: comando('entregarBolsa', {
    ruta: 'entregar-para-llevar',
    nombre: 'para_llevar.entregar',
    arma: ({ id, numero }: Pedido) => ({ sobre: id, cuerpo: { cuentaId: id }, si: `La bolsa ${numero} se entregó`, no: `La bolsa ${numero} no se entregó` }),
    luego: () => traerPedidos(),
  }),
})
