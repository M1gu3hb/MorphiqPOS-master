import { porConectar } from './comando'

// Abrir, soltar, unir, mover, reservar y el mapa. Entrega 2.
export const mesas = () => ({
  ...porConectar(
    'abrirMesa',
    'atender',
    'liberarMesa',
    'limpiarMesa',
    'llamar',
    'llevarCuenta',
    'moverCuenta',
    'moverReserva',
    'pasarMesa',
    'pedirCuenta',
    'ponerFuera',
    'ponerMapa',
    'quitarFuera',
    'reservarMesa',
    'restaurarMesa',
    'restaurarReserva',
    'separarMesas',
    'anotarEspera',
    'quitarEspera',
    'deshacerUnion',
    'regresarEspera',
    'sentarEspera',
    'servirMesa',
    'unirMesas',
  ),
})
