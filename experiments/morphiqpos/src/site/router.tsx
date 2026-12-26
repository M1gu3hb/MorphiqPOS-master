import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent, type ReactNode, type Ref } from 'react'
import { flushSync } from 'react-dom'

import { cached } from '@/site/load'
import { momento } from '~/momentos'
import { PALETAS, TIEMPOS, type PaletaId } from '~/tokens'

import { preguntaAntes } from './antes-de-salir'
import { conectada } from './datos/encendido'
import { Todavia } from './datos/todavia'
import { llegaDe, pasa, releva, sabePasar } from './paso'
import { efectivo, seMueve } from './prefs'
import { esRuta, ORDEN_RUTAS, RUTAS, tituloDe, type RutaId } from './routes'
import { sentidoDe } from './sentido'

// El enrutador de MorphiqPOS: una sola página que sirve /morphiqpos y /morphiqpos/<sección> (reescritura en vercel.json).
//
// Cambiar de pantalla es una coreografía, no un corte: el gradiente empieza a fundirse hacia la paleta de la que llega en ese
// mismo instante, la que se va se queda a la vista hasta que la nueva ya se puede ver, y entonces se cruzan (site/paso.ts):
// una se va hacia un lado mientras la otra entra escalonada desde el contrario (site/sentido.ts). Con la transición «líquida»,
// el cambio lo hace un giro de página del kit Liquid Glass (experimento 002) teñido con la paleta nueva.

export const BASE = '/morphiqpos'

const oyentes = new Set<() => void>()
const avisar = () => oyentes.forEach((o) => o())
const suscribir = (cb: () => void) => {
  oyentes.add(cb)
  return () => void oyentes.delete(cb)
}

/** La pantalla de una dirección (/morphiqpos/mesas → «mesas»; lo que no es del POS, Inicio). */
export function claveDe(pathname: string): RutaId {
  const resto = pathname.startsWith(BASE) ? pathname.slice(BASE.length) : ''
  const k = resto.replace(/^\/+|\/+$/g, '').replace(/^index(\.html)?$/, '')
  return esRuta(k) ? k : ''
}

let clave: RutaId = typeof location === 'undefined' ? '' : claveDe(location.pathname)
/** La paleta de la pantalla: cambia al EMPEZAR a navegar, antes de que la pantalla nueva se monte. */
let paletaPantalla: PaletaId = RUTAS[clave].paleta
/** A dónde se va: cambia al EMPEZAR a navegar (la barra flotante marca el destino de inmediato). */
let rumbo: RutaId = clave
/** Una paleta que se asoma un momento (al pasar sobre una pantalla del índice) sin cambiar de pantalla. */
let asomo: PaletaId | null = null
/** Hay un giro líquido a medias: hasta que asienta no se acepta otro destino (queda pendiente). */
let enCamino = false
/** De qué pantalla se viene. */
let anterior: RutaId | null = null

export const hrefDe = (k: RutaId) => (k ? `${BASE}/${k}` : BASE)

/** La pantalla en la que se está, para lo que vive fuera de React. */
export const rutaActual = () => clave
/** Para lo que vive fuera de React (site/datos/ordenes-vivas.ts): avisa al cambiar de pantalla. */
export const alCambiarRuta = (o: () => void) => suscribir(o)
export const rutaAnterior = () => anterior

export function useRuta(): RutaId {
  return useSyncExternalStore(suscribir, () => clave, () => clave)
}

export function useRumbo(): RutaId {
  return useSyncExternalStore(suscribir, () => rumbo, () => rumbo)
}

const paletaVista = () => asomo ?? paletaPantalla

export function usePaletaPantalla(): PaletaId {
  return useSyncExternalStore(suscribir, paletaVista, paletaVista)
}

const paletaRuta = () => RUTAS[clave].paleta

/** La paleta de la pantalla que está puesta: la del vidrio, el acento y los bordes (`data-paleta`). Mientras se va a otra, la de
 * antes sigue a la vista y no cambia de color; el fondo sí empieza a fundirse desde el toque. */
export function usePaletaRuta(): PaletaId {
  return useSyncExternalStore(suscribir, paletaRuta, paletaRuta)
}

/** Asoma la paleta de otra pantalla en el FONDO (`null` la regresa). El vidrio y el acento siguen con la de la pantalla. */
export function asomar(p: PaletaId | null) {
  if (asomo === p) return
  asomo = p
  avisar()
}

