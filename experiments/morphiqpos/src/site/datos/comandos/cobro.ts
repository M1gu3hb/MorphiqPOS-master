import { porConectar } from './comando'

// Clientes, y lo que se devuelve de una venta de otro día. Cobrar, dividir, regresar un pago y cancelar el cobro ya van al servidor:
// están en cobrar.ts. Las cortesías y los descuentos van con la comanda (orden.ts).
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
