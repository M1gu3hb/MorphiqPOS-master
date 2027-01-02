import type { SesionEnPantalla } from '@morphiqpos/contracts'

import { alCambiarConexion, hayRed } from '../idavuelta'
import type { Puerta } from './acceso'
import { empezarAvisos } from './avisos-vivos'
import { empezarCajas, olvidarCajas, traerCajas } from './cajas-vivas'
import { empezarCorte } from './corte-vivo'
import { empezarTickets } from './tickets-vivos'
import { olvidarEspejo } from './espejo'
import { olvidarGestos } from './gesto'
import { esDelOtroLado } from './lado'
import { olvidarLoTocado, ponerLugar } from './lugar'
import { empezarCocina, olvidarCocina } from './cocina-viva'
import { empezarSalon, olvidarSalon, traerMesas } from './mesas-vivas'
import { empezarLlevar } from './llevar-vivos'
import { FalloMotor, pedir, SIN_RESPUESTA } from './motor'
import { empezarClientes } from './clientes-vivos'
import { empezarFrecuentes, olvidarFrecuentes } from './frecuentes-vivos'
import { empezarOrdenes, olvidarOrdenes } from './ordenes-vivas'
import { empezarPersonas } from './personas-vivas'
import { personaDeSesion } from './puestos'
import { empezarVenta } from './ventas-vivas'

// LA PUERTA CON EL MOTOR: el PIN lo compara el servidor, que además abre y cierra la sesión (una cookie que la pantalla no
// ve). Lo que no sea «ese PIN no es de nadie» se dice en la línea donde la entrada ya da sus avisos.

// Entrar y salir van en fila: si la respuesta de «salir» llegara después de la de «entrar», borraría la cookie recién puesta.
let fila: Promise<unknown> = Promise.resolve()
export function enFila<T>(hacer: () => Promise<T>): Promise<T> {
  const esta = fila.then(hacer)
  fila = esta.catch(() => undefined)
  return esta
}

/**
 * Se salió sin red: la sesión sigue abierta en el servidor hasta que se le pueda avisar, o hasta que entre alguien más. Se
 * anota en el aparato: aunque se cierre la pestaña, se cierra la próxima vez que se abra.
 */
const CLAVE = 'morphiqpos-por-cerrar'
let sinDisco = false
const porCerrar = {
  hay: () => {
    try {
      return localStorage.getItem(CLAVE) !== null
    } catch {
      return sinDisco
    }
  },
  anotar: (si: boolean) => {
    try {
      if (si) localStorage.setItem(CLAVE, '1')
      else localStorage.removeItem(CLAVE)
    } catch {
      sinDisco = si // Sin almacenamiento, sólo lo sabe esta página.
    }
  },
}
/** Quien entró por última vez en esta página. */
let ultima = ''
/** Lo más que la entrada espera a las mesas y la caja para enseñarlas ya puestas (ms). */
const CON_MESAS = 600

/** Las demás pestañas de este aparato comparten la cookie: al entrar o salir en una, las otras vuelven a preguntar. */
let canal: BroadcastChannel | null = null
export function alCambiarEnOtraPestana(hacer: () => void) {
  canal?.addEventListener('message', hacer)
  return () => canal?.removeEventListener('message', hacer)
}

/** La cookie de este aparato ya es otra: que pregunten de quién es. */
export const avisarALasOtras = () => canal?.postMessage('entró')

/** Por qué no se pudo entrar, en la línea donde la entrada ya da sus avisos. Sin texto: ese PIN no es de nadie. */
export function porQueNo(e: unknown): string | undefined {
  if (!(e instanceof FalloMotor)) return 'No se pudo entrar. Prueba otra vez'
  if (e.codigo === 'NO_AUTENTICADO') return undefined
  if (e.codigo === SIN_RESPUESTA) return hayRed() ? 'No contesta el servidor. Prueba otra vez' : 'Sin conexión. Escríbelo otra vez al volver'
  if (e.codigo === 'DEMASIADOS_INTENTOS') return `Demasiados intentos. Espera ${cuanto(e.esperaSegundos ?? 60)}`
  // Venció el código con que se abre el sitio: al recargar, lo vuelve a pedir.
  if (e.codigo === 'SIN_PERMISO') return 'Falta el código del sitio. Recarga la página'
  return 'No se pudo entrar. Prueba otra vez'
}

function cuanto(segundos: number) {
  if (segundos < 60) return `${Math.max(1, Math.ceil(segundos))} s`
  const min = Math.ceil(segundos / 60)
  return min < 90 ? `${min} min` : `${Math.ceil(min / 60)} horas`
}

export const servidor: Puerta = {
  async probarPin(pin) {
    try {
      const { datos } = await enFila(() => pedir<SesionEnPantalla>('entrar', { pin }))
      // Al entrar alguien, el servidor cierra la sesión anterior de este aparato.
      porCerrar.anotar(false)
      const persona = personaDeSesion(datos)
      if (!persona) {
        servidor.cerrarSesion()
        return { persona: null, aviso: 'Tu puesto todavía no tiene pantalla aquí' }
      }
      olvidarEspejo()
      // La carta que recuerda la pestaña es de la pareja: sus platillos son otros.
      if (esDelOtroLado(datos.demostracion)) olvidarOrdenes()
      ponerLugar(datos)
      avisarALasOtras()
      empezarSalon(persona)
      empezarCajas(persona)
      empezarVenta()
      empezarCorte(persona)
      empezarTickets(persona)
      empezarPersonas(persona)
      empezarClientes()
      empezarFrecuentes(persona)
      empezarOrdenes(persona)
      empezarLlevar()
      empezarCocina(persona)
      empezarAvisos()
      // Lo que se le quedó a medias a otra persona no se le enseña a ésta. A la misma sí: su sesión pudo vencer a la mitad.
      if (ultima !== persona.id) olvidarGestos()
      ultima = persona.id
      // Si algo sale mal aquí no se pierde: el vigía las vuelve a pedir en cuanto se monta el POS, y es quien lo dice.
      if (persona.rol !== 'cocina') await Promise.race([Promise.allSettled([traerMesas(), traerCajas()]), new Promise((listo) => window.setTimeout(listo, CON_MESAS))])
      return { persona }
    } catch (e) {
      return { persona: null, aviso: porQueNo(e) }
    }
  },
  cerrarSesion() {
    olvidarEspejo()
    olvidarOrdenes()
    olvidarLoTocado()
    empezarLlevar()
    olvidarSalon()
    olvidarCajas()
    empezarCorte(null)
    empezarTickets(null)
    empezarPersonas(null)
    empezarClientes()
    olvidarFrecuentes()
    olvidarCocina()
    empezarAvisos()
    olvidarGestos()
    porCerrar.anotar(true)
    void enFila(async () => {
      if (!porCerrar.hay()) return
      await pedir('salir')
      porCerrar.anotar(false)
      canal?.postMessage('salió')
    }).catch(() => undefined) // Sin red: lo repite lo de abajo.
  },
}
/** Una vez, al abrir la página: se oye a las otras pestañas y se cierra lo que quedó por cerrar (ahora, o al volver la red). */
export function prepararAcceso() {
  if (typeof BroadcastChannel !== 'undefined') canal = new BroadcastChannel('morphiqpos-sesion')
  const pendiente = () => porCerrar.hay() && hayRed() && servidor.cerrarSesion()
  alCambiarConexion(pendiente)
  pendiente()
}
