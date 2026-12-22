import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon, Folder01Icon, LayoutGridIcon, UsersIcon, ZapIcon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState } from 'react'

import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { BUD, SPRINGS } from '@/components/liquid-glass/engine'
import type { GlassOptics } from '@/components/liquid-glass/glass-layer'
import { GlassSearch, SEARCH, type GlassSearchLayer } from '@/components/liquid-glass/glass-search'
import { Inline, column } from '@/site/chrome'
import { keyOf } from '@/site/router'

import { LabHead } from './lab-head'

// GlassSearch, con cada valor de su movimiento y de su vidrio en una perilla. El brote de las gotas es del motor
// (BUD y SPRINGS.bud* en engine.ts), el ritmo propio del campo es SEARCH en glass-search.tsx y el vidrio es
// GlassOptics. Debajo, un Button y una Card con el vidrio propio del kit, sobre el mismo fondo, para comparar. Del
// sitio original (src/routes/{-$locale}/search-lab.tsx), en español; allá sólo existía en desarrollo.

// Cámara lenta: los cuadros llegan tan seguido como siempre, pero el reloj que traen corre a `rate`, así que los
// resortes del motor y los del campo (su alto) se mueven así de lento. El ritmo en CSS del campo se estira igual.
const clock = { rate: 1, real: 0, shown: 0 }

