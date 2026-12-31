import { altaCliente, ponerCliente } from '../clientes-vivos'
import { porConectar } from './comando'

// El cliente de la cuenta, que está en datos/clientes-vivos.ts, y lo que se devuelve de una venta de otro día. Cobrar, dividir, regresar un pago y cancelar el cobro ya van al servidor:
// están en cobrar.ts. Las cortesías y los descuentos van con la comanda (orden.ts).
export const cobro = () => ({
  altaCliente,
  ponerCliente,
  ...porConectar(
    'cancelarTicket',
    'cobrarMesa',
    'ponerAnticipo',
    'registrarPago',
    'corregirPago',
    'deshacerDevolucion',
    'devolverVenta',
    'terminalRegresada',
  ),
})
