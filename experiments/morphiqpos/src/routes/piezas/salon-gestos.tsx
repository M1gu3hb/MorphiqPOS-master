import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'

import { ladosDe, moverSilla, nuevaMesa, PASO, type Mesa, type Region } from '~/data/acomodo'
import { siguiente } from '~/data/mapa'
import { verJalar, verSoltar, type EnMano, type Seccion, type Vista } from '~/site/mapa'

import type { DeCharola } from './salon-charola'
import { cancelarGesto, CORRE, dejarElCampo, seguirDedo, type Pasos, type Punto, type Riel } from './salon-dedo'

// LOS GESTOS DEL PLANO (P06): llevar una mesa o una forma (también a otra pestaña), jalar la esquina, pasar una silla de
// lado, y sacar o juntar una sección. Mientras se arrastra sólo se mira (`verSoltar`, `verJalar`); se guarda una vez, al soltar.

export type Gesto =
  | { tipo: 'mueve'; que: EnMano; mesa: Mesa; /** Px por punto del plano: lo que va en el dedo mide lo mismo. */ u: number; /** `null`: fuera del plano, no cae en ningún lado. */ vista: Vista | null; /** El piso o la sección de la pestaña que tiene debajo. */ sobre?: string }
  | { tipo: 'crece'; de: Mesa; vista: Vista | null }
  | { tipo: 'silla'; n: number; de: number; a: number; u: number; era: Punto & { giro: string } }
  | { tipo: 'saca'; id: string; /** Un piso, `nueva` o nada. */ sobre?: string }
  | { tipo: 'junta'; id: string; pestana: string; adentro: boolean }

/** Las mesas como quedarían si se soltara ahora. */
export function mesasCon(g: Gesto | null, mesas: readonly Mesa[]): readonly Mesa[] {
  if (g?.tipo === 'mueve' || g?.tipo === 'crece') return g.vista?.mesas ?? mesas
  // La silla que va en el dedo ya no está en su lado.
  if (g?.tipo === 'silla') return mesas.map((m) => (m.n === g.n ? { ...moverSilla(m, g.de, -1), sillas: m.sillas - 1 } : m))
  return mesas
}

/** De este lado de la orilla todavía cuenta como el plano (px). */
const MARGEN = 16
/** Qué tan cerca de una silla hay que tocar para tomarla (px). */
const AGARRE = 12
/** Las pestañas se corren más despacio que el plano (px por cuadro): hay que atinarles. */
const CORRE_PESTANAS = 5
const aPaso = (v: number) => Math.round(v / PASO) * PASO
const entre = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b)
const centro = (r: DOMRect): Punto => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 })
const alRectangulo = (p: Punto, r: DOMRect) => Math.hypot(Math.max(r.left - p.x, 0, p.x - r.right), Math.max(r.top - p.y, 0, p.y - r.bottom))
const dentroDe = (p: Punto, r: DOMRect, margen = 0) => p.x > r.left - margen && p.x < r.right + margen && p.y > r.top - margen && p.y < r.bottom + margen

/** Lo que está debajo del dedo, de una fila de pestañas. */
const bajo = (p: Punto, cuales: string) => [...document.querySelectorAll<HTMLElement>(cuales)].findIndex((b) => dentroDe(p, b.getBoundingClientRect(), 6))
const PISOS = '.sl-pestanas-riel [role=radio]'
const SECCIONES = '.sl-secciones-riel [data-seccion]'

/** El tamaño más grande que cabe de camino al que se quiere, y cómo quedaría. */
function loQueCabe(m: Mesa, w: number, h: number) {
  const pasos = Math.ceil(Math.max(Math.abs(w - m.w), Math.abs(h - m.h)))
  for (let k = pasos; k > 0; k--) {
    const [a, b] = [aPaso(m.w + ((w - m.w) * k) / pasos), aPaso(m.h + ((h - m.h) * k) / pasos)]
    const vista = verJalar(m.n, a, b)
    if (vista.cabe) return { w: a, h: b, vista }
  }
  return { w, h, vista: verJalar(m.n, w, h) }
}

