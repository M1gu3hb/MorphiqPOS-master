import { ArrowLeft01Icon, Call02Icon, Delete02Icon, Mail01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useRef, useState } from 'react'

import { cx } from '@/site/ui'

import { useHold } from '../fx'
import { mxn } from '../mx'
import { Kbd, PhoneFrame } from '../parts'
import { Avatar, Ico, RecipeSection, quiet, useFocusRescue, wait } from './kit'
import { PATTERNS } from './meta'

// 03 · Eliminar manteniendo presionado: `useHold`. Mientras se sostiene, la página se recoge hacia el
// dedo y el botón se llena; completo, da un golpe y borra. Soltado antes, regresa y no pasa nada.

const HOLD = 1400

const CODE = `import { useRef, useState } from 'react'
import { useHold } from '@/originals/fx'

export function EliminarCliente({ cliente, onEliminado }: Props) {
  const relleno = useRef<HTMLSpanElement>(null)
  const [aviso, setAviso] = useState('')
  const boton = useHold<HTMLButtonElement>({
    duration: 1400,
    // Cada cuadro: el avance se dibuja DENTRO del botón, que queda vivo mientras la página se recoge.
    onProgress: (p) => relleno.current?.style.setProperty('scale', \`\${p} 1\`),
    onCancel: () => setAviso('Soltaste antes de tiempo: no se eliminó nada.'),
    onDone: () => api.eliminarCliente(cliente.id).then(onEliminado),
  })
  return (
    <>
      {/* Sin onClick: useHold escucha el puntero y Espacio o Intro sostenidos. */}
      <button ref={boton} type="button" className="relative overflow-hidden rounded-xl border border-danger">
        <span ref={relleno} aria-hidden className="absolute inset-0 origin-left bg-danger/20" style={{ scale: '0 1' }} />
        <span className="relative">Mantén presionado para eliminar</span>
      </button>
      <p aria-live="polite">{aviso}</p>
    </>
  )
}`

type Fase = 'quieto' | 'sosteniendo' | 'hecho'

/**
 * La ficha del cliente con su botón. Se monta de nuevo al reiniciar (`key`): `useHold` se conecta al
 * botón al montarse.
 */