/** El código de una pantalla, una sola vez: React lo lee con `use()` sin parpadear si ya llegó. */
export const cargar = (k: RutaId) => cached(`morphiqpos:${k}`, RUTAS[k].carga)

/** Empieza a bajar el código de una pantalla (al pasar el puntero o al enfocar su enlace). */
export function precargar(k: RutaId): Promise<void> {
  return cargar(k).then(
    () => {},
    () => {},
  )
}

// Cuál navegación es la vigente: si llegan dos seguidas, sólo la última asienta su pantalla (la otra, aunque su código
// llegue después, ya no es lo que se pidió). `urlEnVuelo`: la URL ya cambió pero la pantalla aún no; la siguiente la reemplaza
// en vez de apilar una entrada del historial a la que nunca se llegó a ver.
let vuelo = 0
let urlEnVuelo = false
let pendiente: RutaId | null = null
/** Desde dónde se abrió cada una: regresar ahí es salir de ella. */
const abiertaDesde = new Map<RutaId, RutaId>()
/** Dónde estaba el scroll en cada pantalla al irse: atrás lo recupera, ir hacia delante empieza arriba. */
const posiciones = new Map<RutaId, number>()
if (typeof history !== 'undefined' && 'scrollRestoration' in history) history.scrollRestoration = 'manual'

/** El aviso discreto para el lector de pantalla: una región `status` fuera de vista que dice a qué pantalla se llegó. */
function anunciar(titulo: string) {
  let r = document.getElementById('a-anuncio')
  if (!r) {
    r = document.createElement('div')
    r.id = 'a-anuncio'
    r.setAttribute('role', 'status')
    r.setAttribute('aria-live', 'polite')
    r.style.cssText = 'position:fixed;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap;pointer-events:none'
    document.body.appendChild(r)
  }
  r.textContent = ''
  window.setTimeout(() => void (r!.textContent = titulo), 60)
}

function asentar(k: RutaId, v: number, atras = false) {
  if (v !== vuelo) return
  urlEnVuelo = false
  const d = document.documentElement
  d.removeAttribute('data-primera')
  d.removeAttribute('data-saliendo')
  d.removeAttribute('data-paso-espera')
  if (k !== clave) anterior = clave
  flushSync(() => {
    clave = k
    // Si ya se pidió otro destino, la barra lo sigue marcando (no regresa un instante a esta pantalla).
    rumbo = pendiente ?? k
    asomo = null
    paletaPantalla = RUTAS[k].paleta
    avisar()
  })
  const titulo = tituloDe(k)
  document.title = titulo
  anunciar(titulo)
  window.scrollTo(0, atras ? (posiciones.get(k) ?? 0) : 0)
  // El foco no se queda en un enlace que ya no existe: va al contenido de la pantalla nueva.
  document.querySelector<HTMLElement>('main')?.focus({ preventScroll: true })
}

/** Mientras llega el código, la de antes se queda; si tarda más que esto, se hace un poco atrás y respira. */
const TARDA = 90

/**
 * La de antes sigue viva mientras llega la otra: si en ese rato se empezó algo que pide preguntar (una tarjeta en la
 * terminal), no se quita. Se queda, y se va cuando contesten que sí.
 */
function frena(k: RutaId, atras: boolean): boolean {
  if (!preguntaAntes(() => (atras ? history.back() : navegar(k)))) return false
  if (atras) history.pushState(null, '', hrefDe(clave))
  quedarse()
  return true
}

/** Con el código ya aquí, cruza la pantalla de ahora con la nueva. Tocar otra cosa a medio camino sólo cambia el destino. */
async function cruzar(k: RutaId, v: number, { desde, puerta, conHoja, atras = false }: { desde?: Element | null; puerta?: HTMLElement | null; conHoja?: boolean; atras?: boolean }) {
  const lenta = window.setTimeout(() => v === vuelo && document.documentElement.setAttribute('data-paso-espera', ''), TARDA)
  await precargar(k)
  clearTimeout(lenta)
  if (v !== vuelo) return
  if (frena(k, atras)) return
  const de = clave
  const sentido = sentidoDe(de, k, ORDEN_RUTAS, abiertaDesde.get(de))
  const cambia = () => {
    if (v === vuelo && !frena(k, atras)) asentar(k, v, atras)
  }
  if (sentido === 'entra') abiertaDesde.set(k, de)
  if (document.visibilityState !== 'visible') return cambia()
  if (atras) return releva(sentido, cambia)
  if (sabePasar()) return pasa({ sentido, desde, puerta, conHoja, cambia })
  // Un navegador que no sabe cruzarlas: salen las tarjetas de una y entran las de la otra.
  if (!seMueve()) return cambia()
  if (puerta) abrirPuerta(puerta)
  document.documentElement.setAttribute('data-saliendo', '')
  await esperar(TIEMPOS.salida)
  if (v === vuelo) llegaDe(sentido)
  cambia()
}

