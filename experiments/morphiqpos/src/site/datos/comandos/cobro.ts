import { porConectar } from './comando'

// Cobrar, clientes y lo que se devuelve. Entrega 5. Las cortesías y los descuentos van con la comanda (orden.ts).
export const cobro = () => ({
  ...porConectar(
    'altaCliente',
    'cancelarTicket',
    'cobrarMesa',
    'ponerCliente',
    'ponerAnticipo',
    'registrarPago',
    'corregirPago',
    'deshacerDevolucion',
    'devolverVenta',
    'terminalRegresada',
  ),
})
