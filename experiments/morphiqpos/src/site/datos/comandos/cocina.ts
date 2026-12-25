import { porConectar } from './comando'

// Lo que ya llegó a cocina. Entrega 4.
export const cocina = () => ({
  ...porConectar(
    'alternarPieza',
    'darseEnterado',
    'entraComanda',
    'falloEnvio',
    'llegoComanda',
    'llegoSinAvisar',
    'regresarComanda',
    'restaurarComanda',
    'sacarComanda',
    'saleAlCobrar',
    'servirComanda',
    'terminarPiezas',
    'tomarComanda',
  ),
})
