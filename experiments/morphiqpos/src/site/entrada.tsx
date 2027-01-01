import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { LARGO_PIN, ROLES, type Persona } from '~/data/personal'
import { useEquipo } from '~/site/equipo'
import { horaDelTurno, NEGOCIO } from '~/data/restaurante'
import { veloFondo } from '~/fondo/fondo'
import { momento } from '~/momentos'
import { CARGA, CURVAS, PUERTA } from '~/tokens'
import { cx, vars } from '~/ui/base'
import { Teclado } from '~/ui/entradas'
import { LogoMorphiq, SIMBOLO_EN_FULL } from '~/ui/logo'

import { iconoListo, soltarCarga } from './carga'
import { probarPin, type Acceso } from './datos/acceso'
import { MOTOR } from './datos/encendido'
import { asentar, cerrar, entrar, medirSitios, puerta, repetido, usePuerta, type Sitios } from './persona'
import { prefs, seMueve } from './prefs'
import { claveDe, ponerRuta, precargar } from './router'
import { cabeEn } from './ajena'
import { CASA, type RutaId } from './routes'

// LA ENTRADA: el POS abre con un PIN de cuatro dígitos. No es un formulario: es una puerta.
//
// · Pregunta («¿Quién entra?») y, con el cuarto dígito, ya sabe a quién saludar: cada PIN es de una persona.
// · Cada dígito contesta con su cifra (un instante, luego se vuelve una cuenta), con su tecla (que sube de tono
//   con cada una), con un toque en la mano y con el fondo: el gradiente, que asoma detrás del teclado como luz por
//   debajo de una puerta, se abre un poco más.
// · Si el PIN no es de nadie, las cuentas tiemblan y se vacían, la luz se recoge y la línea de abajo lo dice con
//   las mismas letras de siempre. Nada se pone rojo.
// · Si abre, nada desaparece: las cuatro cuentas se funden en una gota que viaja a ser la marca de la navegación;
//   el logo va a su lugar en la cabecera; el saludo, a la ficha de quien entró; la placa del teclado crece hasta
//   ser el lienzo de la pantalla, y el gradiente se abre desde ella con su sonido. Es una sola animación
//   (tokens.ts → PUERTA). Salir es la misma, al revés.
// · En «calma» (y con «reducir movimiento»): un fundido. Nada viaja.
//
// Es interfaz, no seguridad: la pista de abajo enseña los PIN de prueba (site/persona.ts).
//
// Con el motor encendido el PIN lo compara el servidor (site/datos/acceso.ts). El gesto es el mismo; sólo cambia que entre
// el cuarto dígito y lo que sigue se espera su respuesta. Lo que no sea «ese PIN no es de nadie» (sin red, demasiados
// intentos) lo dice la misma línea, y la pista no enseña a nadie.

/** Cuánto asoma el gradiente con la puerta cerrada, según cómo se abre; cada dígito lo abre otro poco. */
const REPOSO = { iris: 0.2, domo: 0.21, cortina: 0.2, fundido: 0.16 } as const
const POR_DIGITO = 0.03
/** Los semitonos de cada dígito: cuatro pasos que suben y quedan esperando el acorde de entrar. */
const TONOS = [0, 2, 4, 7]
/** Lo que se ve la cifra antes de volverse cuenta (ms). */
const CIFRA_A_LA_VISTA = 560
/** Lo que alcanza a verse el cuarto dígito antes de que pase lo que sigue (ms). */
const CUARTO_A_LA_VISTA = 200
/** Si el servidor tarda más que esto en contestar, la línea lo dice (ms). */
const YA_TARDA = 1200
/** Al teclearse solo (la pista, o «Repetir la entrada»): el ritmo de una mano (ms entre dígitos). */
const RITMO = 150

const modoVelo = () => (prefs().movimiento === 'calma' ? 'fundido' : prefs().revelacion)
const centro = (el: Element | null) => {
  const r = el?.getBoundingClientRect()
  return r && r.width ? { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight } : { x: 0.5, y: 0.58 }
}
/** Deja el gradiente asomando lo que toca con `digitos` escritos. */
function asomar(digitos: number, ms: number, desde: Element | null) {
  const modo = modoVelo()
  veloFondo(REPOSO[modo] + digitos * POR_DIGITO, ms, { modo, ...centro(desde) })
}

