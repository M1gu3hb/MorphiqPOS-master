import { porConectar } from './comando'

// Cobrar, descuentos, clientes y lo que se devuelve. Entrega 5.
export const cobro = () => ({
  ...porConectar(
    'altaCliente',
    'cancelarTicket',
    'cobrarMesa',
    'ponerCliente',
    'ponerCortesia',
    'ponerDescuento',
    'ponerAnticipo',
    'registrarPago',
    'corregirPago',
    'deshacerDevolucion',
    'devolverVenta',
    'terminalRegresada',
  ),
})
