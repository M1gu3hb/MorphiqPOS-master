import { ponerCajasOtraVez } from './cajas-vivas'
import { arreglarTerminal, cambiarBilletes, contarCaja, darPropinas, devolverCaja, firmarCorte, ponerleDueno, reabrirCaja } from './comandos/caja'
import { tarjetaNoPaso } from './comandos/cobrar'
import { buscarPistas, corteVivo, sacadoDelMotor, soltarCerrada, traerCorte, ultimoMovimiento } from './corte-vivo'
import { elEquipo, traerEquipo } from './mesas-vivas'
import { laTieneEsteAparato, referenciaDe } from './tarjeta-viva'

// Lo que la caja y su corte sólo pueden hacer con el motor, junto y en un solo lugar: las pantallas preguntan `if (delMotor)`. Sin él es
// `null` y nada de esto queda en el armado. Se pregunta aquí mismo, y no con `MOTOR`, para que el armado lo pueda quitar.
export const delMotor =
  typeof __MOTOR__ !== 'undefined' && __MOTOR__
    ? { arreglarTerminal, buscarPistas, cambiarBilletes, contarCaja, corteVivo, darPropinas, devolverCaja, elEquipo, firmarCorte, laTieneEsteAparato, ponerCajasOtraVez, ponerleDueno, reabrirCaja, referenciaDe, sacado: sacadoDelMotor, soltarCerrada, tarjetaNoPaso, traerCorte, traerEquipo, ultimoMovimiento }
    : null