/** Antes de montar nada: si la puerta está cerrada, el fondo nace en papel y la luz llega con la entrada. */
export function prepararPuerta() {
  if (puerta().fase === 'cerrada') veloFondo(0, 0, { modo: modoVelo(), x: 0.5, y: 0.58 })
}

const esperar = (ms: number) => new Promise<void>((listo) => window.setTimeout(listo, ms))
const dosCuadros = () => new Promise<void>((listo) => requestAnimationFrame(() => requestAnimationFrame(() => listo())))

/** La hora del POS (la del turno de ejemplo, en 24 h), no la del reloj: al entrar no salta. */
function useHora() {
  const [hora, setHora] = useState(horaDelTurno)
  useEffect(() => {
    const id = window.setInterval(() => setHora(horaDelTurno()), 20_000)
    return () => window.clearInterval(id)
  }, [])
  return hora
}

// ─── Los vuelos ─────────────────────────────────────────────────────────────

type Vuelo = { ms: number; reves?: boolean; ancla?: 'centro' | 'inicio'; seVa?: boolean; nace?: boolean }

/** Lleva una pieza a ocupar `a` (misma altura, mismo sitio), o la trae desde ahí (`reves`). Con `seVa`, se funde al llegar. */
function volar(el: HTMLElement | null, a: DOMRect | null, { ms, reves, ancla = 'centro', seVa }: Vuelo) {
  if (!el) return
  if (!a || !a.width || !a.height) {
    // Sin dónde aterrizar (una pieza que esta pantalla no tiene): se funde en su sitio.
    el.animate(reves ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }], { duration: ms * 0.5, easing: CURVAS.salida, fill: 'both' })
    return
  }
  const r = el.getBoundingClientRect()
  const s = a.height / r.height
  const dx = ancla === 'inicio' ? a.left - r.left : a.left + a.width / 2 - (r.left + r.width / 2)
  const dy = a.top + a.height / 2 - (r.top + r.height / 2)
  el.style.transformOrigin = ancla === 'inicio' ? 'left center' : 'center'
  const lejos = { transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: seVa ? 0 : 1 }
  const cerca = { transform: 'translate(0, 0) scale(1)', opacity: 1 }
  // Lo que se funde lo hace en el último tercio: casi todo el viaje se ve entero.
  const medio = seVa ? [{ opacity: 1, offset: reves ? 0.38 : 0.62 }] : []
  el.animate(reves ? [lejos, ...medio, cerca] : [cerca, ...medio, lejos], { duration: ms, easing: CURVAS.vaiven, fill: 'both' })
}

/**
 * El logo. Se dibuja del tamaño que tiene allá y se achica aquí, así llega nítido y al relevo nada salta. A la barra
 * plegada, donde sólo está el símbolo, viaja con el suyo justo a la medida de aquél y el nombre se funde en el camino.
 * Con `nace`, viene del ícono de la carga (site/carga.ts): aparece sobre su símbolo y el nombre sale de él al llegar.
 */
function volarLogo(el: HTMLElement | null, a: DOMRect | null, { ms, reves, nace }: Vuelo) {
  const dibujo = el?.firstElementChild as HTMLElement | null
  if (!el || !dibujo || !a || !a.width || !a.height) return volar(el, a, { ms, reves })
  const r = el.getBoundingClientRect()
  const solo = a.width < a.height
  const s = a.height / (solo ? SIMBOLO_EN_FULL.alto : 1) / r.height
  Object.assign(el.style, { width: `${r.width}px`, height: `${r.height}px`, transformOrigin: '0 0' })
  dibujo.style.zoom = String(s)
  const aqui = { transform: `translate(0, 0) scale(${1 / s})` }
  const alla = { transform: `translate(${a.left - r.left}px, ${a.top - r.top}px) scale(1)` }
  const va = [el.animate(reves ? [alla, aqui] : [aqui, alla], { duration: ms, easing: CURVAS.vaiven, fill: 'both' })]
  if (solo || nace) {
    el.dataset.sinNombre = ''
    const nombre = [{ '--a-logo-nombre': 1 }, { '--a-logo-nombre': 0 }]
    va.push(el.animate(reves ? nombre.reverse() : nombre, { duration: ms * (nace ? 0.44 : 0.5), delay: nace ? ms * 0.56 : reves ? ms * 0.4 : 0, easing: CURVAS.salida, fill: 'both' }))
  }
  if (nace) va.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms * 0.16, fill: 'both' }))
  if (!reves) return
  // De vuelta en la entrada, el logo queda como siempre estuvo ahí.
  va[0].onfinish = () => {
    va.forEach((x) => x.cancel())
    delete el.dataset.sinNombre
    el.removeAttribute('style')
    dibujo.style.zoom = ''
  }
}