/** Sin animar nada: ya se vio. */
function ponerYa(k: RutaId, v: number) {
  llegaDe('ya')
  asentar(k, v, true)
}

/** Se pidió otra pantalla y, antes de llegar, la misma en la que se está: no se va a ningún lado. */
function quedarse() {
  vuelo++
  if (urlEnVuelo) history.replaceState(null, '', hrefDe(clave))
  urlEnVuelo = false
  rumbo = clave
  paletaPantalla = RUTAS[clave].paleta
  document.documentElement.removeAttribute('data-paso-espera')
  document.documentElement.removeAttribute('data-saliendo')
  avisar()
}

/** La puerta que se tocó no se va con las demás: se abre, un paso hacia el centro (app.css, `a-se-abre`). */
function abrirPuerta(puerta: HTMLElement) {
  const r = puerta.getBoundingClientRect()
  puerta.style.setProperty('--a-abre-x', `${((window.innerWidth / 2 - (r.left + r.width / 2)) * 0.14).toFixed(1)}px`)
  puerta.style.setProperty('--a-abre-y', `${((window.innerHeight / 2 - (r.top + r.height / 2)) * 0.14).toFixed(1)}px`)
  puerta.setAttribute('data-se-abre', '')
}

const esperar = (ms: number) => new Promise<void>((listo) => window.setTimeout(listo, ms))

/**
 * Pone una pantalla sin coreografía y sin apilar historial: al entrar con el PIN (la revelación ya es la
 * transición) y cuando alguien llega a una pantalla que no es de su rol.
 */
export function ponerRuta(k: RutaId) {
  // El título se pone siempre: la entrada lo deja en «Entrar» aunque la pantalla sea la misma.
  document.title = tituloDe(k)
  if (k === clave && rumbo === k) return
  vuelo++
  pendiente = null
  urlEnVuelo = false
  enCamino = false
  history.replaceState(null, '', hrefDe(k))
  if (k !== clave) anterior = clave
  clave = k
  rumbo = k
  asomo = null
  paletaPantalla = RUTAS[k].paleta
  document.documentElement.removeAttribute('data-saliendo')
  document.documentElement.removeAttribute('data-paso-espera')
  avisar()
}

