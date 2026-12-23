import * as memoria from './datos/memoria'
import { exigirComando, servidor } from './datos/servidor'

// LA COSTURA. Las pantallas llaman siempre a estas funciones; lo que hay detrás es un puerto de datos con dos salidas:
//
//   pantallas ─→ site/sesion.ts ─┬─ datos/memoria.ts    la demostración: vive en la página y al recargar vuelve al ejemplo
//                                └─ datos/servidor.ts   el motor: /api/motor
//
// Lo que se lee (las mesas, las comandas, lo que debe cada una) sale de datos/estado.ts en los dos casos. Una acción
// nueva se escribe en memoria.ts y se agrega aquí; mientras no tenga su comando en servidor.ts, con el motor encendido
// queda cerrada sola.

export type Puerto = typeof memoria
const puerto: Puerto = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? servidor : memoria

/** Antes de empezar algo largo que termina en `accion`: si todavía no se puede guardar, el gesto se corta aquí. */
export const exigir: (accion: keyof Puerto) => void = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? exigirComando : () => {}

export {
  alCambiarSesion,
  brutoDe,
  cajaDe,
  cajaQueCobra,
  centavos,
  cobradoCon,
  cobroAbierto,
  consumoDe,
  cuentaDe,
  descuentoDe,
  elegirMesa,
  folioNuevo,
  latir,
  lineasDe,
  mesaConFolio,
  montoDescuento,
  nombreDeMesa,
  numeroDeCorte,
  numeroDeFolio,
  pagosDelTurno,
  partesPagadas,
  pctDescuento,
  porSalir,
  propinasCobradas,
  recibeCuenta,
  rondaAbierta,
  rondasDe,
  sesion,
  ticketsDe,
  useSesion,
  zonas,
} from './datos/estado'
export type { Cancelacion, CobroAbierto, Descuento, Movimiento, Pago, Propina, Rebaja, Reserva, Sesion, OtraCaja, Ticket, Turno } from './datos/estado'

export const {
  // Mesas
  abrirMesa,
  atender,
  liberarMesa,
  limpiarMesa,
  llamar,
  llevarCuenta,
  moverCuenta,
  moverReserva,
  pasarMesa,
  pedirCuenta,
  ponerFuera,
  ponerMapa,
  quitarFuera,
  reservarMesa,
  restaurarMesa,
  restaurarReserva,
  separarMesas,
  servirMesa,
  unirMesas,
  // La comanda
  agregar,
  cambiarCantidad,
  cancelarLinea,
  editarLinea,
  enviarACocina,
  marcarDespues,
  regresarLinea,
  reintentarEnvio,
  // Cocina
  alternarPieza,
  entraComanda,
  falloEnvio,
  llegoComanda,
  llegoSinAvisar,
  regresarComanda,
  restaurarComanda,
  sacarComanda,
  servirComanda,
  terminarPiezas,
  tomarComanda,
  // Cobro y clientes
  altaCliente,
  cancelarTicket,
  cobrarMesa,
  ponerCliente,
  ponerCortesia,
  ponerDescuento,
  registrarPago,
  // La caja
  abrirTurno,
  cerrarTurno,
  ponerCajaDeEjemplo,
  quitarMovimiento,
  reabrirTurno,
  traerCaja,
  usarCaja,
  registrarMovimiento,
} = puerto
