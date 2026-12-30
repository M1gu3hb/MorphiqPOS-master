import { esDeGesto } from './datos/gesto'
import { olvidarElNo, revisar } from './datos/intentos'
import * as memoria from './datos/memoria'
import { exigirComando, servidor } from './datos/servidor'
import { regresable as deshacerlo } from './datos/comandos/regresar'

// LA COSTURA. Las pantallas llaman siempre a estas funciones; lo que hay detrás es un puerto de datos con dos salidas:
//
//   pantallas ─→ site/sesion.ts ─┬─ datos/memoria.ts    la demostración: vive en la página y al recargar vuelve al ejemplo
//                                └─ datos/servidor.ts   el motor: /api/motor, un archivo por tema en datos/comandos/
//
// Lo que se lee (las mesas, las comandas, lo que debe cada una) sale de datos/estado.ts en los dos casos. Una acción
// nueva se escribe en memoria.ts y se agrega aquí; mientras no tenga su comando en datos/comandos/, con el motor encendido
// queda cerrada sola. Con el motor tardan y pueden no pasar: se esperan con `await`, y en qué van lo dice `useGesto`.

export type Puerto = typeof memoria
const puerto: Puerto = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? servidor() : memoria

/** Antes de empezar algo largo que termina en `accion`: si todavía no se puede guardar, el gesto se corta aquí. */
export const exigir: (accion: keyof Puerto) => void = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? exigirComando : () => {}

/**
 * Lo que se mandó y no se sabe si pasó (datos/gesto.ts): `revisar` lo pregunta ya, sin esperar a que se pregunte solo, y
 * `olvidarElNo` quita el «no se pudo» cuando se cambia lo que se iba a pedir. En la demostración no hay nada que revisar.
 */
export const gestos = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? { revisar, olvidarElNo } : { revisar: async () => {}, olvidarElNo: () => {} }
/**
 * Se llama antes de cancelar algo que ya salió a cocina; lo que devuelve es su «Deshacer». Sólo con el motor, que guarda lo
 * cancelado diez minutos: en la demostración no se ofrece.
 */
export const regresable: (n: number, linea: string) => (() => Promise<void>) | undefined = typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? deshacerlo : () => undefined
export { esDeGesto }
export { despues, useGesto } from './datos/gesto'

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
  devueltoDelTicket,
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
  propinaDada,
  propinaEnElCajon,
  propinaPorEntregar,
  propinasCobradas,
  recibeCuenta,
  rondaAbierta,
  rondasDe,
  sacadoSinPin,
  ultimoCorte,
  soltarCobro,
  faltanPorServir,
  sesion,
  ticketsDe,
  delSalon,
  useCobrando,
  useSalon,
  useSesion,
  zonas,
} from './datos/estado'
export type { Cancelacion, CobroAbierto, CorteHecho, Descuento, EnEspera, EnTerminal, Movimiento, NoAlcanza, Pago, Propina, Rebaja, Reserva, Sesion, OtraCaja, Ticket, Turno, Anticipo, AnticipoCerrado, NoPaso, PorAclarar } from './datos/estado'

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
  anotarEspera,
  quitarEspera,
  deshacerUnion,
  regresarEspera,
  regresarALaEspera,
  sentarEspera,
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
  corregirPago,
  deshacerDevolucion,
  devolverVenta,
  terminalRegresada,
  // La caja
  abrirTurno,
  anotarCorte,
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