/** Una pieza que cambia de forma en el viaje (la gota, la hoja de vidrio): va de su caja a `a` con su radio intacto. */
function estirar(el: HTMLElement | null, de: DOMRect | null, a: DOMRect | null, { ms, reves, opacidad }: { ms: number; reves?: boolean; opacidad?: [number, number, number] }) {
  if (!el || !de || !a || !a.width) return
  const caja = (r: DOMRect) => ({ left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` })
  const o = opacidad ?? [1, 1, 1]
  const cuadros = [
    { ...caja(de), opacity: o[0] },
    { opacity: o[1], offset: 0.5 },
    { ...caja(a), opacity: o[2] },
  ]
  el.hidden = false
  el.animate(reves ? [{ ...caja(a), opacity: o[2] }, { opacity: o[1], offset: 0.5 }, { ...caja(de), opacity: o[0] }] : cuadros, { duration: ms, easing: CURVAS.vaiven, fill: 'both' })
}

// ─── La pantalla ────────────────────────────────────────────────────────────

/** Con el motor no se enseña a nadie, pero su sitio se guarda: sin él, el teclado y todo lo demás bajarían. */
function PistaVacia() {
  return (
    <li style={{ visibility: 'hidden' }}>
      <span className="a-pista">
        <span className="a-pista-inicial" />
        <span className="a-pista-nombre">&nbsp;</span>
        <span className="a-pista-puesto">&nbsp;</span>
        <span className="a-pista-pin">&nbsp;</span>
      </span>
    </li>
  )
}

type Estado = 'pide' | 'tiembla' | 'vacia' | 'abre' | 'vuelve'

export function Entrada() {
  // Los PIN de prueba: una persona por rol, como estén ahora (un PIN cambiado en «Negocio» sale aquí cambiado).
  const deMuestra = useEquipo().filter((p) => p.muestra)
  const { fase, persona, sitios, repite } = usePuerta()
  // Cómo llegó esta entrada: con la página (la primera pintura) o encima del POS, al salir alguien.
  const [regreso] = useState(() => fase === 'saliendo')
  const [estado, setEstado] = useState<Estado>(regreso ? 'vuelve' : 'pide')
  const [pin, setPin] = useState('')
  const [vista, setVista] = useState(-1)
  const [fallos, setFallos] = useState(0)
  // Por qué no se entró, cuando no es que el PIN esté mal. Sólo con el motor.
  const [aviso, setAviso] = useState<string | null>(null)
  const [quien, setQuien] = useState<Persona | null>(regreso ? persona : null)
  const [fuera, setFuera] = useState(false)
  // La placa del teclado suelta una hoja de vidrio al abrir, y la recibe al volver: mientras vuela, la placa no se ve.
  const [conHoja, setConHoja] = useState(regreso)
  // El logo lo trae la carga (su ícono se convierte en él); si no, llega con las demás piezas.
  const [traido] = useState(() => !regreso && iconoListo())
  const hora = useHora()

  const raiz = useRef<HTMLElement>(null)
  const logo = useRef<HTMLDivElement>(null)
  const saludo = useRef<HTMLDivElement>(null)
  const cuentas = useRef<HTMLDivElement>(null)
  const gota = useRef<HTMLSpanElement>(null)
  const placa = useRef<HTMLDivElement>(null)
  const hoja = useRef<HTMLDivElement>(null)
  // Lo último escrito y lo que está en marcha, para los oyentes y los relojes (no esperan al siguiente render).
  const escrito = useRef('')
  const vivo = useRef<Estado | 'espera'>(estado)
  const relojes = useRef<number[]>([])
  const luego = (fn: () => void, ms: number) => void relojes.current.push(window.setTimeout(fn, ms))
  const pasar = (e: Estado) => {
    vivo.current = e
    setEstado(e)
  }
  useEffect(() => () => relojes.current.forEach((r) => window.clearTimeout(r)), [])

  const escribir = (v: string, ms = 520) => {
    escrito.current = v
    setPin(v)
    setVista(v.length - 1)
    asomar(v.length, ms, placa.current)
  }
  // La cifra recién escrita se ve un instante y se vuelve cuenta.
  useEffect(() => {
    if (vista < 0) return
    const id = window.setTimeout(() => setVista(-1), CIFRA_A_LA_VISTA)
    return () => window.clearTimeout(id)
  }, [vista, pin])

  // ── Llegar ──
  // La primera vez, la luz llega con la entrada. Al volver de un turno, las piezas del POS regresan a su lugar aquí.
  useLayoutEffect(() => {
    if (!regreso) {
      const icono = soltarCarga(logo.current, placa.current)
      if (icono) volarLogo(logo.current, icono, { ms: CARGA.vuelo, reves: true, nace: true })
      asomar(0, seMueve() ? 1300 : 0, placa.current)
      // Las pantallas a las que se puede llegar: su código baja mientras se teclea.
      for (const k of new Set(Object.values(CASA))) void precargar(k)
      return
    }
    momento('salir', { desde: placa.current })
    const calma = !seMueve()
    asomar(0, calma ? PUERTA.calma : PUERTA.cierra, placa.current)
    if (calma) {
      raiz.current?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: PUERTA.calma, easing: 'ease' })
      luego(llegar, PUERTA.calma)
      return
    }
    const s = sitios as Sitios
    const ms = PUERTA.regreso
    volarLogo(logo.current, s.logo, { ms, reves: true })
    volar(saludo.current, s.persona, { ms, reves: true, seVa: true })
    estirar(hoja.current, placa.current?.getBoundingClientRect() ?? null, s.lienzo, { ms, reves: true, opacidad: [1, 0.85, 0] })
    const sitioGota = gota.current?.getBoundingClientRect() ?? null
    if (gota.current) gota.current.style.position = 'fixed'
    estirar(gota.current, sitioGota, s.marca, { ms, reves: true })
    luego(llegar, ms)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /** La entrada ya está en su sitio: el POS se desmonta y, un momento después, se vuelve a preguntar. */
  function llegar() {
    cerrar()
    // Quien entre después llega a su pantalla, no a la que dejó el anterior (salvo al repetir la entrada).
    if (!repite) ponerRuta('')
    document.title = 'Entrar · MorphiqPOS'
    if (hoja.current) hoja.current.hidden = true
    setConHoja(false)
    gota.current?.getAnimations().forEach((a) => a.cancel())
    if (gota.current) gota.current.style.position = ''
    pasar('pide')
    setQuien(null)
    raiz.current?.focus({ preventScroll: true })
  }

  // El centro del teclado se mueve con la ventana: la luz lo sigue.
  useEffect(() => {
    const medir = () => vivo.current === 'pide' && asomar(escrito.current.length, 0, placa.current)
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [])

  // ── Teclear ──
  function pulsar(t: string, desde?: HTMLElement | null) {
    if (puerta().fase !== 'cerrada' || vivo.current === 'abre' || vivo.current === 'vuelve' || vivo.current === 'espera') return
    // Teclear mientras las cuentas tiemblan no espera: empieza de nuevo.
    if (vivo.current !== 'pide') {
      relojes.current.forEach((r) => window.clearTimeout(r))
      relojes.current = []
      escrito.current = ''
      pasar('pide')
    }
    const tecla = desde ?? raiz.current?.querySelector<HTMLElement>(`[data-tecla="${t}"]`) ?? null
    if (t === 'borrar') {
      if (!escrito.current) return
      momento('borrar', { desde: tecla })
      escribir(escrito.current.slice(0, -1), 380)
      return
    }
    if (!/^\d$/.test(t) || escrito.current.length >= LARGO_PIN) return
    const nuevo = escrito.current + t
    momento('pin', { desde: tecla }, { tono: TONOS[nuevo.length - 1] })
    escribir(nuevo)
    if (nuevo.length < LARGO_PIN) return
    const r = probarPin(nuevo)
    if (r instanceof Promise) void esperarRespuesta(r)
    else seguir(r, CUARTO_A_LA_VISTA)
  }

  /** El cuarto dígito alcanza a verse (`ms`) antes de que pase lo que sigue. */
  function seguir({ persona: p, aviso: porque }: Acceso, ms: number) {
    vivo.current = p ? 'abre' : 'tiembla'
    luego(() => (p ? abrir(p) : fallar(porque)), ms)
  }

  /** El servidor compara: las cuatro cuentas se quedan llenas hasta que conteste, y mientras no se teclea otra cosa. */
  async function esperarRespuesta(r: Promise<Acceso>) {
    vivo.current = 'espera'
    const t0 = performance.now()
    const tarda = window.setTimeout(() => raiz.current && setAviso('Un momento…'), YA_TARDA)
    const acceso = await r
    window.clearTimeout(tarda)
    if (raiz.current) seguir(acceso, Math.max(0, t0 + CUARTO_A_LA_VISTA - performance.now()))
  }

  /** Se teclea solo, al ritmo de una mano: la pista de abajo y «Repetir la entrada» del panel. */
  function teclear(digitos: string) {
    if (vivo.current !== 'pide' || puerta().fase !== 'cerrada') return
    escribir('', 200)
    ;[...digitos].forEach((d, i) =>
      luego(
        () => {
          const tecla = raiz.current?.querySelector<HTMLElement>(`[data-tecla="${d}"]`)
          tecla?.setAttribute('data-forzar', 'presionado')
          window.setTimeout(() => tecla?.removeAttribute('data-forzar'), 110)
          pulsar(d, tecla)
        },
        120 + i * RITMO,
      ),
    )
  }

  // El teclado físico escribe sin buscar el foco (si el teclado de la pantalla ya lo atendió, no dos veces).
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const t = e.key === 'Backspace' ? 'borrar' : e.key
      if (t !== 'borrar' && !/^\d$/.test(t)) return
      e.preventDefault()
      const el = raiz.current?.querySelector<HTMLElement>(`[data-tecla="${t}"]`)
      el?.setAttribute('data-forzar', 'presionado')
      window.setTimeout(() => el?.removeAttribute('data-forzar'), 110)
      pulsar(t, el)
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Pegar un PIN: si llegan exactamente los cuatro dígitos, se teclean uno por uno (lo demás no se toca).
  const tecleaPegado = useRef(teclear)
  tecleaPegado.current = teclear
  useEffect(() => {
    if (fase !== 'cerrada') return
    const pegar = (e: ClipboardEvent) => {
      const texto = e.clipboardData?.getData('text').trim() ?? ''
      if (!new RegExp(`^\\d{${LARGO_PIN}}$`).test(texto)) return
      e.preventDefault()
      tecleaPegado.current(texto)
    }
    window.addEventListener('paste', pegar)
    return () => window.removeEventListener('paste', pegar)
  }, [fase])

  // «Repetir la entrada» (panel): al llegar, el PIN de quien salió se teclea solo.
  useEffect(() => {
    if (fase !== 'cerrada' || !repite || estado !== 'pide') return
    const id = window.setTimeout(() => {
      repetido()
      teclear(repite)
    }, 620)
    return () => window.clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase, repite, estado])

  // ── No es de nadie (o no se pudo saber: `porque`) ──
  function fallar(porque?: string) {
    pasar('tiembla')
    if (!porque) setFallos((n) => n + 1)
    setAviso(porque ?? null)
    momento('pinMal', { desde: cuentas.current })
    asomar(0, 760, placa.current)
    luego(() => {
      pasar('vacia')
      escrito.current = ''
      setPin('')
      setVista(-1)
      luego(() => vivo.current === 'vacia' && pasar('pide'), 320)
    }, PUERTA.tiembla)
  }

  // ── Abre ──
  function abrir(p: Persona) {
    const actual = claveDe(location.pathname)
    const destino: RutaId = actual && cabeEn(p.rol, actual) ? actual : CASA[p.rol]
    pasar('abre')
    setQuien(p)
    setVista(-1)
    // El sonido, el toque en la mano y la luz salen del teclado en el mismo cuadro en que todo empieza.
    momento('entrar', { desde: placa.current })
    const desde = centro(placa.current)
    const listo = precargar(destino)
    const montar = () => {
      ponerRuta(destino)
      entrar(p)
      window.scrollTo(0, 0)
    }
    if (!seMueve()) {
      // Calma: un fundido. La entrada se va y el POS aparece; el gradiente termina de llegar, parejo.
      montar()
      veloFondo(1, PUERTA.calma, { modo: 'fundido', ...desde })
      document.documentElement.setAttribute('data-puerta-paso', 'llega')
      setFuera(true)
      luego(terminar, PUERTA.calma)
      return
    }
    void coreografia(montar, listo, desde)
  }

  async function coreografia(montar: () => void, listo: Promise<void>, desde: { x: number; y: number }) {
    // Primero se suelta lo que ya se ve (las cuentas se juntan, las teclas se recogen, la pregunta se vuelve saludo):
    // son transiciones de CSS. El POS se monta debajo, sin verse, cuando ya casi terminaron: montar ocupa al aparato un
    // momento, y si se traba, que sea sobre el saludo ya formado y no a medio fundido.
    await esperar(PUERTA.suelta)
    montar()
    await dosCuadros()
    if (!raiz.current) return
    // Montado: el gradiente empieza a abrirse desde el teclado y la paleta de la pantalla llega con él.
    veloFondo(1, PUERTA.abre, { modo: modoVelo(), ...desde })
    const t0 = performance.now()
    const hasta = (ms: number) => esperar(Math.max(0, t0 + ms - performance.now()))
    await Promise.all([listo, hasta(PUERTA.despega)])
    await dosCuadros()
    if (!raiz.current) return
    const s = medirSitios()
    const ms = PUERTA.vuelo
    volarLogo(logo.current, s.logo, { ms })
    volar(saludo.current, s.persona, { ms, seVa: true })
    // La placa suelta una hoja de vidrio que crece hasta ser la tarjeta mayor de la pantalla, y ahí se disuelve.
    const dePlaca = placa.current?.getBoundingClientRect() ?? null
    setConHoja(true)
    estirar(hoja.current, dePlaca, s.lienzo, { ms, opacidad: [1, 0.85, 0] })
    // La gota, a ser la marca de la pantalla elegida en la navegación.
    const deGota = gota.current?.getBoundingClientRect() ?? null
    if (gota.current) gota.current.style.position = 'fixed'
    estirar(gota.current, deGota, s.marca, { ms })
    await hasta(PUERTA.asienta)
    document.documentElement.setAttribute('data-puerta-paso', 'asienta')
    // Aterrizan: el logo y la marca de verdad toman el lugar de los que venían volando, en el mismo cuadro.
    await hasta(PUERTA.despega + ms)
    document.documentElement.setAttribute('data-puerta-paso', 'llega')
    setFuera(true)
    await hasta(PUERTA.fin)
    terminar()
  }

  function terminar() {
    asentar()
    document.documentElement.removeAttribute('data-puerta-paso')
    document.querySelector<HTMLElement>('main#contenido')?.focus({ preventScroll: true })
  }

  const abre = estado === 'abre'
  const vuelve = estado === 'vuelve'
  const linea = quien
    ? vuelve
      ? 'Tu turno queda como lo dejaste'
      : `${quien.puesto} · ${ROLES[quien.rol].frase}`
    : (aviso ??
      (fallos === 0
        ? 'Escribe tu PIN de cuatro dígitos'
        : // Con el motor no hay PIN de prueba abajo: el segundo fallo dice lo mismo que el primero.
          fallos === 1 || MOTOR
          ? 'Ese PIN no abre ningún turno. Prueba otra vez'
          : 'Ese tampoco. Abajo están los de prueba'))
  // Lo que oye el lector: el avance del PIN sin leer los dígitos, el error con la misma frase de la pantalla (que dice qué
  // hacer) y quién entró.
  const anuncio = abre && quien ? `Entró ${quien.nombre}, ${quien.puesto.toLowerCase()}.` : estado === 'tiembla' ? `${linea}.` : estado === 'pide' && pin.length > 0 ? `${pin.length} de ${LARGO_PIN}` : ''
  // En la primera pintura las piezas entran escalonadas, como las tarjetas; al volver, llegan volando.
  const entra = (i: number, clase?: string) => ({ className: cx(clase, !regreso && 'a-entra'), style: vars({ '--i': i }) })

  return (
    <>
      <main ref={raiz} tabIndex={-1} className="a-puerta" data-estado={estado} data-regreso={regreso ? '' : undefined} data-fuera={fuera ? '' : undefined} data-hoja={conHoja ? '' : undefined} inert={abre || vuelve || undefined} aria-label="Entrada al turno">
        <div className="a-puerta-col">
          <div {...(traido ? {} : entra(0))}>
            <div ref={logo} className="a-puerta-logo align-top">
              <LogoMorphiq variante="full" alto={30} />
            </div>
          </div>
          <p {...entra(1, 'a-etiqueta a-puerta-lugar')} translate="no">
            {NEGOCIO.sucursal && `${NEGOCIO.sucursal} · `}
            {hora}
          </p>
          <div {...entra(2)}>
            <div ref={saludo} className="a-puerta-saludo">
              <h1 className="a-puerta-titulo">
                <span data-cara="pregunta" aria-hidden={quien ? true : undefined}>
                  ¿Quién entra?
                </span>
                <span data-cara="saludo" aria-hidden={quien ? undefined : true}>
                  {quien ? (vuelve ? `Hasta luego, ${quien.corto}` : `Hola, ${quien.corto}`) : '\u00a0'}
                </span>
              </h1>
              <p className="a-puerta-linea" key={linea}>
                {linea}
              </p>
            </div>
          </div>
          <div {...entra(3)}>
            <div ref={cuentas} className="a-cuentas" role="img" aria-label={`${pin.length} de ${LARGO_PIN} dígitos escritos`}>
              {Array.from({ length: LARGO_PIN }, (_, i) => (
                <span key={i} className="a-cuenta" data-llena={i < pin.length ? '' : undefined} data-vista={i === vista && i < pin.length ? '' : undefined} style={vars({ '--i': i })}>
                  <span className="a-cuenta-aro" />
                  <span className="a-cuenta-punto" />
                  <span className="a-cuenta-cifra">{pin[i] ?? ''}</span>
                </span>
              ))}
              <span ref={gota} className="a-cuentas-gota" />
            </div>
          </div>
          <div {...entra(4, 'a-puerta-hueco')}>
            <div ref={placa} className="a-puerta-placa a-cristal">
              <Teclado entero callado etiqueta="Teclado del PIN" className="a-teclado-pin" alPulsar={pulsar} />
            </div>
          </div>
          <div {...entra(5, 'a-puerta-pista')} aria-hidden={MOTOR || undefined}>
            <p className="a-puerta-pista-rotulo">{MOTOR ? '\u00a0' : 'PIN de prueba · toca a alguien para entrar'}</p>
            <ul>
              {MOTOR && <PistaVacia />}
              {deMuestra.map((p) => (
                <li key={p.id}>
                  <button type="button" className="a-pista" aria-label={`Entrar como ${p.nombre}, ${p.puesto.toLowerCase()}. PIN de prueba ${p.pin.split('').join(' ')}`} onClick={() => teclear(p.pin)}>
                    <span className="a-pista-inicial" aria-hidden>
                      {p.iniciales}
                    </span>
                    <span className="a-pista-nombre">{p.corto}</span>
                    <span className="a-pista-puesto">{p.puesto}</span>
                    <span className="a-pista-pin" translate="no">
                      {p.pin}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
        {/* La hoja de vidrio que la placa suelta al abrir (y la que vuelve al salir): fija, la mueve la coreografía. */}
        <div ref={hoja} className="a-puerta-hoja a-cristal" hidden aria-hidden />
      </main>
      {/* Fuera de <main>: al entrar, <main> se vuelve inerte y lo que dijera adentro se perdería. */}
      <p className="sr-only" role="status" aria-live="polite">
        {anuncio}
      </p>
    </>
  )
}
