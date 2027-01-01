import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { bindPersistentLayer } from '@ui-sdk/core'
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'

import { GlassToast, GlassToastAction, GlassToastDescription, GlassToaster, GlassToastTitle, createToaster } from '@/components/liquid-glass/glass-toast'

import { momento } from '~/momentos'
import { avisarFuera } from '~/site/avisos-fuera'
import { useNav } from '~/site/nav'
import { usePrefs, type EstiloAvisos } from '~/site/prefs'

import { cx, Ico, type IconoDe } from './base'

// Avisos: dicen qué pasó y se van solos. Se lanzan desde cualquier parte con `avisar()`; `<Avisos />` va una
// sola vez en el marco y decide cómo llegan (panel → «Estilo de avisos»):
//
// · «Desde la barra» (por omisión): la barra flotante se estira y suelta una gota de su mismo cristal; la
//   gota sube, se abre en una isla con el aviso y, al irse, vuelve a caer en la barra, que se la traga.
//   Los avisos que siguen ahí se apilan detrás del nuevo y se abren en lista al pasar el puntero o al tocarlos.
// · «Llegar»: el `GlassToaster` del kit (vidrio del motor). La página se inclina hacia donde va a quedar el
//   aviso y suelta una onda cuando llega; la pila se abre en lista con «Mostrar menos» y «Borrar todo».
//
// Sin color de tono de fondo ni punto: el título dice qué pasó y el icono, si lo hay, de qué se trata.

export type Aviso = {
  id: number
  titulo: string
  detalle?: string
  tono?: 'bien' | 'alerta' | 'mal'
  icono?: IconoDe
  /** Un botón dentro del aviso, para deshacer lo que se acaba de hacer. */
  accion?: { texto: string; alHacer: () => void }
  /**
   * Si el POS no está a la vista, también llega como aviso del sistema (site/avisos-fuera.ts, si el panel lo pide):
   * `url` es adónde lleva al tocarlo; `etiqueta`, para que uno nuevo de lo mismo reemplace al anterior.
   */
  fuera?: { url: string; etiqueta?: string }
  /** Ya va de salida (vuelve a la barra o se funde antes de quitarse). */
  sale?: boolean
}

const DURA = 4200
// Con algo que deshacer se queda más: hay que alcanzar a leerlo y a tocarlo.
const DURA_ACCION = 7000
// Lo que tarda en volver a la barra (CSS: a-aviso-cierra + a-aviso-baja).
const SALIDA = 300
const MAXIMO = 3
/** Separación entre la barra y el aviso de enfrente, en px (CSS: --a-avisos-hueco). */
const HUECO = 12
/** Cuánto asoma cada aviso de la pila detrás del de enfrente, y la separación entre avisos ya en lista. */
const ASOMA = 9
const ENTRE = 8

let lista: readonly Aviso[] = []
let serie = 0
const oyentes = new Set<() => void>()
const poner = (l: readonly Aviso[]) => {
  lista = l
  oyentes.forEach((o) => o())
}

// Lo último que se dijo, para la región viva fija de <Avisos /> (la isla nace dentro de un popover que aún
// está oculto: una región que nace ya llena no siempre se anuncia, una que ya estaba y recibe texto sí).
let dicho: { id: number; texto: string; mal: boolean } | null = null

// Adónde van: a la lista propia (la barra) o a la cola del GlassToaster. Lo pone <Avisos /> al montarse.
let destino: EstiloAvisos | null = null
const cola = createToaster<ReactNode>({ duration: DURA })

export function cerrarAviso(id: number) {
  if (destino === 'llegar') return void cola.dismiss(String(id))
  if (!lista.some((a) => a.id === id && !a.sale)) return
  poner(lista.map((a) => (a.id === id ? { ...a, sale: true } : a)))
  window.setTimeout(() => poner(lista.filter((a) => a.id !== id)), SALIDA)
}

