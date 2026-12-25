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
  anticiposDelTurno,
  anticipoUsado,
  brutoDe,
  cajaDe,
  cajaQueCobra,
  centavos,
  porcentajeDe,
  loDelCajon,
  propinaPorProponer,
  cajonDelTurno,
  cifrasDelTurno,
  cobradoCon,
  cobroAbierto,
  cobroPorSaberse,
  cuentaAbierta,
  hayDinero,
  consumoDe,
  cuentaDe,
  descuentoDe,
  ivaDe,
  elegirMesa,
  empezarCobro,
  faltaDevolver,
  folioNuevo,
  latir,
  lineasDe,
  mesaConFolio,
  mesasPorSaberse,
  montoDescuento,
  noAlcanzaParaCancelar,
  noAlcanzaParaDeshacer,
  nombreDeMesa,
  numeroDeCorte,
  numeroDeFolio,
  pagosDelTurno,
  partesPagadas,
  pctDescuento,
  noPasaronDelTurno,
  porAclararDelTurno,
  porSalir,
  porCobrar,
  porDeshacer,
  porQueSeQuita,
  propinaEnElCajon,
  propinaPorEntregar,
  propinasCobradas,
  recibeCuenta,
  rondaAbierta,
  rondasDe,
  sacadoSinPin,
  soltarCobro,
  sesion,
  ticketsDe,
  delSalon,
  useCobrando,
  useSalon,
  useSesion,
  zonas,
} from './datos/estado'
export type { Cancelacion, CobroAbierto, Descuento, EnTerminal, Movimiento, NoAlcanza, Pago, Propina, Rebaja, Reserva, Sesion, OtraCaja, Ticket, Turno, Anticipo, AnticipoCerrado, NoPaso, PorAclarar } from './datos/estado'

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
  agregarAparte,
  cambiarCantidad,
  cancelarLinea,
  editarLinea,
  enviarACocina,
  marcarDespues,
  regresarLinea,
  reintentarEnvio,
  // Cocina
  alternarPieza,
  darseEnterado,
  entraComanda,
  falloEnvio,
  llegoComanda,
  llegoSinAvisar,
  regresarComanda,
  restaurarComanda,
  sacarComanda,
  saleAlCobrar,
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
  ponerAnticipo,
  registrarPago,
  // La caja
  abrirTurno,
  cerrarTurno,
  regresarCuenta,
  dejarCaja,
  deshacerMovimiento,
  ponerCajaDeEjemplo,
  reabrirTurno,
  traerCaja,
  usarCaja,
  registrarMovimiento,
} = puerto
