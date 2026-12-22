import { Archive01Icon, ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { GlassToaster, createToaster } from '@/components/liquid-glass/glass-toast'
import { cx } from '@/site/ui'

import { centerOf, fly, warmFly, type Point } from '../fx'
import { mxn } from '../mx'
import { PhoneFrame, StatusPill } from '../parts'
import { Avatar, Ico, RecipeSection, useFocusRescue } from './kit'
import { PATTERNS } from './meta'

// 02 · Deshacer: archivar al momento y ofrecer «Deshacer» en un aviso de vidrio. Al deshacer, el pedido
// regresa a su lugar (invisible), una gota sale del botón del aviso y aterriza en él, y aparece con un latido.

type Pedido = { id: string; folio: number; cliente: string; detalle: string; total: number; estado: 'Listo' | 'En horno' | 'Pendiente' }

const PEDIDOS: Pedido[] = [
  { id: 'p1042', folio: 1042, cliente: 'Mariana Torres', detalle: '6 conchas y 1 rosca', total: 186, estado: 'Listo' },
  { id: 'p1043', folio: 1043, cliente: 'Jorge Castañeda', detalle: 'Tres leches grande', total: 512, estado: 'En horno' },
  { id: 'p1044', folio: 1044, cliente: 'Fernanda Ochoa', detalle: '20 polvorones', total: 240, estado: 'Listo' },
  { id: 'p1045', folio: 1045, cliente: 'Rodrigo Salinas', detalle: '8 cuernitos', total: 128, estado: 'Pendiente' },
  { id: 'p1046', folio: 1046, cliente: 'Valeria Méndez', detalle: 'Rosca de reyes', total: 395, estado: 'Pendiente' },
]

const TONO = { Listo: 'ok', 'En horno': 'warn', Pendiente: 'neutral' } as const

const CODE = `import { flushSync } from 'react-dom'
import { GlassToaster, createToaster } from '@/components/liquid-glass/glass-toast'
import { centerOf, fly, warmFly } from '@/originals/fx'

const avisos = createToaster({ duration: 6000 })

function archivar(pedido: Pedido, lugar: number) {
  setPedidos((lista) => lista.filter((p) => p.id !== pedido.id))
  avisos(\`Pedido #\${pedido.folio} archivado\`, {
    description: \`\${pedido.cliente} · \${mxn(pedido.total)}\`,
    action: {
      label: 'Deshacer',
      onAction: (event) => {
        // El punto de salida se toma ya: el aviso se va en cuanto se toca.
        const boton = (event?.target as Element | null)?.closest('button')
        const desde = boton ? centerOf(boton) : { x: innerWidth / 2, y: innerHeight - 56 }
        flushSync(() => {
          setPedidos((lista) => [...lista.slice(0, lugar), pedido, ...lista.slice(lugar)])
          setRegresando(pedido.id)              // ya en su lugar, todavía invisible
        })
        fly(desde, filas.get(pedido.id)!, {
          onLand: () => setRegresando(null),    // aparece justo antes del latido
          pulse: { strength: 0.55, span: 320 },
        })
      },
    },
    // Se confirma cuando el aviso se va solo, no antes.
    onDismiss: ({ reason }) => reason !== 'action' && api.archivar(pedido.id),
  })
}

// Una vez, cerca de la raíz de la app:
<GlassToaster toaster={avisos} side="bottom" align="center" labels={{ less: 'Mostrar menos', clear: 'Borrar' }} />

// En el botón Archivar: la primera gota ya no pierde cuadros.
<button onPointerEnter={(e) => warmFly(e.currentTarget)} onClick={() => archivar(pedido, i)}>Archivar</button>`

export function Deshacer() {
  const [avisos] = useState(() => createToaster({ duration: 6000 }))
  const [pedidos, setPedidos] = useState(PEDIDOS)
  const [archivados, setArchivados] = useState(0)
  const [regresando, setRegresando] = useState<string | null>(null)
  const filas = useRef(new Map<string, HTMLLIElement>())
  const vivo = useRef(true)
  // Al archivar, el botón enfocado se va con su fila: el foco pasa al pedido que toma su lugar.
  const siguiente = useRef<string | null>(null)
  const rescata = useFocusRescue(pedidos, () => filas.current.get(siguiente.current ?? '')?.querySelector('button'))

  // Los avisos se van con la demo.
  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
      avisos.dismiss()
    }
  }, [avisos])

  const regresar = (pedido: Pedido, lugar: number, desde: Point, aviso: Element | null) => {
    flushSync(() => {
      setPedidos((lista) => (lista.some((p) => p.id === pedido.id) ? lista : [...lista.slice(0, lugar), pedido, ...lista.slice(lugar)]))
      setRegresando(pedido.id)
    })
    const fila = filas.current.get(pedido.id)
    if (!fila) return setRegresando(null)
    void fly(desde, fila, {
      tone: 'marca',
      onLand: () => {
        if (!vivo.current) return
        flushSync(() => setRegresando(null))
        // El aviso se va: si el foco estaba en su «Deshacer», sigue en el pedido que regresó.
        const activo = document.activeElement
        if (!activo || activo === document.body || aviso?.contains(activo)) fila.querySelector('button')?.focus({ preventScroll: true })
      },
      pulse: { strength: 0.55, span: 320 },
    })
  }

  const archivar = (pedido: Pedido) => {
    const lugar = pedidos.findIndex((p) => p.id === pedido.id)
    if (lugar < 0) return
    siguiente.current = (pedidos[lugar + 1] ?? pedidos[lugar - 1])?.id ?? null
    rescata()
    setPedidos((lista) => lista.filter((p) => p.id !== pedido.id))
    avisos(`Pedido #${pedido.folio} archivado`, {
      description: `${pedido.cliente} · ${mxn(pedido.total)}`,
      action: {
        label: 'Deshacer',
        onAction: (event) => {
          const target = event?.target
          const boton = target instanceof Element ? target.closest('button') : null
          const desde = boton ? centerOf(boton) : { x: innerWidth / 2, y: innerHeight - 56 }
          regresar(pedido, lugar, desde, boton?.closest('[popover]') ?? null)
        },
      },
      onDismiss: ({ reason }) => {
        if (reason !== 'action' && vivo.current) setArchivados((n) => n + 1)
      },
    })
  }

  const reiniciar = () => {
    avisos.dismiss()
    setPedidos(PEDIDOS)
    setArchivados(0)
    setRegresando(null)
  }

  const activos = pedidos.length
  return (
    <RecipeSection
      meta={PATTERNS.deshacer}
      code={CODE}
      file="archivar-con-deshacer.tsx"
      onReset={reiniciar}
      hint="Archiva un pedido con el ícono de la caja y toca «Deshacer» en el aviso antes de seis segundos."
    >
      <PhoneFrame label="App de pedidos de Panadería La Espiga" time="08:42">
        <div className="flex items-center gap-2 px-4 pt-1 pb-3">
          <span aria-hidden className="grid size-8 place-items-center rounded-full text-muted-foreground">
            <Ico icon={ArrowLeft01Icon} size={18} />
          </span>
          <div className="flex min-w-0 flex-col">
            <p className="truncate text-micro text-faint">Panadería La Espiga</p>
            <h3 className="text-[15px] leading-tight font-semibold text-foreground">Pedidos para hoy</h3>
            <p aria-live="polite" className="truncate text-micro text-muted-foreground">
              {activos} por entregar{archivados > 0 && ` · ${archivados} ${archivados === 1 ? 'archivado' : 'archivados'}`}
            </p>
          </div>
        </div>
        <ul className="flex flex-col gap-2 px-3">
          {pedidos.map((pedido) => (
            <li
              key={pedido.id}
              ref={(el) => {
                if (el) filas.current.set(pedido.id, el)
                else filas.current.delete(pedido.id)
              }}
              className={cx('flex items-center gap-2.5 rounded-2xl border border-border bg-background py-2.5 pr-1.5 pl-2.5', regresando === pedido.id && 'invisible')}
            >
              <Avatar name={pedido.cliente} className="size-8 text-[11px]" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="truncate text-[13px] leading-tight font-semibold text-foreground">{pedido.cliente}</p>
                <p className="truncate text-micro text-muted-foreground">
                  #{pedido.folio} · {pedido.detalle}
                </p>
                <div className="mt-1 flex items-center justify-between gap-2">
                  <StatusPill tone={TONO[pedido.estado]} className="h-5 px-2 text-micro">
                    {pedido.estado}
                  </StatusPill>
                  <span className="text-[13px] leading-none font-semibold text-foreground tabular-nums">{mxn(pedido.total)}</span>
                </div>
              </div>
              <button
                type="button"
                aria-label={`Archivar el pedido ${pedido.folio} de ${pedido.cliente}`}
                title="Archivar"
                onPointerEnter={(e) => warmFly(e.currentTarget)}
                onFocus={(e) => warmFly(e.currentTarget)}
                onClick={() => archivar(pedido)}
                className="press grid size-9 shrink-0 place-items-center self-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring"
              >
                <Ico icon={Archive01Icon} size={18} />
              </button>
            </li>
          ))}
        </ul>
        {activos === 0 && (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 px-8 pb-16 text-center">
            <p className="text-ui font-semibold text-foreground">Todo entregado</p>
            <p className="text-caption text-muted-foreground">Los pedidos archivados siguen en tu historial.</p>
          </div>
        )}
      </PhoneFrame>
      <GlassToaster toaster={avisos} side="bottom" align="center" title="Archivados" aria-label="Avisos de pedidos" labels={{ less: 'Mostrar menos', clear: 'Borrar' }} />
    </RecipeSection>
  )
}