/** «Deshacer» suena a deshacer; cualquier otra acción, al toque de su botón. */
function hacer(a: NonNullable<Aviso['accion']>) {
  if (a.texto === 'Deshacer') momento('deshacer')
  a.alHacer()
}

/**
 * Con una hoja modal abierta, todo lo de fuera es inerte para el lector de pantalla (también la capa de avisos):
 * el aviso se dice además dentro de la hoja de encima, en una región que se queda ahí mientras la hoja viva.
 */
export function decirEnLaHoja(texto: string, mal: boolean) {
  const hojas = document.querySelectorAll<HTMLDialogElement>('dialog:modal')
  const hoja = hojas[hojas.length - 1]
  if (!hoja) return
  let r = hoja.querySelector<HTMLElement>(':scope > [data-avisa]')
  if (!r) {
    r = document.createElement('p')
    r.setAttribute('data-avisa', '')
    r.className = 'sr-only'
    hoja.appendChild(r)
  }
  r.setAttribute('aria-live', mal ? 'assertive' : 'polite')
  r.textContent = ''
  const region = r
  window.setTimeout(() => void (region.textContent = texto), 60)
}

export function avisar(a: Omit<Aviso, 'id' | 'sale'>) {
  const id = ++serie
  decirEnLaHoja(a.detalle ? `${a.titulo}. ${a.detalle}` : a.titulo, a.tono === 'mal')
  if (a.fuera) avisarFuera({ titulo: a.titulo, detalle: a.detalle, url: a.fuera.url, etiqueta: a.fuera.etiqueta })
  // Un aviso de alerta o de error suena así, salvo que lo que lo causó ya diga algo más preciso (pesa más).
  if (a.tono === 'mal') momento('error')
  else if (a.tono === 'alerta') momento('atencion')
  if (destino === 'llegar') {
    cola({
      id: String(id),
      title: a.titulo,
      description: a.detalle,
      // El tipo decide cómo lo anuncia el lector de pantalla («mal» interrumpe); el dibujo es el nuestro.
      type: a.tono === 'mal' ? 'error' : a.tono === 'alerta' ? 'warning' : 'default',
      duration: a.accion ? DURA_ACCION : DURA,
      action: a.accion ? { label: a.accion.texto, onAction: () => hacer(a.accion!) } : undefined,
      data: { icono: a.icono, tono: a.tono },
    })
    return id
  }
  const vivos = lista.filter((x) => !x.sale)
  // Si ya hay muchos, el más viejo se va.
  if (vivos.length >= MAXIMO) cerrarAviso(vivos[0].id)
  // Con algo que deshacer, quien no ve la pila sabe cómo llegar a ella antes de que se vaya (F6).
  dicho = { id, texto: `${a.detalle ? `${a.titulo}. ${a.detalle}` : a.titulo}${a.accion ? `. ${a.accion.texto}: tecla F6` : ''}`, mal: a.tono === 'mal' }
  poner([...lista, { ...a, id }])
  return id
}

/** Tocar un aviso no se lleva el foco: la comanda del teléfono y las demás tarjetas se cierran al perderlo. */
const sinFoco = (e: { preventDefault: () => void }) => e.preventDefault()

/** El color del icono: sólo «alerta» y «mal» lo tiñen; lo demás va en tinta suave. */
const COLOR_ICONO = { bien: 'text-tinta-suave', alerta: 'text-[var(--a-alerta-texto)]', mal: 'text-[var(--a-mal-texto)]' } as const

// ─── «Desde la barra» ───────────────────────────────────────────────────────

/** Reinicia una animación de la barra (estirarse al soltar, tragar al recibir). */
function mueveBarra(attr: 'data-suelta' | 'data-traga') {
  const nav = document.querySelector<HTMLElement>('.a-barra-flotante')
  if (!nav) return
  nav.removeAttribute('data-suelta')
  nav.removeAttribute('data-traga')
  void nav.offsetWidth
  nav.setAttribute(attr, '')
  const quita = (e: AnimationEvent) => {
    if (e.target !== nav) return
    nav.removeAttribute(attr)
    nav.removeEventListener('animationend', quita)
  }
  nav.addEventListener('animationend', quita)
}

