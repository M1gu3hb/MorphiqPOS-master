import { cajaPorAbrir, escogerCaja, traerCajas } from '../cajas-vivas'
import { enCentavos } from '../traducir'
import { comando, porConectar } from './comando'

// La caja. Aquí, abrirla (entrega 1); el corte, el efectivo que entra o sale y traerla de otro aparato van en la 6.
export const caja = () => ({
  /** Cuál queda debajo de la pantalla. Es de este aparato: al servidor sólo le importa cuál se abre. */
  usarCaja: (id: string) => escogerCaja(id),
  /** Abre la escogida con lo que se contó, en pesos. Quién la abre lo sabe el servidor por la sesión. */
  abrirTurno: comando('abrirTurno', {
    ruta: 'abrir-caja',
    nombre: 'caja.abrir',
    arma: (fondo: number, _quien: string) => {
      const { id, lugar, nombre } = cajaPorAbrir()
      return { sobre: id, cuerpo: { lugar, fondoCentavos: enCentavos(fondo) }, si: `${nombre} se abrió`, no: `${nombre} no se abrió` }
    },
    luego: () => traerCajas(),
  }),
  ...porConectar('anotarCorte', 'cerrarTurno', 'regresarCuenta', 'dejarCaja', 'deshacerMovimiento', 'ponerCajaDeEjemplo', 'reabrirTurno', 'traerCaja', 'registrarMovimiento'),
})
