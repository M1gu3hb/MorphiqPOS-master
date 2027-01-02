import type { LogoDelNegocio } from '@morphiqpos/contracts'

import { negocio, type LogoNegocio } from '~/data/negocio'
import { avisar } from '~/ui/aviso'

import { piezasDelLogo, traerLogo } from '../logo-negocio'
import { ponerDelNegocio, ponerLogoDelNegocio, type AlGuardar } from '../negocio-vivo'
import { alSoltarFila } from './fila'
import { hayImagenes } from './hay-imagenes'
import { cuandoLlegueElLogo, loDelServidor, pintarLugar, tocados } from './lugar'
import { FalloMotor } from './motor'
import { subirImagen } from './subir-imagen'

// EL LOGO, EN TODOS LOS APARATOS. El que se pone aquí se ve ya, se sube por su lado y luego se guarda con lo demás del negocio
// (datos/negocio-del-motor.ts). El que pusieron en otro se baja una vez y se queda en éste: así el ticket y la entrada lo llevan aunque no
// haya red. El que sólo estaba aquí, aquí sigue hasta que alguien lo ponga en todos.

/** `listo`: a quién se le dice cómo quedó. */
type Van = { logo: LogoNegocio; listo?: AlGuardar; suelta: () => void; insiste: () => void }
let subiendo: Van | null = null
/** La dirección del que se está bajando. */
let bajando = ''

/** El que se acaba de poner aquí, y todavía no tiene dirección. */
export function logoPorSubir(): LogoNegocio | null {
  const { logo } = negocio()
  return hayImagenes() && tocados.has('logo') && logo && !logo.de ? logo : null
}

function soltarLogo() {
  subiendo?.suelta()
  subiendo = null
}

/**
 * Si hay uno nuevo empieza a subirlo, y cuando llegó lo manda `guardar`. Cierto si a `listo` se le dirá al final cómo quedó: acaba de empezar, o
 * ya iba y no se cambió nada más (`solo`).
 */
export function subirLogo(guardar: (listo?: AlGuardar) => void, listo: AlGuardar | undefined, solo: boolean): boolean {
  const logo = logoPorSubir()
  if (subiendo && subiendo.logo === logo) {
    if (!solo) return false
    subiendo.listo = listo
    subiendo.insiste()
    return true
  }
  // Puso otro, lo quitó o lo deshizo: el que iba ya no hace falta.
  soltarLogo()
  if (!logo) return false
  const este: Van = { logo, listo, suelta: () => {}, insiste: () => {} }
  subiendo = este
  void sube(este).then(
    (direccion) => {
      if (subiendo !== este) return
      subiendo = null
      if (direccion === null || negocio().logo !== logo) return
      ponerDelNegocio({ logo: { ...logo, de: direccion } })
      guardar(este.listo)
    },
    (e: unknown) => {
      if (subiendo !== este) return
      subiendo = null
      tocados.delete('logo')
      avisar({ titulo: 'El logo no se guardó', detalle: (e instanceof FalloMotor && e.message) || 'Prueba otra vez, o con otra imagen.', tono: 'alerta' })
      este.listo?.(null)
      // Si el negocio tiene otro, es el que se ve.
      pintarLugar()
      if (!(e instanceof FalloMotor)) throw e
    },
  )
  return true
}
async function sube(este: Van): Promise<string | null> {
  const piezas = await piezasDelLogo(este.logo)
  if (subiendo !== este) return null
  const subida = subirImagen('logo', piezas, { que: 'el logo', alEsperar: () => subiendo === este && este.listo?.(false) })
  Object.assign(este, { suelta: subida.suelta, insiste: subida.insiste })
  return subida.listo
}

/** El que tiene el negocio. Si no se pudo bajar se queda el de antes, y se intenta otra vez cuando se vuelva a preguntar. */
async function llego(texto: string): Promise<void> {
  const { logo, logoConNombre } = negocio()
  if (!texto) {
    if (logo?.de) ponerLogoDelNegocio(null, logoConNombre)
    return
  }
  const { direccion, forma, formaTinta, seLee, conNombre } = JSON.parse(texto) as LogoDelNegocio
  if (logo?.de === direccion) return ponerDelNegocio({ logoConNombre: conNombre })
  if (bajando === direccion) return
  bajando = direccion
  const puntos = await traerLogo(direccion).catch(() => null)
  if (bajando === direccion) bajando = ''
  // Mientras bajaba pusieron otro, aquí o allá.
  if (!puntos || tocados.has('logo') || loDelServidor().logo !== texto) return
  ponerLogoDelNegocio({ ...puntos, forma, formaTinta, seLee, de: direccion }, conNombre)
}

/** Una vez, al abrir la página. */
export function prepararLogo() {
  cuandoLlegueElLogo((texto) => void llego(texto))
  alSoltarFila(soltarLogo)
}