type Lugar = { k: number; y: number; escala: number; detras: boolean }

function Uno({ aviso, lugar, pausado, calma, alMedir }: { aviso: Aviso; lugar: Lugar; pausado: boolean; calma: boolean; alMedir: (id: number, alto: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const fila = useRef<HTMLDivElement>(null)

  // Se mide antes de pintar: la isla crece hasta la altura de su fila. Y nace: gota que suelta la barra.
  useLayoutEffect(() => {
    const el = ref.current
    const f = fila.current
    if (!el || !f) return
    const mide = () => {
      const alto = f.offsetHeight
      el.style.setProperty('--a-aviso-alto', `${alto}px`)
      alMedir(aviso.id, alto)
    }
    mide()
    const [nace, entrada] = calma ? ['data-aparece', 'a-aviso-dice'] : ['data-brota', 'a-aviso-abre']
    el.setAttribute(nace, '')
    if (!calma) mueveBarra('data-suelta')
    // Ya que llegó, se le quita: si la capa se vuelve a subir (ver <Avisos />), no entra otra vez.
    const llego = (e: AnimationEvent) => {
      if (e.target === el && e.animationName === entrada) el.removeAttribute(nace)
    }
    el.addEventListener('animationend', llego)
    el.addEventListener('animationcancel', llego)
    const ro = new ResizeObserver(mide)
    ro.observe(f)
    return () => ro.disconnect()
    // (Una vez, al llegar.)
  }, [])

  // Al irse el de enfrente, la barra se lo traga.
  useEffect(() => {
    if (aviso.sale && lugar.k === 0 && !calma) window.setTimeout(() => mueveBarra('data-traga'), 170)
  }, [aviso.sale])

  // Se va solo; el reloj se detiene mientras la pila está abierta, con el puntero o el foco encima.
  const reanuda = useRef(false)
  useEffect(() => {
    if (aviso.sale || pausado) {
      if (pausado) reanuda.current = true
      return
    }
    const dura = aviso.accion ? DURA_ACCION : DURA
    const t = window.setTimeout(() => cerrarAviso(aviso.id), reanuda.current ? dura / 2 : dura)
    return () => window.clearTimeout(t)
  }, [aviso.id, aviso.sale, aviso.accion, pausado])

  const tono = aviso.tono ?? 'bien'
  return (
    // El que sale queda debajo de los demás: el que pasa al frente lo tapa mientras se cierra en gota y sólo se ve
    // la gota que cae a la barra (encima, su isla ya vacía tapaba el texto del que llegaba).
    <div
      ref={ref}
      id={`aviso-${aviso.id}`}
      className="a-aviso"
      data-k={lugar.k}
      data-sale={aviso.sale ? '' : undefined}
      data-detras={lugar.detras ? '' : undefined}
      aria-hidden={lugar.detras || undefined}
      inert={lugar.detras || undefined}
      style={{ '--a-aviso-y': `${lugar.y}px`, '--a-aviso-escala': lugar.escala, zIndex: aviso.sale ? 1 : 20 - lugar.k * 2 } as CSSProperties}
    >
      <div className="a-aviso-dentro">
        <div ref={fila} className="a-aviso-fila">
          {aviso.icono && <Ico icon={aviso.icono} size={18} className={COLOR_ICONO[tono]} />}
          <span className="min-w-0 flex-1">
            <span className="block text-[0.9375rem] leading-snug font-medium text-pretty">{aviso.titulo}</span>
            {aviso.detalle && <span className="a-etiqueta block">{aviso.detalle}</span>}
          </span>
          {aviso.accion && (
            <button
              type="button"
              className="a-aviso-accion"
              onClick={() => {
                hacer(aviso.accion!)
                cerrarAviso(aviso.id)
              }}
            >
              {aviso.accion.texto}
            </button>
          )}
          <button type="button" className="a-aviso-cierra" aria-label="Cerrar aviso" onClick={() => cerrarAviso(aviso.id)}>
            <Ico icon={Cancel01Icon} size={15} />
          </button>
        </div>
      </div>
    </div>
  )
}

function DesdeLaBarra({ avisos, suelo, calma }: { avisos: readonly Aviso[]; suelo: number; calma: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const [altos, setAltos] = useState<ReadonlyMap<number, number>>(new Map())
  const [abierta, setAbierta] = useState(false)
  const [encima, setEncima] = useState(false)
  const vivos = avisos.filter((a) => !a.sale)
  const varios = vivos.length > 1
  // Con el ratón se abre al pasar encima; al tacto, al tocarla; con el teclado, al entrar el foco.
  const enLista = (abierta || encima) && varios

  // Con uno solo no hay lista que abrir.
  useEffect(() => {
    if (!varios) setAbierta(false)
  }, [varios])
  // Abierta al tacto, se cierra al tocar fuera.
  useEffect(() => {
    if (!abierta) return
    const fuera = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setAbierta(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setAbierta(false)
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', esc)
    }
  }, [abierta])

  // F6 lleva el foco al aviso de enfrente (a su acción, si trae): con el foco dentro, el reloj se detiene y da
  // tiempo de deshacer con el teclado. Al irse el aviso, el foco vuelve a donde estaba.
  const volver = useRef<HTMLElement | null>(null)
  const idFrente = vivos.length ? vivos[vivos.length - 1].id : 0
  useEffect(() => {
    if (!idFrente) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== 'F6' || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return
      const destino = document.querySelector<HTMLElement>(`#aviso-${idFrente} button`)
      if (!destino) return
      e.preventDefault()
      if (!ref.current?.contains(document.activeElement)) volver.current = document.activeElement as HTMLElement | null
      destino.focus()
    }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [idFrente])
  useEffect(() => {
    const antes = volver.current
    if (!antes || (document.activeElement && document.activeElement !== document.body)) return
    volver.current = null
    if (antes.isConnected) antes.focus({ preventScroll: true })
  }, [avisos])

  const alto = (id: number) => altos.get(id) ?? 56
  // Dónde va cada uno: k es cuántos avisos vivos más nuevos tiene (0, el de enfrente).
  const lugares = new Map<number, Lugar>()
  for (const a of avisos) {
    const nuevos = vivos.filter((v) => v.id > a.id)
    const k = nuevos.length
    const y = enLista ? -nuevos.reduce((s, v) => s + alto(v.id) + ENTRE, 0) : -ASOMA * k
    lugares.set(a.id, { k, y, escala: enLista ? 1 : 1 - 0.045 * k, detras: !enLista && k > 0 })
  }
  const frente = vivos.length ? alto(vivos[vivos.length - 1].id) : 0
  const altoPila = enLista ? vivos.reduce((s, v) => s + alto(v.id), 0) + ENTRE * (vivos.length - 1) : frente + ASOMA * Math.max(0, vivos.length - 1)

  return (
    <div
      ref={ref}
      className="a-avisos-pila"
      data-abierta={enLista ? '' : undefined}
      style={{ '--a-avisos-suelo': `${suelo + HUECO}px`, '--a-avisos-alto': `${altoPila}px` } as CSSProperties}
      onMouseDown={sinFoco}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setEncima(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setEncima(false)}
      onFocus={() => setAbierta(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setAbierta(false)}
      // Al tacto, tocar la pila la abre en lista.
      onClick={(e) => varios && !abierta && !(e.target as HTMLElement).closest('button') && setAbierta(true)}
    >
      {avisos.map((a) => (
        <Uno
          key={a.id}
          aviso={a}
          lugar={lugares.get(a.id)!}
          pausado={encima || abierta}
          calma={calma}
          alMedir={(id, h) => setAltos((m) => (m.get(id) === h ? m : new Map(m).set(id, h)))}
        />
      ))}
    </div>
  )
}

// ─── «Llegar»: el GlassToaster del kit ─────────────────────────────────────

function Llegar({ suelo, calma }: { suelo: number; calma: boolean }) {
  return (
    <GlassToaster
      toaster={cola}
      side="bottom"
      align="center"
      offset={suelo + HUECO}
      gather={!calma}
      title="Avisos"
      labels={{ less: 'Mostrar menos', clear: 'Borrar todo' }}
      aria-label="Avisos"
      className="w-[min(25rem,calc(100vw-1.5rem))]"
    >
      {(t) => {
        const d = (t.data ?? {}) as { icono?: IconoDe; tono?: Aviso['tono'] }
        return (
          <GlassToast icon={d.icono ? <Ico icon={d.icono} size={18} className={cx('a-aviso-icono', COLOR_ICONO[d.tono ?? 'bien'])} /> : null}>
            <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-0.5">
              <GlassToastTitle />
              <GlassToastDescription />
            </div>
            <GlassToastAction className="a-aviso-accion-kit" onMouseDown={sinFoco} />
          </GlassToast>
        )
      }}
    </GlassToaster>
  )
}

// ─── El contenedor ─────────────────────────────────────────────────────────

/** Dónde queda en la pantalla algo de una tarjeta. Lo de adentro llega deslizándose: se cuenta su lugar, no por dónde va. */
const arribaDe = (el: HTMLElement | null, tarjeta: Element): number => (!el || el === tarjeta ? tarjeta.getBoundingClientRect().top : el.offsetTop + arribaDe(el.offsetParent as HTMLElement | null, tarjeta))

/** Cuánto hay de la orilla de abajo de la pantalla al borde de arriba de lo flotante que los avisos no deben tapar, en px: la barra flotante o, en el teléfono con la comanda a la vista, la píldora «Ver comanda» que va sobre ella; con la comanda abierta, su botón de enviar. Con la barra de lado, un margen. */
function useSuelo() {
  const [suelo, setSuelo] = useState(0)
  const { forma } = useNav()
  useLayoutEffect(() => {
    const nav = document.querySelector<HTMLElement>('.a-barra-flotante')
    let comanda: Element | null = null
    const mide = () => {
      const enviar = document.querySelector<HTMLElement>('.a-comanda-menu [data-guia="enviar"]')
      const abierta = enviar?.offsetHeight ? enviar.closest('.a-comanda-menu') : null
      if (abierta !== comanda) {
        comanda = abierta
        crece.disconnect()
        if (comanda) crece.observe(comanda)
      }
      if (abierta) return setSuelo(Math.max(0, Math.round(window.innerHeight - arribaDe(enviar, abierta))))
      // La píldora (`.a-carrito`) se monta y se oculta según la ruta: se busca en cada medida. `offsetTop` ignora
      // sus transformaciones (entra y sale con escala y desplazamiento), así que no depende del momento.
      const carrito = document.querySelector<HTMLElement>('.a-carrito:not([data-oculto])')
      if (carrito && carrito.offsetHeight > 0 && !carrito.matches('[data-heroe] .a-carrito')) return setSuelo(Math.max(0, Math.round(window.innerHeight - carrito.offsetTop)))
      // Desde el borde de abajo, que no se mueve cuando la barra se estira (se estira desde abajo).
      const r = nav?.getBoundingClientRect()
      setSuelo(nav && r?.height ? Math.round(window.innerHeight - r.bottom + nav.offsetHeight) : 16)
    }
    // La comanda abierta cambia de alto con lo que se le agrega.
    const crece = new ResizeObserver(mide)
    mide()
    const ro = nav ? new ResizeObserver(mide) : null
    if (nav) ro!.observe(nav)
    // La píldora aparece al agregar el primer platillo y se va al vaciar o al cambiar de pantalla.
    const mo = new MutationObserver(mide)
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-oculto', 'data-heroe'] })
    window.addEventListener('resize', mide)
    return () => {
      ro?.disconnect()
      crece.disconnect()
      mo.disconnect()
      window.removeEventListener('resize', mide)
    }
  }, [forma])
  return suelo
}

export function Avisos() {
  const avisos = useSyncExternalStore(
    (o) => {
      oyentes.add(o)
      return () => void oyentes.delete(o)
    },
    () => lista,
  )
  const { avisos: modo, movimiento } = usePrefs()
  const calma = movimiento === 'calma'
  const suelo = useSuelo()

  // Al cambiar de estilo, lo que estaba a la vista se va y lo nuevo llega por el camino elegido.
  useEffect(() => {
    destino = modo
    return () => {
      destino = null
      poner([])
      cola.dismiss()
    }
  }, [modo])

  // Los avisos de la barra van en la capa superior del navegador (popover), para quedar encima de una hoja
  // abierta. Si un aviso nuevo llega con un diálogo modal a la vista, el contenedor se vuelve a subir.
  const ref = useRef<HTMLDivElement>(null)
  const ultimo = avisos.length ? avisos[avisos.length - 1].id : 0
  useEffect(() => {
    const el = ref.current
    if (!el || typeof el.showPopover !== 'function') return
    if (!el.hasAttribute('popover')) el.setAttribute('popover', 'manual')
    const abierto = el.matches(':popover-open')
    if (!ultimo) {
      if (abierto) el.hidePopover()
      return
    }
    if (abierto && document.querySelector('dialog:modal')) el.hidePopover()
    if (!el.matches(':popover-open')) el.showPopover()
  }, [ultimo])
  // Un menú o una tarjeta que se abre después quedaría encima (en el teléfono, la comanda): el kit vuelve a subir
  // esta capa cada vez, y no toma un toque en ella como un toque fuera.
  useEffect(() => (ref.current ? bindPersistentLayer(ref.current) : undefined), [modo])
  // Una hoja sí lo tapa: con ella abierta no se podría tocar y estorbaría. Al cerrarla, si sigue ahí, vuelve.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let tapan: readonly HTMLDialogElement[] = []
    const abre = (e: Event) => {
      if (!(e.target instanceof HTMLDialogElement) || (e as ToggleEvent).newState !== 'open') return
      const seVe = el.matches(':popover-open')
      if (!seVe && !tapan.length) return
      tapan = seVe ? [e.target] : [...tapan, e.target]
      if (seVe) el.hidePopover()
    }
    const cierra = (e: Event) => {
      if (!tapan.length || (e as ToggleEvent).newState !== 'closed') return
      // La que React quita de la página no dice que se cerró.
      tapan = tapan.filter((d) => d !== e.target && d.isConnected && d.open)
      if (!tapan.length && lista.length && !el.matches(':popover-open')) el.showPopover()
    }
    document.addEventListener('beforetoggle', abre, true)
    document.addEventListener('toggle', cierra, true)
    return () => {
      document.removeEventListener('beforetoggle', abre, true)
      document.removeEventListener('toggle', cierra, true)
    }
  }, [modo])

  if (modo === 'llegar') return <Llegar suelo={suelo} calma={calma} />
  return (
    <>
      {/* Las dos regiones vivas están desde el principio; cada aviso entra como un nodo nuevo (key), así que se
          anuncia aunque repita el texto del anterior. «Mal» interrumpe; lo demás espera su turno. */}
      <p className="sr-only" role="status" aria-live="polite">
        {dicho && !dicho.mal && <span key={dicho.id}>{dicho.texto}</span>}
      </p>
      <p className="sr-only" role="alert">
        {dicho?.mal && <span key={dicho.id}>{dicho.texto}</span>}
      </p>
      <div ref={ref} className="a-avisos" role="region" aria-label="Avisos">
        <DesdeLaBarra avisos={avisos} suelo={suelo} calma={calma} />
      </div>
    </>
  )
}
