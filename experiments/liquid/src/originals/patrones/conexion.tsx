import { CheckmarkCircle02Icon, CloudUploadIcon, Location01Icon, WifiDisconnected02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { cx } from '@/site/ui'

import { scan } from '../fx'
import { mxn } from '../mx'
import { OptionChip, PhoneFrame, StatusPill } from '../parts'
import { Ico, RecipeSection, ToolbarLabel, useLock, useRelojEscena, wait } from './kit'
import { PATTERNS } from './meta'

// 05 · Sin conexión / Conectado: `scan` desde arriba. Ámbar al perder la señal (con una franja fija que
// dice qué pasa con lo que se registre) y verde al volver, con la página inclinada mientras se envía la cola.

type Visita = { id: string; negocio: string; zona: string; pedido: number | null; estado: 'enviado' | 'cola' | 'pendiente' }

const VISITAS: Visita[] = [
  { id: 'v1', negocio: 'Abarrotes Doña Lupe', zona: 'Centro, Monterrey', pedido: 2340, estado: 'enviado' },
  { id: 'v2', negocio: 'Ferretería El Tornillo', zona: 'Mitras Centro', pedido: 1185.5, estado: 'enviado' },
  { id: 'v3', negocio: 'Miscelánea La Güera', zona: 'Obispado', pedido: null, estado: 'pendiente' },
  { id: 'v4', negocio: 'Cremería Los Altos', zona: 'San Jerónimo', pedido: null, estado: 'pendiente' },
  { id: 'v5', negocio: 'Farmacia San Rafael', zona: 'Cumbres', pedido: null, estado: 'pendiente' },
]
const MONTOS = [1640, 2215.8, 968.4]

const CODE = `import { useEffect } from 'react'
import { scan } from '@/originals/fx'

useEffect(() => {
  let espera = 0
  const sinSenal = () => {
    // Un corte de un segundo no cuenta: espera antes de declararlo.
    espera = window.setTimeout(() => scan('top', { tone: 'aviso', change: () => setEnLinea(false) }), 2500)
  }
  const conSenal = () => {
    clearTimeout(espera)
    if (enLinea) return
    // La página espera inclinada mientras se envía la cola; la banda verde cruza al terminar.
    scan('top', {
      tone: 'exito',
      work: sincronizarCola(),
      change: () => {
        setEnLinea(true)
        setAviso(\`\${cola.length} pedidos enviados · \${hora()}\`)
      },
    })
  }
  addEventListener('offline', sinSenal)
  addEventListener('online', conSenal)
  return () => {
    clearTimeout(espera)
    removeEventListener('offline', sinSenal)
    removeEventListener('online', conSenal)
  }
}, [enLinea, cola])`

export function Conexion() {
  const [enLinea, setEnLinea] = useState(true)
  const [visitas, setVisitas] = useState(VISITAS)
  const [aviso, setAviso] = useState<string | null>(null)
  const [reloj, sello] = useRelojEscena('11:18')
  const { busy, run, alive } = useLock()
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const cola = visitas.filter((v) => v.estado === 'cola').length

  const cortar = () =>
    run(() => {
      window.clearTimeout(timer.current)
      setAviso(null)
      scan('top', { tone: 'aviso', change: () => setEnLinea(false) })
    })

  const volver = () =>
    run(() => {
      const enviados = visitas.filter((v) => v.estado === 'cola').length
      scan('top', {
        tone: 'exito',
        // Lo que tarda la cola en salir: la página espera inclinada.
        work: wait(enviados ? 1300 : 700),
        change: () => {
          setEnLinea(true)
          setVisitas((lista) => lista.map((v) => (v.estado === 'cola' ? { ...v, estado: 'enviado' } : v)))
          setAviso(enviados === 0 ? `Conectado · Todo al día` : `Conectado · ${enviados === 1 ? '1 pedido enviado' : `${enviados} pedidos enviados`} a las ${sello()}`)
          window.clearTimeout(timer.current)
          timer.current = window.setTimeout(() => alive.current && setAviso(null), 4500)
        },
      })
    })

  // La señal de verdad también cuenta: con el equipo sin red, la demo lo dice.
  useEffect(() => {
    const off = () => enLinea && void cortar()
    const on = () => !enLinea && void volver()
    addEventListener('offline', off)
    addEventListener('online', on)
    return () => {
      removeEventListener('offline', off)
      removeEventListener('online', on)
    }
  })

  const registrar = () => {
    const siguiente = visitas.find((v) => v.estado === 'pendiente')
    if (!siguiente) return
    const monto = MONTOS[visitas.filter((v) => v.pedido !== null).length % MONTOS.length]
    setVisitas((lista) => lista.map((v) => (v.id === siguiente.id ? { ...v, pedido: monto, estado: enLinea ? 'enviado' : 'cola' } : v)))
  }

  const reiniciar = () => {
    window.clearTimeout(timer.current)
    setEnLinea(true)
    setVisitas(VISITAS)
    setAviso(null)
  }

  const quedan = visitas.some((v) => v.estado === 'pendiente')

  return (
    <RecipeSection
      meta={PATTERNS.conexion}
      code={CODE}
      file="estado-de-conexion.tsx"
      onReset={reiniciar}
      resetDisabled={busy}
      toolbar={
        <>
          <ToolbarLabel>Señal</ToolbarLabel>
          <OptionChip selected={enLinea} onClick={() => !enLinea && !busy && void volver()}>
            En línea
          </OptionChip>
          <OptionChip selected={!enLinea} onClick={() => enLinea && !busy && void cortar()}>
            Sin señal
          </OptionChip>
        </>
      }
      hint="Quita la señal, registra un pedido (queda en la cola del teléfono) y regrésala: la página espera inclinada mientras se envía y la banda verde lo confirma."
    >
      <PhoneFrame label="App de ventas en ruta" time={reloj}>
        <div className="flex items-start justify-between gap-2 px-4 pt-1 pb-3">
          <div className="flex min-w-0 flex-col">
            <h3 className="text-[15px] leading-tight font-semibold text-foreground">Ruta de hoy</h3>
            <p className="truncate text-micro text-muted-foreground">Distribuidora Sierra Madre · Luis Ángel</p>
          </div>
          <span
            title={enLinea ? 'En línea' : 'Sin conexión'}
            className={cx('grid size-8 shrink-0 place-items-center rounded-full', enLinea ? 'bg-muted text-muted-foreground' : 'bg-[#fff1c9] text-[#6b3d00] dark:bg-[#3a2600] dark:text-[#ffbf3d]')}
          >
            <Ico icon={enLinea ? CloudUploadIcon : WifiDisconnected02Icon} size={16} />
          </span>
        </div>

        <div aria-live="polite" className="px-3">
          {!enLinea ? (
            <div className="flex gap-2.5 rounded-2xl border border-[#e08600]/40 bg-[#fff1c9] px-3 py-2.5 text-[#4d2c00] dark:border-[#ffbf3d]/30 dark:bg-[#2a1c00] dark:text-[#ffe3a3]">
              <Ico icon={WifiDisconnected02Icon} size={16} className="mt-0.5" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <p className="text-caption font-semibold">Sin conexión{cola > 0 && ` · ${cola} por enviar`}</p>
                <p className="text-micro text-pretty opacity-85">Tus pedidos se guardan en el teléfono y se envían solos al volver la señal.</p>
              </div>
            </div>
          ) : aviso ? (
            <div className="flex items-center gap-2.5 rounded-2xl border border-ok/35 bg-ok/12 px-3 py-2.5 text-foreground">
              <Ico icon={CheckmarkCircle02Icon} size={16} className="text-ok" />
              <p className="text-caption font-semibold">{aviso}</p>
            </div>
          ) : null}
        </div>

        <ul className="mt-2 flex flex-col px-3">
          {visitas.map((v) => (
            <li key={v.id} className="flex items-center gap-2.5 border-b border-border px-1 py-2 last:border-b-0">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                <Ico icon={Location01Icon} size={15} />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <p className="truncate text-[13px] leading-tight font-semibold text-foreground">{v.negocio}</p>
                <div className="flex items-center justify-between gap-2">
                  <p className="truncate text-micro text-muted-foreground">{v.pedido === null ? v.zona : `Pedido ${mxn(v.pedido)}`}</p>
                  {v.estado === 'enviado' ? (
                    <StatusPill tone="ok" className="h-5 shrink-0 px-2 text-micro">
                      Enviado
                    </StatusPill>
                  ) : v.estado === 'cola' ? (
                    <StatusPill tone="warn" className="h-5 shrink-0 px-2 text-micro">
                      En el teléfono
                    </StatusPill>
                  ) : (
                    <StatusPill className="h-5 shrink-0 px-2 text-micro">Por visitar</StatusPill>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-auto px-3 pb-2">
          <button
            type="button"
            onClick={registrar}
            disabled={!quedan}
            className="press h-11 w-full rounded-xl bg-brand text-[13px] font-semibold text-white hover:bg-brand/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-45"
          >
            {quedan ? 'Registrar pedido de la siguiente visita' : 'Ruta completa'}
          </button>
        </div>
      </PhoneFrame>
    </RecipeSection>
  )
}