/** Va a otra pantalla. `desde` es el control presionado: de ahí nace el giro de la transición líquida. */
export function navegar(k: RutaId, desde?: Element | null) {
  if (!conectada(k)) throw new Todavia(k, `«${RUTAS[k].titulo}» todavía no está lista`, 'Aún no trabaja con el servidor. Lo que hiciste hasta aquí sigue igual.')
  // Con un giro líquido a medias, el último destino pedido se guarda y se va ahí al terminar (no se pierde ni se apila).
  if (enCamino) {
    if (k === rumbo) return
    pendiente = k
    rumbo = k
    avisar()
    return
  }
  if (k === clave) {
    // Se arrepintió antes de llegar: se queda donde está.
    if (rumbo !== clave) quedarse()
    return
  }
  // Ya se va para allá.
  if (urlEnVuelo && k === rumbo) return
  if (preguntaAntes(() => navegar(k, desde))) return
  posiciones.set(clave, window.scrollY)
  momento('pantalla', { desde })
  const { movimiento, transicion, tema, paleta } = efectivo()
  const v = ++vuelo
  // Una hoja abierta no viaja a la otra pantalla: se cierra ya, con su propia salida, a la par de las tarjetas.
  const hoja = desde?.closest<HTMLDialogElement>('dialog[open]')
  hoja?.close()
  // El giro líquido del kit se dibuja debajo de la capa superior del navegador, que es donde vive una
  // hoja modal: si el control estaba en una, el giro nace de la parada de la pantalla destino en la barra.
  // La puerta de una pantalla (una tarjeta de Inicio, `data-abre`): la transición nace de la tarjeta entera.
  const puerta = desde?.hasAttribute('data-abre') ? (desde.closest('.a-hueco')?.querySelector<HTMLElement>(':scope > .a-cristal') ?? null) : null
  const origen = hoja ? document.querySelector(`[data-nav] a[href="${hrefDe(k)}"]`) : (puerta ?? desde)
  const empujar = () => {
    if (urlEnVuelo) history.replaceState(null, '', hrefDe(k))
    else history.pushState(null, '', hrefDe(k))
    urlEnVuelo = true
  }
  rumbo = k
  asomo = null
  avisar()
  if (transicion !== 'liquida' || !origen?.isConnected || !seMueve()) {
    // El fondo empieza a fundirse ya.
    paletaPantalla = RUTAS[k].paleta
    avisar()
    empujar()
    return void cruzar(k, v, { desde: origen, puerta, conHoja: !!hoja })
  }
  const codigo = precargar(k)
  enCamino = true
  const fin = () => {
    enCamino = false
    const sigue = pendiente
    pendiente = null
    if (!sigue) return
    if (sigue !== clave) window.setTimeout(() => navegar(sigue), 0)
    else if (rumbo !== clave) {
      rumbo = clave
      avisar()
    }
  }
  const colores = PALETAS[paleta ?? RUTAS[k].paleta][tema].malla
  import('@/originals/fx').then(
    ({ turn }) => {
      empujar()
      // El giro dura varios cientos de ms: hasta que asienta no se acepta otro destino (queda pendiente).
      turn(origen, {
        tone: 'marca',
        colors: [colores[1], colores[2], colores[4], colores[3]],
        work: codigo,
        change: () => {
          // La pantalla nueva se monta con el giro a medias: su construcción por secciones espera un poco (`data-giro`,
          // partes/construccion.css) para verse mientras la ola la destapa y no debajo de la foto de la anterior.
          document.documentElement.setAttribute('data-giro', '')
          window.setTimeout(() => document.documentElement.removeAttribute('data-giro'), 1500)
          llegaDe()
          asentar(k, v)
          fin()
        },
      })
      // Si el giro no pudo ni empezar y `work` falló, `change` nunca corre: no dejar la navegación colgada.
      void codigo.then(() => esperar(2500)).then(() => enCamino && v === vuelo && fin())
    },
    () => {
      empujar()
      codigo.then(() => asentar(k, v)).finally(fin)
    },
  )
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', (e) => {
    const k = claveDe(location.pathname)
    if (k === clave) {
      if (rumbo !== clave) quedarse()
      return
    }
    // «Atrás» ya cambió la dirección: se regresa a la de esta pantalla mientras contestan.
    if (!enCamino && preguntaAntes(() => history.back())) return history.pushState(null, '', hrefDe(clave))
    posiciones.set(clave, window.scrollY)
    momento('pantalla')
    const v = ++vuelo
    pendiente = null
    urlEnVuelo = false
    rumbo = k
    paletaPantalla = RUTAS[k].paleta
    avisar()
    // El teléfono ya enseñó la de atrás al deslizar desde la orilla: animarla otra vez sería verla dos veces.
    if ((e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) return void precargar(k).then(() => v === vuelo && !frena(k, true) && ponerYa(k, v))
    void cruzar(k, v, { atras: true })
  })
}

type EnlaceProps = { a: RutaId; children: ReactNode; ref?: Ref<HTMLAnchorElement> } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>

/** Un enlace a otra pantalla del POS: navega con la coreografía y precarga al acercarse. */
export function Enlace({ a, children, onClick, onPointerEnter, onFocus, ...resto }: EnlaceProps) {
  const actual = useRuta() === a
  const pulsar = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navegar(a, e.currentTarget)
  }
  return (
    <a
      href={hrefDe(a)}
      aria-current={actual ? 'page' : undefined}
      onClick={pulsar}
      onPointerEnter={(e) => {
        onPointerEnter?.(e)
        void precargar(a)
      }}
      onFocus={(e) => {
        onFocus?.(e)
        void precargar(a)
      }}
      {...resto}
    >
      {children}
    </a>
  )
}