// `?pump`: los cuadros sólo avanzan cuando se llama a `__pump(n)`, para recorrer el movimiento e
// inspeccionarlo cuadro por cuadro (y probarlo en una pestaña oculta, donde nunca llegan cuadros de verdad).
// En el original sólo en desarrollo; aquí basta con abrir este laboratorio con `?pump` en la URL.
const pumped = typeof window !== 'undefined' && keyOf(window.location.pathname) === 'search-lab' && window.location.search.includes('pump')
if (pumped) {
  const w = window as unknown as { __pump: (n: number) => void; requestAnimationFrame: (cb: FrameRequestCallback) => number; cancelAnimationFrame: (id: number) => void }
  let queue: FrameRequestCallback[] = []
  let now = performance.now()
  w.requestAnimationFrame = (cb) => queue.push(cb)
  w.cancelAnimationFrame = () => {}
  // Una pestaña oculta tampoco informa intersecciones: todo lo observado cuenta como en pantalla.
  window.IntersectionObserver = class {
    constructor(private cb: IntersectionObserverCallback) {}
    observe(target: Element) {
      queueMicrotask(() => this.cb([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver))
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return []
    }
  } as unknown as typeof IntersectionObserver
  w.__pump = (n) => {
    for (let i = 0; i < n; i++) {
      now += (1000 / 60) * clock.rate
      const run = queue
      queue = []
      for (const cb of run) cb(now)
    }
  }
}

// Los valores propios del kit, aparte de lo que cambian las perillas.
const KIT = {
  bud: { ...BUD },
  springs: { budBody: { ...SPRINGS.budBody }, budOut: { ...SPRINGS.budOut }, budIn: { ...SPRINGS.budIn } },
  search: { ...SEARCH },
}

/** Cada valor en una perilla, en plano: `grupo.clave`. */
const defaults = () => ({
  'bud.wait': KIT.bud.wait,
  'bud.lead': KIT.bud.lead,
  'bud.stagger': KIT.bud.stagger,
  'bud.from': KIT.bud.from,
  'bud.seed': KIT.bud.seed,
  'bud.grown': KIT.bud.grown,
  'bud.grownStep': KIT.bud.grownStep,
  'bud.overshoot': KIT.bud.overshoot,
  'bud.softness': KIT.bud.softness,
  'body.omega': KIT.springs.budBody.omega,
  'body.zeta': KIT.springs.budBody.zeta,
  'out.omega': KIT.springs.budOut.omega,
  'out.zeta': KIT.springs.budOut.zeta,
  'in.omega': KIT.springs.budIn.omega,
  'in.zeta': KIT.springs.budIn.zeta,
  'field.layersAfter': 2000,
  'field.gap': KIT.search.gap,
  'field.bodyMin': KIT.search.bodyMin,
  'open.mass': KIT.search.opening.mass,
  'open.stiffness': KIT.search.opening.stiffness,
  'open.damping': KIT.search.opening.damping,
  'close.mass': KIT.search.closing.mass,
  'close.stiffness': KIT.search.closing.stiffness,
  'close.damping': KIT.search.closing.damping,
  'field.meltMs': KIT.search.meltMs,
  'field.rowMs': KIT.search.rowMs,
  'field.rowBackMs': KIT.search.rowBackMs,
  'field.iconFrom': KIT.search.iconFrom,
  'field.iconTo': KIT.search.iconTo,
  'field.iconScale': KIT.search.iconScale,
  'field.iconBlur': KIT.search.iconBlur,
  'field.flowSpeed': KIT.search.flowSpeed,
  'field.flowGap': KIT.search.flowGap,
  'field.arriveMs': KIT.search.arriveMs,
  'field.arriveScale': KIT.search.arriveScale,
  'glass.tint': 0.74,
  'glass.blur': 3.5,
  'glass.outlineAlpha': 0.13,
  'glass.outlineAlphaDark': 0.13,
  'glass.outlineWidth': 0.85,
  'glass.borderAlpha': 0,
  'glass.borderAlphaDark': 0,
  'glass.borderWidth': 0,
  'glass.shadow': 1.74,
  'glass.shadowSoftness': 4.17,
  'glass.shadowOffset': 1.82,
  'glass.refraction': 1,
  'glass.light': 0.25,
  'glass.rim': 0.75,
  'glass.mirror': 0.25,
  'glass.saturation': 2,
})
type Values = ReturnType<typeof defaults>
type Key = keyof Values

type Knob = { key: Key; min: number; max: number; step: number; label: string; hint: string }
type Group = { id: string; title: string; knobs: Knob[] }

const k = (key: Key, min: number, max: number, step: number, label: string, hint: string): Knob => ({ key, min, max, step, label, hint })

// Cada perilla: su rango y qué hace.
const GROUPS: Group[] = [
  {
    id: 'bud',
    title: 'Brote (BUD)',
    knobs: [
      k('bud.wait', 0, 1, 0.005, 'Espera (s)', 'El cuerpo se retrae este tiempo antes de que se vea la primera gota'),
      k('bud.lead', 0, 0.5, 0.005, 'Ventaja de la primera (s)', 'Las demás gotas empiezan este tiempo después de la primera'),
      k('bud.stagger', 0, 0.2, 0.0005, 'Escalonado (s)', 'Entre las demás, cada una empieza este tiempo después de la anterior'),
      k('bud.from', 0, 1, 0.01, 'Inicio (0–1)', 'Desde dónde empiezan las demás, entre el lugar de la primera gota (0) y el suyo propio (1). La primera siempre se hincha en su propio lugar'),
      k('bud.seed', 0.05, 1, 0.01, 'Tamaño al salir (×)', 'El tamaño de una gota cuando deja el extremo del cuerpo'),
      k('bud.grown', 0.05, 1, 0.01, 'Tamaño completo en (0–1)', 'En qué parte de su camino la primera gota llega a su tamaño completo: bajo = crece antes de viajar'),
      k('bud.grownStep', 0, 0.3, 0.01, 'Más tarde para cada siguiente', 'Cada gota después de la primera llega a su tamaño completo así de más adelante'),
      k('bud.overshoot', 0, 0.3, 0.01, 'Margen para pasarse', 'Lo más que una gota puede pasarse de su lugar (× su camino hasta ahí)'),
      k('bud.softness', 0, 1, 0.01, 'Suavidad del puente (× alto)', 'Qué tan pegajoso es el cuello entre una gota y aquello de donde brota'),
    ],
  },
  {
    id: 'springs',
    title: 'Resortes',
    knobs: [
      k('body.omega', 2, 40, 0.5, 'Cuerpo: velocidad', 'El cuerpo al retraerse (rad/s)'),
      k('body.zeta', 0.2, 1.5, 0.01, 'Cuerpo: amortiguación', 'Por debajo de 1 se retrae de más y regresa'),
      k('out.omega', 2, 40, 0.5, 'Gota que sale: velocidad', 'Una gota en camino a su lugar (rad/s)'),
      k('out.zeta', 0.2, 1.5, 0.01, 'Gota que sale: amortiguación', 'Por debajo de 1 se pasa de su lugar; 1 o más llega sin rebotar'),
      k('in.omega', 2, 60, 0.5, 'De regreso: velocidad', 'Todo lo que vuelve a fundirse (rad/s)'),
      k('in.zeta', 0.2, 1.5, 0.01, 'De regreso: amortiguación', 'Por debajo de 1 el cuerpo tiembla al cerrarse'),
    ],
  },
  {
    id: 'panel',
    title: 'Apertura y cierre (SEARCH)',
    knobs: [
      k('open.mass', 0.1, 10, 0.1, 'Apertura: masa', 'Qué tan pesado es el campo al crecer hacia sus resultados: lo pesado arranca y se detiene más lento, y se pasa de su lugar si la amortiguación no lo sostiene'),
      k('open.stiffness', 20, 1200, 10, 'Apertura: rigidez', 'Qué tan fuerte se jala hacia su alto completo'),
      k('open.damping', 1, 200, 1, 'Apertura: amortiguación', 'Lo que lo calma: bajo = rebota, alto = avanza muy despacio'),
      k('close.mass', 0.1, 10, 0.1, 'Cierre: masa', 'Qué tan pesado es el vidrio al cerrarse sobre los resultados'),
      k('close.stiffness', 20, 1200, 10, 'Cierre: rigidez', 'Qué tan fuerte se jala para cerrarse'),
      k('close.damping', 1, 200, 1, 'Cierre: amortiguación', 'Lo que lo calma: bajo = rebota sobre el campo, alto = se cierra muy despacio'),
    ],
  },
  {
    id: 'field',
    title: 'Campo (SEARCH)',
    knobs: [
      k('field.layersAfter', 0, 6000, 50, 'Capas después de (ms)', 'Cuánto espera el campo vacío antes de que broten sus capas (la prop `layersAfter`)'),
      k('field.gap', 0, 24, 1, 'Separación (px)', 'Entre gotas, y entre el campo y la primera'),
      k('field.bodyMin', 40, 320, 4, 'El campo conserva (px)', 'Lo mínimo que el campo conserva de sí mismo: de uno angosto salen menos gotas'),
      k('field.meltMs', 0, 1000, 10, 'Fundir primero (ms)', 'Si se escribe mientras las gotas están afuera, el campo se abre este tiempo después'),
      k('field.rowMs', 0, 2000, 10, 'Lugar del texto, al salir (ms)', 'Lo que tarda el lugar del texto en seguir al extremo del campo cuando salen las gotas'),
      k('field.rowBackMs', 0, 2000, 10, 'Lugar del texto, al volver (ms)', 'Lo mismo, cuando las gotas vuelven a fundirse'),
      k('field.iconFrom', 0, 0.98, 0.01, 'El ícono aparece en (0–1)', 'Un ícono viaja con su gota y empieza a verse cuando la gota recorrió esta parte de su camino'),
      k('field.iconTo', 0.02, 1, 0.01, 'Ícono nítido en (0–1)', 'El ícono ya está nítido cuando su gota recorrió esta parte de su camino'),
      k('field.iconScale', 0, 1, 0.01, 'Tamaño del ícono al llegar (×)', 'El ícono crece desde su propio centro, desde esta parte de su tamaño, mientras aparece'),
      k('field.iconBlur', 0, 20, 0.5, 'Desenfoque del ícono (px)', 'El desenfoque del que sale un ícono'),
      k('field.flowSpeed', 5, 200, 1, 'Texto que fluye (px/s)', 'Qué tan rápido fluye por el campo un texto de ejemplo demasiado largo para él (marca «Texto de ejemplo largo» para verlo)'),
      k('field.flowGap', 0, 160, 2, 'Separación del texto que fluye (px)', 'El espacio entre el final del texto y su siguiente copia'),
      k('field.arriveMs', 0, 2000, 10, 'Llegada (ms)', 'Lo que tarda el campo en entrar (la prop `arrive`; presiona «Llegada»)'),
      k('field.arriveScale', 1, 1.4, 0.01, 'Tamaño de llegada (×)', 'Cuánto más grande es el campo mientras entra'),
    ],
  },
  {
    id: 'glass',
    title: 'Vidrio',
    knobs: [
      k('glass.tint', 0, 1, 0.01, 'Tinte', 'Cuánto tinte cubre el fondo'),
      k('glass.blur', 0, 40, 0.5, 'Esmerilado (px)', 'Qué tanto se esmerila el fondo'),
      k('glass.outlineAlpha', 0, 1, 0.01, 'Contorno (vidrio claro)', 'Opacidad de la línea negra finísima en la orilla misma del vidrio, sobre vidrio claro'),
      k('glass.outlineAlphaDark', 0, 1, 0.01, 'Contorno (vidrio oscuro)', 'La misma línea sobre vidrio oscuro'),
      k('glass.outlineWidth', 0, 3, 0.05, 'Grosor del contorno (px)', 'El grosor de esa línea; la línea clara queda justo por dentro'),
      k('glass.borderAlpha', 0, 1, 0.01, 'Línea del borde (vidrio claro)', 'Opacidad de la línea blanca justo dentro del borde, sobre vidrio claro'),
      k('glass.borderAlphaDark', 0, 1, 0.01, 'Línea del borde (vidrio oscuro)', 'La misma línea sobre vidrio oscuro'),
      k('glass.borderWidth', 0, 4, 0.1, 'Grosor de la línea del borde (px)', 'El grosor de esa línea'),
      k('glass.shadow', 0, 4, 0.01, 'Sombra', '× la sombra bajo el vidrio'),
      k('glass.shadowSoftness', 0.1, 10, 0.01, 'Suavidad de la sombra', '× qué tan suave es esa sombra'),
      k('glass.shadowOffset', 0, 4, 0.01, 'Desplazamiento de la sombra', '× qué tan abajo del vidrio cae'),
      k('glass.refraction', 0, 3, 0.05, 'Curvatura', '× la curvatura en el borde'),
      k('glass.light', 0, 2, 0.05, 'Luz de la cara', 'La luz en la cara del vidrio: el sombreado interior, el reflejo de arriba y la cáustica cálida. 0 = una cara plana y esmerilada. El borde no depende de ella'),
      k('glass.rim', 0, 3, 0.05, 'Luz del borde', '× la línea brillante del borde, que se inclina hacia el puntero cuando éste se mueve alrededor del vidrio'),
      k('glass.mirror', 0, 2, 0.05, 'Reflejo del borde', '× lo que el borde refleja de la página a su alrededor: un vecino de color se ve en el borde que lo mira'),
      k('glass.saturation', 0, 2, 0.05, 'Saturación', 'De lo que se ve a través del vidrio'),
    ],
  },
]

const RATES = [1, 0.5, 0.25, 0.1]
const BACKS = ['grid', 'split', 'scene'] as const
type Back = (typeof BACKS)[number]

const T = {
  title: 'Búsqueda',
  note: 'Haz clic en el campo y espera: sus capas brotan como gotas. Escribe para fundirlas de regreso y abrir los resultados. Los cambios se aplican al momento; «Repetir» vuelve a soltar las capas y «Llegada» vuelve a traer el campo.',
  copy: 'Copiar todos los valores',
  copied: 'Copiado',
  reset: 'Restablecer',
  replay: 'Repetir',
  arrive: 'Llegada',
  speed: 'Velocidad',
  back: 'Detrás',
  backs: { scene: 'SVG', split: 'Página', grid: 'Cuadrícula' },
  label: 'Buscar',
  placeholder: 'Buscar',
  long: 'Texto de ejemplo largo',
  longPlaceholder: 'Busca aplicaciones, archivos, personas y acciones, todo a la vez',
  empty: 'Sin resultados',
  compare: 'El vidrio propio del kit, para comparar',
  button: 'Button',
  card: 'Card',
  cardText: 'Esmerilada, con una línea blanca en el borde y sin luz propia.',
  page: ['El número de gotas sigue al ancho: cuatro como máximo, con lugar para escribir', 'Una línea clara y fina en el borde', 'Detrás del vidrio, una página de texto para esmerilar', 'La mitad oscura y la mitad clara'],
}

// Sube cuando cambia el juego de valores, para que unos guardados viejos no tapen los del kit.
const STORE = 'glass-search-tuning-22'

const files = ['Aguinaldo y gastos.xlsx', 'Junta del viernes.md', 'Libros por leer.md', 'Plan de posadas.md', 'Recetas de la abuela.pdf', 'Viaje a Oaxaca.pdf']

// Las capas, las mismas de la demo de GlassSearch en la documentación.
const LAYERS: GlassSearchLayer[] = [
  { value: 'apps', label: 'Aplicaciones', icon: <HugeiconsIcon icon={LayoutGridIcon} />, items: ['Alerta sísmica', 'Calendario', 'Clima', 'Mapas', 'Metro CDMX', 'Notas'].map((label) => ({ value: label, label })) },
  {
    value: 'files',
    label: 'Archivos',
    icon: <HugeiconsIcon icon={Folder01Icon} />,
    // Una capa que tarda: responde medio segundo después.
    search: (query, signal) =>
      new Promise((resolve) => {
        const id = setTimeout(() => resolve(files.filter((name) => name.toLowerCase().includes(query.toLowerCase())).map((name) => ({ value: name, label: name, description: 'Documentos' }))), 500)
        signal.addEventListener('abort', () => clearTimeout(id))
      }),
  },
  {
    value: 'people',
    label: 'Personas',
    icon: <HugeiconsIcon icon={UsersIcon} />,
    items: [
      { value: 'Benito Juárez', label: 'Benito Juárez', description: 'Benemérito de las Américas' },
      { value: 'Leona Vicario', label: 'Leona Vicario', description: 'Benemérita Madre de la Patria' },
      { value: 'Miguel Hidalgo', label: 'Miguel Hidalgo', description: 'Padre de la Patria' },
      { value: 'Sor Juana Inés de la Cruz', label: 'Sor Juana Inés de la Cruz', description: 'La Décima Musa' },
    ],
  },
  { value: 'actions', label: 'Acciones', icon: <HugeiconsIcon icon={ZapIcon} />, items: ['Nueva nota', 'Donar $100 MXN', 'Silenciar en juntas', 'Modo nocturno'].map((label) => ({ value: label, label })) },
]

/** Una tarde en color plano, dibujada como un solo SVG en línea: un sol y cuatro franjas de nube. */
function Scene() {
  return (
    <svg aria-hidden viewBox="0 0 576 320" preserveAspectRatio="xMidYMin slice" className="absolute inset-x-0 top-0 -z-10 h-80 w-full">
      <circle cx="288" cy="150" r="130" fill="#ff6b3d" />
      <path fill="#ffd60a" d="M24 40c26-22 78-26 112-14 30-18 96-20 128-2 22 12 18 34-8 38-40 8-96 2-128 6-36 6-84 4-104-6-14-6-12-16 0-22Z" />
      <path fill="#ff375f" d="M250 118c30-16 84-18 120-8 34-14 104-14 150 0 30 10 34 34 8 44-44 14-110 6-152 12-44 6-100 4-126-10-22-12-20-28 0-38Z" />
      <path fill="#bf5af2" d="M56 196c22-14 60-16 88-8 28-10 72-10 96 2 16 8 14 22-4 26-34 8-76 2-106 6-30 4-62 2-78-6-10-6-8-14 4-20Z" />
      <path fill="#ff9f0a" d="M214 248c26-14 70-16 104-8 34-12 96-12 132 0 22 8 22 26 0 32-44 12-98 4-138 8-40 4-82 2-102-8-14-8-12-18 4-24Z" />
    </svg>
  )
}

/** Una página de texto, la mitad oscura y la mitad clara, como si el campo estuviera sobre una app. */
function Split({ lines }: { lines: string[] }) {
  return (
    <div aria-hidden className="absolute inset-0 -z-10 flex overflow-hidden rounded-3xl text-[15px] leading-7">
      <div className="w-[62%] bg-[#141414] px-6 py-5 text-white/90">
        {[...lines, ...lines].map((line, i) => (
          <p key={i} className="truncate">
            {line}
          </p>
        ))}
      </div>
      <div className="flex-1 bg-[#ececee] px-6 py-5 font-semibold text-neutral-900">
        {lines.map((line, i) => (
          <p key={i} className="truncate">
            {line}
          </p>
        ))}
      </div>
    </div>
  )
}

/** La cuadrícula fina de la demo Press, como DOM simple. */
function Grid() {
  return (
    <div aria-hidden className="absolute top-0 left-1/2 -z-10 grid -translate-x-1/2 grid-cols-[repeat(14,40px)]">
      {Array.from({ length: 14 * 8 }, (_, i) => (
        <span key={i} className="relative size-10">
          <span className="absolute inset-x-0 top-0 h-px bg-black/10 dark:bg-white/10" />
          <span className="absolute inset-y-0 left-0 w-px bg-black/10 dark:bg-white/10" />
        </span>
      ))}
    </div>
  )
}

export default function SearchLab() {
  const [values, setValues] = useState<Values>(defaults)
  const [rate, setRate] = useState(1)
  const [back, setBack] = useState<Back>('grid')
  const [copied, setCopied] = useState(false)
  // Llegada: el campo se vuelve a montar, así que su llegada se reproduce.
  const [arrival, setArrival] = useState(0)
  // Un texto de ejemplo demasiado largo para el campo, para verlo fluir.
  const [long, setLong] = useState(false)
  const stage = useRef<HTMLElement>(null)

  // Los valores sobreviven a una recarga, para que la afinación siga de una sesión a otra.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null')
      if (saved) setValues((v) => ({ ...v, ...saved }))
    } catch {
      // Nada guardado, o no hay almacenamiento: quedan los valores de fábrica.
    }
  }, [])

  // El motor lee BUD y SPRINGS en cada cuadro; el campo lee SEARCH en cada render.
  // En cámara lenta, el ritmo en CSS del campo se estira tanto como el reloj de los resortes.
  const v = values
  Object.assign(BUD, { wait: v['bud.wait'], lead: v['bud.lead'], stagger: v['bud.stagger'], from: v['bud.from'], seed: v['bud.seed'], grown: v['bud.grown'], grownStep: v['bud.grownStep'], overshoot: v['bud.overshoot'], softness: v['bud.softness'] })
  const springs = SPRINGS as unknown as Record<string, { omega: number; zeta: number }>
  springs.budBody = { omega: v['body.omega'], zeta: v['body.zeta'] }
  springs.budOut = { omega: v['out.omega'], zeta: v['out.zeta'] }
  springs.budIn = { omega: v['in.omega'], zeta: v['in.zeta'] }
  Object.assign(SEARCH, {
    gap: v['field.gap'],
    bodyMin: v['field.bodyMin'],
    opening: { mass: v['open.mass'], stiffness: v['open.stiffness'], damping: v['open.damping'] },
    closing: { mass: v['close.mass'], stiffness: v['close.stiffness'], damping: v['close.damping'] },
    meltMs: v['field.meltMs'] / rate,
    rowMs: v['field.rowMs'] / rate,
    rowBackMs: v['field.rowBackMs'] / rate,
    iconFrom: v['field.iconFrom'],
    iconTo: v['field.iconTo'],
    iconScale: v['field.iconScale'],
    iconBlur: v['field.iconBlur'],
    flowSpeed: v['field.flowSpeed'],
    flowGap: v['field.flowGap'],
    arriveMs: v['field.arriveMs'] / rate,
    arriveScale: v['field.arriveScale'],
  })
  useEffect(() => {
    // Un resize hace que todos los vidrios se vuelvan a medir y a dibujar.
    window.dispatchEvent(new Event('resize'))
    try {
      localStorage.setItem(STORE, JSON.stringify(values))
    } catch {
      // No hay almacenamiento: los valores se aplican igual durante esta visita.
    }
  }, [values])
  // Al salir del laboratorio vuelven los valores propios del kit.
  useEffect(
    () => () => {
      Object.assign(BUD, KIT.bud)
      Object.assign(springs, KIT.springs)
      Object.assign(SEARCH, KIT.search)
    },
    [springs],
  )

  // El reloj lento (ver `clock`).
  useEffect(() => {
    if (pumped) return
    const real = window.requestAnimationFrame
    clock.real = 0
    window.requestAnimationFrame = (cb) =>
      real.call(window, (now) => {
        if (!clock.real) clock.real = clock.shown = now
        // Todas las llamadas de un mismo cuadro reciben el mismo instante.
        clock.shown += (now - clock.real) * clock.rate
        clock.real = now
        cb(clock.shown)
      })
    return () => {
      window.requestAnimationFrame = real
      clock.rate = 1
    }
  }, [])
  useEffect(() => {
    clock.rate = rate
  }, [rate])

  const optics = useMemo<GlassOptics>(
    () => ({
      borderColor: '#ffffff',
      borderAlpha: v['glass.borderAlpha'],
      borderWidth: v['glass.borderWidth'],
      dark: { borderAlpha: v['glass.borderAlphaDark'], outlineAlpha: v['glass.outlineAlphaDark'] },
      outlineColor: '#000000',
      outlineAlpha: v['glass.outlineAlpha'],
      outlineWidth: v['glass.outlineWidth'],
      shadow: v['glass.shadow'],
      shadowSoftness: v['glass.shadowSoftness'],
      shadowOffset: v['glass.shadowOffset'],
      // La sombra empieza justo en la orilla del campo, como la de Card (la propia del kit para este campo).
      shadowFlush: true,
      refraction: v['glass.refraction'],
      // La luz de la cara y la del borde van aparte: `light` se queda entero, o el borde se apagaría con la cara.
      inner: v['glass.light'],
      reflection: v['glass.light'],
      caustic: v['glass.light'],
      rim: v['glass.rim'],
      mirror: v['glass.mirror'],
      saturation: v['glass.saturation'],
    }),
    [v],
  )

  // Repetir: el campo suelta el foco (sus gotas se funden de regreso), lo vuelve a tomar y espera.
  const replay = () => {
    const input = stage.current?.querySelector('input')
    if (!input) return
    input.blur()
    setTimeout(() => input.focus(), 320 / rate)
  }

  // Lo que se pega de vuelta en el kit: engine.ts (BUD, SPRINGS), glass-search.tsx (SEARCH, OPTICS) y las props.
  const text = JSON.stringify(
    {
      BUD: { wait: v['bud.wait'], lead: v['bud.lead'], stagger: v['bud.stagger'], from: v['bud.from'], seed: v['bud.seed'], grown: v['bud.grown'], grownStep: v['bud.grownStep'], overshoot: v['bud.overshoot'], softness: v['bud.softness'] },
      SPRINGS: { budBody: { omega: v['body.omega'], zeta: v['body.zeta'] }, budOut: { omega: v['out.omega'], zeta: v['out.zeta'] }, budIn: { omega: v['in.omega'], zeta: v['in.zeta'] } },
      SEARCH: { gap: v['field.gap'], bodyMin: v['field.bodyMin'], opening: { mass: v['open.mass'], stiffness: v['open.stiffness'], damping: v['open.damping'] }, closing: { mass: v['close.mass'], stiffness: v['close.stiffness'], damping: v['close.damping'] }, meltMs: v['field.meltMs'], rowMs: v['field.rowMs'], rowBackMs: v['field.rowBackMs'], iconFrom: v['field.iconFrom'], iconTo: v['field.iconTo'], iconScale: v['field.iconScale'], iconBlur: v['field.iconBlur'], flowSpeed: v['field.flowSpeed'], flowGap: v['field.flowGap'], arriveMs: v['field.arriveMs'], arriveScale: v['field.arriveScale'] },
      props: { layersAfter: v['field.layersAfter'], tint: v['glass.tint'], blur: v['glass.blur'] },
      OPTICS: optics,
    },
    null,
    2,
  )
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Sin acceso al portapapeles: los valores están en el recuadro de abajo, listos para seleccionar.
    }
  }

  const pill = 'press rounded-md border border-border px-2 py-1 text-caption text-muted-foreground hover:text-foreground aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background'

  return (
    <div className={`${column} grid gap-6 px-4 pb-10 sm:px-6 lg:grid-cols-[minmax(0,1fr)_18rem] lg:pb-0 xl:grid-cols-[minmax(0,1fr)_20rem]`}>
      <div className="flex min-w-0 flex-col gap-5 pt-6 lg:min-h-[calc(100dvh-4rem)] lg:pb-6">
        <LabHead lab="search-lab" />
        {/* El escenario: un color plano, lo único que el vidrio dobla. */}
        <div className="relative isolate flex flex-1 flex-col items-center overflow-hidden rounded-2xl bg-stage px-4 pt-12 pb-16">
          <section ref={stage} aria-label="Escenario" className="relative isolate flex h-[30rem] w-full max-w-xl flex-col items-center">
            {back === 'scene' ? <Scene /> : back === 'split' ? <Split lines={T.page} /> : <Grid />}
            <GlassSearch
              key={arrival}
              arrive
              label={T.label}
              placeholder={long ? T.longPlaceholder : T.placeholder}
              empty={T.empty}
              layers={LAYERS}
              layersAfter={v['field.layersAfter']}
              tint={v['glass.tint']}
              blur={v['glass.blur']}
              optics={optics}
              className="mt-10 w-full max-w-md"
            />
            {/* El Button y la Card propios del kit sobre el mismo fondo: aquí nada sigue a las perillas. */}
            <div className="mt-20 flex w-full max-w-md flex-col gap-3">
              <p className="text-caption text-muted-foreground">{T.compare}</p>
              <div className="flex flex-wrap items-start justify-between gap-6">
                <GlassButton size="lg">{T.button}</GlassButton>
                <GlassCard className="w-60 p-4">
                  <p className="text-sm font-semibold">{T.card}</p>
                  <p className="mt-1 text-xs leading-relaxed opacity-70">{T.cardText}</p>
                </GlassCard>
              </div>
            </div>
          </section>
        </div>
      </div>

      <aside data-glass-skip="" className="flex flex-col lg:sticky lg:top-16 lg:h-[calc(100dvh-4rem)] lg:self-start lg:py-6">
        <div className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 text-ui text-foreground [scrollbar-width:thin] lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:overscroll-contain">
          <div className="flex items-center justify-between">
            <h2 className="text-body-sm font-semibold">{T.title}</h2>
            <button type="button" onClick={() => setValues(defaults())} className="press rounded-md px-2 py-1 text-caption text-muted-foreground hover:bg-muted hover:text-foreground">
              {T.reset}
            </button>
          </div>
          <p className="text-caption text-muted-foreground">{T.note}</p>
          <div className="flex gap-2">
            <button type="button" onClick={replay} className="press flex-1 rounded-md bg-foreground px-3 py-2 text-ui font-medium text-background">
              {T.replay}
            </button>
            <button type="button" onClick={() => setArrival((n) => n + 1)} className="press flex-1 rounded-md border border-border px-3 py-2 text-ui font-medium hover:bg-muted">
              {T.arrive}
            </button>
          </div>
          <button type="button" onClick={copy} className="press shrink-0 rounded-md border border-border px-3 py-2 text-ui font-medium hover:bg-muted">
            {copied ? T.copied : T.copy}
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-caption text-muted-foreground">{T.speed}</span>
            <span className="flex gap-1">
              {RATES.map((r) => (
                <button key={r} type="button" aria-pressed={rate === r} onClick={() => setRate(r)} className={`${pill} font-mono tabular-nums`}>
                  {r}×
                </button>
              ))}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-caption text-muted-foreground">{T.back}</span>
            <span className="flex gap-1">
              {BACKS.map((b) => (
                <button key={b} type="button" aria-pressed={back === b} onClick={() => setBack(b)} className={pill}>
                  {T.backs[b]}
                </button>
              ))}
            </span>
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={long} onChange={(e) => setLong(e.target.checked)} className="accent-brand" />
            <span>{T.long}</span>
          </label>
          {GROUPS.map((group, g) => (
            <details key={group.id} open={g === 0} className="disclose group/d border-t border-border pt-3">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-body-sm font-semibold select-none hover:text-foreground">
                {group.title}
                <HugeiconsIcon icon={ArrowDown01Icon} className="size-4 text-muted-foreground transition-transform duration-300 ease-(--ease-out) group-open/d:rotate-180 motion-reduce:transition-none" />
              </summary>
              <div className="mt-3 flex flex-col gap-3">
                {group.knobs.map((knob) => (
                  <label key={knob.key} className="flex flex-col gap-1" title={knob.hint.replace(/`/g, '')}>
                    <span className="flex items-baseline justify-between gap-2">
                      <span>{knob.label}</span>
                      <span className="font-mono text-caption text-muted-foreground tabular-nums">{values[knob.key]}</span>
                    </span>
                    <input type="range" min={knob.min} max={knob.max} step={knob.step} value={values[knob.key]} onChange={(e) => setValues((before) => ({ ...before, [knob.key]: Number(e.target.value) }))} className="w-full accent-brand" />
                    <span className="text-micro text-muted-foreground">
                      <Inline text={knob.hint} />
                    </span>
                  </label>
                ))}
              </div>
            </details>
          ))}
          <textarea
            readOnly
            aria-label="Valores para copiar"
            value={text}
            rows={8}
            onFocus={(e) => e.currentTarget.select()}
            className="shrink-0 rounded-md border border-border bg-code p-2 font-mono text-micro text-foreground"
          />
        </div>
      </aside>
    </div>
  )
}
