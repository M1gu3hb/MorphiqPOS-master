import type { HorarioDelNegocio, LogoDelNegocio, NegocioEnPantalla, SesionEnPantalla } from '@morphiqpos/contracts'

import { FOTOS_DE_LA_CARTA, type Negocio } from '~/data/negocio'
import { DE_FABRICA } from '~/data/papel'
import { papelElegido, ponerPapel } from '~/ui/impresora'

import { negocio, ponerDelNegocio } from '../negocio-vivo'
import { ajustesPapel, ponerMensaje } from '../papel-negocio'
import { MOTOR } from './encendido'
import { hayImagenes, ponerHayImagenes } from './hay-imagenes'
import { esUnLado, ponerDemostracion } from './lado'

// De qué restaurante es este aparato, con el motor encendido, y lo que ese restaurante dice de sí mismo: cómo se llama, dónde
// está, su teléfono, el mensaje de su ticket, de qué ancho es su rollo, su meta del día, su logo y cómo se ven sus fotos. Se recuerda aquí, menos la meta (no es secreto: es el letrero de la
// calle y su ticket) para que la entrada y el primer papel lo digan desde antes de que conteste el servidor. En un aparato donde
// nadie ha entrado no se sabe, y la entrada enseña sólo la hora.

const CLAVE = 'morphiqpos-lugar'

/**
 * `meta`: en centavos; cero, no la ha puesto o a quien está no le toca verla. `logo`: como lo escribe `textoDelLogo`; vacío, no tiene. El logo y
 * las `fotos` (cómo se ven en Tomar orden) son de todos sólo donde el servidor guarda imágenes.
 */
export type DatoDelNegocio = 'nombre' | 'domicilio' | 'telefono' | 'mensaje' | 'ancho' | 'metaDia' | 'logo' | 'fotos'
/**
 * `demostracion`: en cuál de los dos negocios de la demostración está (datos/lado.ts). Vacío: no es de demostración. `imagenes`: con algo, el
 * servidor las guarda (datos/hay-imagenes.ts).
 */
type Lugar = Readonly<Record<DatoDelNegocio | 'sucursal' | 'demostracion' | 'imagenes', string>>
const NADA: Lugar = { sucursal: '', demostracion: '', nombre: '', domicilio: '', telefono: '', mensaje: DE_FABRICA.mensaje, ancho: '80', metaDia: '0', logo: '', fotos: 'sin', imagenes: '' }

/** Lo último que dijo el servidor. */
let aqui: Lugar = NADA
/** La versión de lo que llegó: el pulso trae la de ahora (datos/vigia.ts). */
let version = ''
export const versionDeAqui = () => version
export const loDelServidor = () => aqui
/** A qué horas abre cada día. Nulo: no lo ha puesto, o todavía no llega. */
let horario: HorarioDelNegocio | null = null
export const elHorarioDeAqui = () => horario
/** Lo que decide qué falta configurar (datos/portada-viva.ts). Nulo: todavía no llega. */
export type LoPuesto = Readonly<{ domicilio: boolean; /** Nulo: a quien está no le toca. */ portal: boolean | null }>
let puesto: LoPuesto | null = null
export const loPuestoAqui = () => puesto
const oyen = new Set<() => void>()
export function alCambiarLoPuesto(f: () => void) {
  oyen.add(f)
  return () => void oyen.delete(f)
}
function ponerLoPuesto(p: LoPuesto | null) {
  if (JSON.stringify(p) === JSON.stringify(puesto)) return
  puesto = p
  oyen.forEach((f) => f())
}
/** Lo que se cambió en esta pantalla y el servidor todavía no tiene (datos/negocio-del-motor.ts): lo que llega no lo pisa. */
export const tocados = new Set<DatoDelNegocio>()

const seOlvida = new Set<() => void>()
/** Lo que cada pantalla suelta cuando se va quien la usaba. */
export const alOlvidar = (f: () => void) => void seOlvida.add(f)
/**
 * Alguien sale, entra otra persona o el servidor dijo que no: lo que no se guardó no se queda pintado, ni sale con la sesión de otro. `menos`:
 * lo que todavía va en camino, por su lado.
 */
export function olvidarLoTocado(menos: readonly DatoDelNegocio[] = []) {
  seOlvida.forEach((f) => f())
  tocados.clear()
  menos.forEach((d) => tocados.add(d))
  pintarLugar()
}

export const limpio = (t: string) => t.trim()
export const enPantalla = (d: DatoDelNegocio): string => (d === 'mensaje' ? ajustesPapel().mensaje : d === 'ancho' ? papelElegido() : d === 'logo' ? logoALaVista(negocio()) : String(negocio()[d]))

const aprox = (forma: number) => Math.round(forma * 10_000) / 10_000
/** Para compararlo y recordarlo: siempre con las mismas palabras y en el mismo orden. */
const textoDelLogo = ({ direccion, forma, formaTinta, seLee, conNombre }: LogoDelNegocio) => JSON.stringify({ direccion, forma: aprox(forma), formaTinta: aprox(formaTinta), seLee, conNombre } satisfies LogoDelNegocio)
/** El que no se ha subido va sin dirección. */
const logoALaVista = ({ logo, logoConNombre }: Negocio) => (logo ? textoDelLogo({ ...logo, direccion: logo.de ?? '', conNombre: logoConNombre }) : '')
/** Cómo se trae y se pone el que llegó: lo sabe datos/logo-del-motor.ts. */
let alLlegarElLogo: ((texto: string) => void) | null = null
export const cuandoLlegueElLogo = (f: typeof alLlegarElLogo) => void (alLlegarElLogo = f)