type Datos = {
  marco: RefObject<HTMLElement | null>
  /** El piso que se ve, y todos en su orden. */
  pestana: string
  pisos: readonly string[]
  mesas: readonly Mesa[]
  /** Las que se ven, y todas. */
  secciones: readonly Seccion[]
  todas: readonly Seccion[]
  elegida?: number
  /** En el teléfono se ve una sección: de ahí no se sale arrastrando. */
  soloEn?: Region
  /** Hasta qué altura se ve el plano. */
  abajo: () => number
}
type AlSoltar = {
  /** Contesta qué mesa quedó, o nada si no se pudo. */
  mesa: (que: EnMano, x: number, y: number) => number | undefined
  pasar: (que: EnMano, seccion: string) => number | undefined
  jalar: (n: number, w: number, h: number) => void
  silla: (n: number, de: number, a: number) => void
  sacar: (id: string) => void
  juntar: (id: string, pestana: string) => void
}
/** Lo que va aterrizando: de dónde (px de la ventana) viene la mesa `n`. */
export type Aterriza = Punto & { n: number }

export function useGestos({ marco, pestana, pisos, mesas, secciones, todas, elegida, soloEn, abajo }: Datos, al: AlSoltar) {
  const [gesto, setGesto] = useState<Gesto | null>(null)
  const aterriza = useRef<Aterriza | null>(null)
  const vuelo = useRef<HTMLElement | null>(null)
  const sitio = useRef<Punto>({ x: 0, y: 0 })
  useEffect(() => cancelarGesto, [])

  // Lo que va en el dedo se mueve sin volver a dibujar la pantalla.
  const volar = (p: Punto) => {
    sitio.current = p
    if (vuelo.current) vuelo.current.style.transform = `translate(${p.x}px, ${p.y}px)`
  }
  const alMontarVuelo = (el: HTMLElement | null) => {
    vuelo.current = el
    if (el) volar(sitio.current)
  }
  const plano = () => marco.current!.querySelector('.a-plano')!.getBoundingClientRect()
  const enPuntos = (p: Punto): Punto => {
    const r = plano()
    return { x: ((p.x - r.left) / r.width) * 100, y: ((p.y - r.top) / r.width) * 100 }
  }
  const adentro = (p: Punto) => p.y < abajo() && dentroDe(p, marco.current!.getBoundingClientRect(), MARGEN)
  /** En las pestañas se corren ellas; en lo demás, el plano. */
  const riel = (p: Punto): Riel => {
    const el = [...document.querySelectorAll<HTMLElement>('.sl-pestanas-riel, .sl-secciones-riel')].find((x) => dentroDe(p, x.getBoundingClientRect()))
    const r = el?.getBoundingClientRect()
    return el && r ? { el, de: r.left, a: r.right, corre: CORRE_PESTANAS } : { el: marco.current, de: 0, a: innerWidth, corre: CORRE }
  }
  const seguir = (e: PointerEvent<HTMLElement>, pasos: Omit<Pasos, 'abajo' | 'riel' | 'cancela'> & { cancela?: () => void }) => {
    if (!dejarElCampo()) return
    seguirDedo(e, {
      ...pasos,
      abajo,
      riel,
      suelta: (p) => {
        pasos.suelta(p)
        setGesto(null)
      },
      cancela: () => {
        pasos.cancela?.()
        setGesto(null)
      },
    })
  }

  /** La pestaña que tiene debajo y a qué sección lleva: en un piso, a la primera que esté abierta. La que ya se ve no cuenta. */
  const otraPestana = (p: Punto): { sobre: string; seccion: string } | undefined => {
    const enTelefono = document.querySelectorAll<HTMLElement>(SECCIONES)[bajo(p, SECCIONES)]?.dataset.seccion
    if (enTelefono) return secciones.some((s) => s.id === enTelefono) ? undefined : { sobre: enTelefono, seccion: enTelefono }
    const piso = pisos[bajo(p, PISOS)]
    if (!piso || piso === pestana) return undefined
    const suyas = todas.filter((s) => s.pestana === piso)
    const abiertas = suyas.filter((s) => !s.apagada)
    const cual = abiertas.find((s) => !s.barra) ?? abiertas[0] ?? suyas[0]
    return cual && { sobre: piso, seccion: cual.id }
  }

  const llevar = (e: PointerEvent<HTMLElement>, que: EnMano, mesa: Mesa, desde: Punto) => {
    const [ox, oy] = [desde.x - e.clientX, desde.y - e.clientY]
    const enDedo = (p: Punto): Punto => ({ x: p.x + ox, y: p.y + oy })
    const donde = (p: Punto): Punto => {
      const { x, y } = enPuntos(enDedo(p))
      return soloEn ? { x: aPaso(entre(x, soloEn.x0, soloEn.x1)), y: aPaso(entre(y, soloEn.y0, soloEn.y1)) } : { x: aPaso(x), y: aPaso(y) }
    }
    const regresa = () => {
      if (typeof que === 'number') aterriza.current = { n: que, ...sitio.current }
    }
    let ultima = ''
    seguir(e, {
      empieza: () => {
        volar(desde)
        setGesto({ tipo: 'mueve', que, mesa, u: plano().width / 100, vista: null })
      },
      mueve: (p) => {
        volar(enDedo(p))
        const sobre = otraPestana(p)?.sobre
        const d = !sobre && adentro(p) ? donde(p) : undefined
        const clave = d ? `${d.x} ${d.y}` : `fuera ${sobre}`
        if (clave === ultima) return
        ultima = clave
        const vista = d ? verSoltar(que, pestana, d.x, d.y) : null
        setGesto((g) => (g?.tipo === 'mueve' ? { ...g, vista, sobre } : g))
      },
      suelta: (p) => {
        const otra = otraPestana(p)
        if (!otra && !adentro(p)) return regresa()
        const { x, y } = donde(p)
        const n = otra ? al.pasar(que, otra.seccion) : al.mesa(que, x, y)
        if (n === undefined) return regresa()
        aterriza.current = { n, ...enDedo(p) }
      },
      cancela: regresa,
    })
  }

  const jalar = (e: PointerEvent<HTMLElement>, m: Mesa) => {
    const [x0, y0] = [e.clientX, e.clientY]
    const mide = (p: Punto) => {
      const u = plano().width / 100
      return [aPaso(m.w + (p.x - x0) / u), aPaso(m.h + (p.y - y0) / u)] as const
    }
    let ultima = ''
    // Más allá de la orilla, o de lo que cabe, se queda en lo más grande que se puede.
    seguir(e, {
      empieza: () => setGesto({ tipo: 'crece', de: m, vista: null }),
      mueve: (p) => {
        const [w, h] = mide(p)
        if (`${w} ${h}` === ultima) return
        ultima = `${w} ${h}`
        setGesto({ tipo: 'crece', de: m, vista: loQueCabe(m, w, h).vista })
      },
      suelta: (p) => {
        const { w, h } = loQueCabe(m, ...mide(p))
        al.jalar(m.n, w, h)
      },
    })
  }

  const pasarSilla = (e: PointerEvent<HTMLElement>, m: Mesa, k: number, silla: HTMLElement) => {
    // Las sillas van en orden, un lado tras otro.
    let resto = k
    const de = ladosDe(m).findIndex((cuantas) => (resto -= cuantas) < 0)
    const lado = (p: Punto) => {
      const { x, y } = enPuntos(p)
      const [dx, dy] = [(x - m.x) / m.w, (y - m.y) / m.h]
      return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0
    }
    const era = { ...enPuntos(centro(silla.getBoundingClientRect())), giro: silla.style.rotate }
    seguir(e, {
      empieza: () => {
        volar({ x: e.clientX, y: e.clientY })
        setGesto({ tipo: 'silla', n: m.n, de, a: de, u: plano().width / 100, era })
      },
      mueve: (p) => {
        volar(p)
        const a = lado(p)
        setGesto((g) => (g?.tipo === 'silla' && g.a !== a ? { ...g, a } : g))
      },
      suelta: (p) => adentro(p) && lado(p) !== de && al.silla(m.n, de, lado(p)),
    })
  }

  /** El nombre de una sección se lleva arriba: a un piso que ya está o al suyo propio. */
  const sacar = (e: PointerEvent<HTMLElement>, id: string) => {
    const sobre = (p: Punto) => {
      if (p.y > marco.current!.getBoundingClientRect().top - MARGEN) return undefined
      return pisos[bajo(p, PISOS)] ?? 'nueva'
    }
    seguir(e, {
      empieza: () => setGesto({ tipo: 'saca', id }),
      mueve: (p) => {
        volar(p)
        const s = sobre(p)
        setGesto((g) => (g?.tipo === 'saca' && g.sobre !== s ? { ...g, sobre: s } : g))
      },
      suelta: (p) => {
        const s = sobre(p)
        if (s === 'nueva') al.sacar(id)
        else if (s && s !== pestana) al.juntar(id, s)
      },
    })
  }

  /** Una pestaña con una sola sección se lleva al plano: se junta con lo que se ve. */
  const alLlevarPestana = (e: PointerEvent<HTMLElement>, suya: string, seccion: string) => {
    if (suya === pestana) return
    // De lado, la que se mueve es la selección de las pestañas; al bajar de ellas ya se lleva la sección.
    const fin = e.currentTarget.getBoundingClientRect().bottom
    seguir(e, {
      empiezaEn: (p) => p.y > fin,
      empieza: () => {
        // El vidrio de las pestañas también sigue al dedo: que suelte, para que no cambie de piso.
        dispatchEvent(new globalThis.PointerEvent('pointercancel', { pointerId: e.pointerId }))
        setGesto({ tipo: 'junta', id: seccion, pestana: suya, adentro: false })
      },
      mueve: (p) => {
        volar(p)
        const si = adentro(p)
        setGesto((g) => (g?.tipo === 'junta' && g.adentro !== si ? { ...g, adentro: si } : g))
      },
      suelta: (p) => adentro(p) && al.juntar(seccion, pestana),
    })
  }

  const alPresionar = (e: PointerEvent<HTMLElement>) => {
    const quien = e.target as Element
    if (quien.closest('input')) return
    const rotulo = quien.closest<HTMLElement>('[data-seccion]')?.dataset.seccion
    if (rotulo) return void (secciones.length > 1 && sacar(e, rotulo))
    const boton = quien.closest<HTMLElement>('[data-mesa]')
    const m = mesas.find((x) => x.n === (quien.closest('.sl-asa') ? elegida : Number(boton?.dataset.mesa)))
    // A la que se le está escribiendo el número le puede cambiar: ese toque sólo lo guarda.
    if (!m || (m.n === elegida && document.activeElement instanceof HTMLInputElement)) return
    if (!boton) return jalar(e, m)
    const p = { x: e.clientX, y: e.clientY }
    if (m.n === elegida) {
      const tabla = boton.querySelector('.a-mesa-tabla')!.getBoundingClientRect()
      const sillas = [...boton.querySelectorAll<HTMLElement>('.a-mesa-silla')].map((el, k) => ({ el, k, lejos: alRectangulo(p, el.getBoundingClientRect()) }))
      const cerca = sillas.reduce<(typeof sillas)[number] | undefined>((a, b) => (a && a.lejos <= b.lejos ? a : b), undefined)
      if (cerca && cerca.lejos < AGARRE && !dentroDe(p, tabla, -tabla.height * 0.12)) return pasarSilla(e, m, cerca.k, cerca.el)
    }
    llevar(e, m.n, m, centro(boton.getBoundingClientRect()))
  }

  const alLlevarForma = (e: PointerEvent<HTMLElement>, cual: DeCharola) => {
    const figura = e.currentTarget.querySelector('.a-mesa')!.getBoundingClientRect()
    llevar(e, cual, nuevaMesa(siguiente(mesas), '', cual.forma, cual.sillas), centro(figura))
  }

  return { gesto, alPresionar, alLlevarForma, alLlevarPestana, alMontarVuelo, aterriza }
}