function Ficha({ onEliminado }: { onEliminado: () => void }) {
  const [fase, setFase] = useState<Fase>('quieto')
  const [aviso, setAviso] = useState('')
  const relleno = useRef<HTMLSpanElement>(null)
  const vivo = useRef(true)
  const timer = useRef(0)
  // El avance sube mientras se sostiene y baja cuando el botón regresa: sólo la subida cuenta como «sosteniendo».
  const ultimo = useRef(0)
  useEffect(() => {
    vivo.current = true
    return () => {
      vivo.current = false
      window.clearTimeout(timer.current)
    }
  }, [])

  const boton = useHold<HTMLButtonElement>({
    duration: HOLD,
    onProgress: (p) => {
      relleno.current?.style.setProperty('scale', `${p.toFixed(4)} 1`)
      const sube = p > ultimo.current
      ultimo.current = p
      if (sube && p > 0.02 && fase === 'quieto') {
        window.clearTimeout(timer.current)
        setAviso('')
        setFase('sosteniendo')
      }
    },
    onCancel: () => {
      setFase('quieto')
      setAviso('Soltaste antes de tiempo: no se eliminó nada.')
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => vivo.current && setAviso(''), 3200)
    },
    onDone: async () => {
      setFase('hecho')
      setAviso('')
      // El golpe y la onda terminan; luego la pantalla cambia.
      await wait(260)
      await quiet(2500)
      if (vivo.current) onEliminado()
    },
  })

  return (
    <div className="flex flex-1 flex-col">
      <div className="flex items-center gap-1 px-3 pb-1">
        <span aria-hidden className="grid size-8 place-items-center text-muted-foreground">
          <Ico icon={ArrowLeft01Icon} size={18} />
        </span>
        <span className="text-caption font-medium text-muted-foreground">Clientes</span>
      </div>
      <div className="flex flex-col items-center gap-2 px-5 pt-2 text-center">
        <Avatar name="Ximena Robles" color="#7c3aed" className="size-14 text-[17px]" />
        <div className="flex flex-col gap-0.5">
          <h3 className="text-[17px] font-semibold text-foreground">Ximena Robles</h3>
          <p className="text-caption text-muted-foreground">Gerente general · Hotel Casa Jacaranda</p>
        </div>
      </div>
      <dl className="mx-4 mt-4 grid grid-cols-2 gap-2">
        {[
          ['Compras en 2026', mxn(84320)],
          ['Pedidos', '37'],
          ['Último pedido', '2 dic.'],
          ['Saldo', mxn(0)],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-col gap-0.5 rounded-xl border border-border bg-background px-3 py-2">
            <dt className="text-micro text-muted-foreground">{k}</dt>
            <dd className="text-[13px] font-semibold text-foreground tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <div className="mx-4 mt-3 flex flex-col gap-1.5 text-caption text-muted-foreground">
        <span className="flex items-center gap-2">
          <Ico icon={Call02Icon} size={14} />
          55 4120 8813
        </span>
        <span className="flex items-center gap-2">
          <Ico icon={Mail01Icon} size={14} />
          ximena@casajacaranda.mx
        </span>
      </div>
      <div className="mt-auto flex flex-col gap-2 px-4 pb-3">
        <p className="text-micro text-pretty text-muted-foreground">Se borran sus datos, sus 37 pedidos y su historial. No se puede deshacer.</p>
        <button
          ref={boton}
          data-foco
          type="button"
          aria-describedby="eliminar-aviso"
          className={cx(
            'relative flex h-12 w-full items-center justify-center overflow-hidden rounded-xl border text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-danger',
            fase === 'hecho' ? 'border-danger bg-danger text-white' : 'border-danger/70 bg-background text-danger',
          )}
        >
          <span ref={relleno} aria-hidden className={cx('absolute inset-0 origin-left bg-danger/18', fase === 'hecho' && 'hidden')} style={{ scale: '0 1' }} />
          <span className="relative flex items-center gap-2">
            <Ico icon={fase === 'hecho' ? Tick02Icon : Delete02Icon} size={16} stroke={2} />
            {fase === 'hecho' ? 'Eliminando cliente' : fase === 'sosteniendo' ? 'Sigue presionando…' : 'Mantén presionado para eliminar'}
          </span>
        </button>
        <p id="eliminar-aviso" aria-live="polite" className="min-h-4 text-center text-micro text-muted-foreground">
          {aviso}
        </p>
      </div>
    </div>
  )
}

export function Eliminar() {
  const [eliminado, setEliminado] = useState(false)
  // Cada reinicio monta una ficha nueva (y su botón con useHold).
  const [vuelta, setVuelta] = useState(0)
  // La ficha y la pantalla de «se eliminó» se reemplazan: el foco pasa al botón de la vista nueva.
  const rescata = useFocusRescue(`${eliminado}-${vuelta}`, () => document.querySelector<HTMLElement>('#eliminar [data-foco]'))
  const reiniciar = () => {
    rescata()
    setEliminado(false)
    setVuelta((n) => n + 1)
  }
  return (
    <RecipeSection
      meta={PATTERNS.eliminar}
      code={CODE}
      file="eliminar-cliente.tsx"
      onReset={reiniciar}
      hint={
        <>
          Mantén presionado el botón rojo 1.4 s; suelta antes y no pasa nada. Con teclado: enfócalo y mantén <Kbd className="mx-0.5">Espacio</Kbd>.
        </>
      }
    >
      <PhoneFrame label="Ficha de cliente en el CRM" time="17:05">
        <p aria-live="polite" className="sr-only">
          {eliminado ? 'Ximena Robles se eliminó.' : ''}
        </p>
        {eliminado ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-7 pb-14 text-center">
            <span aria-hidden className="grid size-14 place-items-center rounded-full bg-muted text-muted-foreground">
              <Ico icon={Delete02Icon} size={24} />
            </span>
            <p className="text-body font-semibold text-balance text-foreground">
              Ximena Robles se eliminó
            </p>
            <p className="text-caption text-pretty text-muted-foreground">Sus 37 pedidos ya no aparecen en tus reportes ni en las búsquedas.</p>
            <button
              data-foco
              type="button"
              onClick={reiniciar}
              className="press mt-2 h-9 rounded-full border border-border-strong px-4 text-caption font-semibold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              Volver a la demo
            </button>
          </div>
        ) : (
          <Ficha
            key={vuelta}
            onEliminado={() => {
              rescata()
              setEliminado(true)
            }}
          />
        )}
      </PhoneFrame>
    </RecipeSection>
  )
}