/** Alguien tiene el cursor en uno de esos datos. */
const escribiendo = () => {
  const c = document.activeElement
  return c?.tagName === 'INPUT' && c.closest('.ng, .tk') !== null
}
let alSoltar = false

/** Lo del servidor, a la vista: menos lo que se está cambiando aquí, y nunca debajo del cursor de quien escribe. */
export function pintarLugar() {
  if (escribiendo()) {
    if (alSoltar) return
    alSoltar = true
    document.addEventListener('focusout', () => ((alSoltar = false), pintarLugar()), { once: true })
    return
  }
  const cambio = (d: DatoDelNegocio) => !tocados.has(d) && limpio(enPantalla(d)) !== aqui[d]
  ponerDelNegocio({ sucursal: aqui.sucursal, ...Object.fromEntries((['nombre', 'domicilio', 'telefono'] as const).filter(cambio).map((d) => [d, aqui[d]])) })
  if (cambio('metaDia')) ponerDelNegocio({ metaDia: Number(aqui.metaDia) })
  if (cambio('mensaje')) ponerMensaje(aqui.mensaje)
  if (cambio('ancho')) ponerPapel(aqui.ancho === '58' ? '58' : '80')
  if (!hayImagenes()) return
  if (cambio('fotos')) ponerDelNegocio({ fotos: FOTOS_DE_LA_CARTA.find((x) => x === aqui.fotos) ?? 'sin' })
  if (cambio('logo')) alLlegarElLogo?.(aqui.logo)
}

function poner(l: Lugar) {
  aqui = l
  decirElLado()
  ponerHayImagenes(aqui.imagenes !== '')
  pintarLugar()
  try {
    const { metaDia: _, ...seRecuerda } = aqui
    localStorage.setItem(CLAVE, JSON.stringify(seRecuerda))
  } catch {
    // Sin almacenamiento, se vuelve a saber cuando alguien entre.
  }
}

const decirElLado = () => ponerDemostracion({ lado: esUnLado(aqui.demostracion) ? aqui.demostracion : null })

/** Lo que contesta la sesión. Si es otro restaurante u otra sucursal, lo que se sabía del de antes no vale. */
export function ponerLugar({ negocio: nombre, sucursal, demostracion }: Pick<SesionEnPantalla, 'negocio' | 'sucursal' | 'demostracion'>) {
  const suya = sucursal ?? ''
  if (aqui.nombre !== nombre || aqui.sucursal !== suya) {
    horario = null
    ponerLoPuesto(null)
  }
  poner({ ...(aqui.nombre === nombre && aqui.sucursal === suya ? aqui : { ...NADA, nombre, sucursal: suya }), demostracion: demostracion ?? '' })
}
/** Con qué se ven sus aparatos: lo pone datos/apariencia-viva.ts. */
let alLlegarLaApariencia: ((son: NegocioEnPantalla['apariencia']) => void) | null = null
export const cuandoLlegueLaApariencia = (f: typeof alLlegarLaApariencia) => void (alLlegarLaApariencia = f)
export function llegoDelNegocio({ nombre, direccion, telefono, papel, ...suyo }: NegocioEnPantalla) {
  version = suyo.version
  alLlegarLaApariencia?.(suyo.apariencia)
  horario = suyo.horario ?? null
  ponerLoPuesto({ domicilio: !!direccion, portal: suyo.portalPuesto ?? null })
  poner({ sucursal: aqui.sucursal, demostracion: aqui.demostracion, nombre, domicilio: direccion ?? '', telefono: telefono ?? '', mensaje: papel.mensaje, ancho: String(papel.anchoMm), metaDia: String(suyo.metaDiaCentavos ?? 0), logo: suyo.logo ? textoDelLogo(suyo.logo) : '', fotos: suyo.fotos ?? 'sin', imagenes: suyo.imagenes ? 'si' : '' })
}
/** Lo que el servidor acaba de guardar. */
export const quedoDelNegocio = (cambio: Partial<Lugar>) => poner({ ...aqui, ...cambio })

/** Antes de pintar: lo que se recuerda, o nada; nunca el restaurante de muestra. */
export function recordarLugar() {
  if (!MOTOR) return
  let l: Partial<Record<keyof Lugar, unknown>> = {}
  try {
    l = (JSON.parse(localStorage.getItem(CLAVE) ?? 'null') as typeof l | null) ?? {}
  } catch {
    // Lo guardado no se entiende: como si no hubiera.
  }
  aqui = Object.fromEntries(Object.entries(NADA).map(([k, nada]) => [k, typeof l[k as keyof Lugar] === 'string' ? l[k as keyof Lugar] : nada])) as Lugar
  decirElLado()
  ponerHayImagenes(aqui.imagenes !== '')
  pintarLugar()
}
