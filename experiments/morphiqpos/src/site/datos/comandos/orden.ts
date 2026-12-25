import { porConectar } from './comando'

// La comanda antes de llegar a cocina. Entrega 3.
export const orden = () => ({
  ...porConectar('agregar', 'agregarAparte', 'cambiarCantidad', 'cancelarLinea', 'editarLinea', 'enviarACocina', 'marcarDespues', 'regresarLinea', 'reintentarEnvio'),
})
