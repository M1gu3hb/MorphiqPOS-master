import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'

import { useHold } from '@/originals/fx'
import { PRODUCTOS, desglose, hora, mxn } from '@/originals/mx'
import { Kbd, StatusPill } from '@/originals/parts'
import { cx } from '@/site/ui'

import { EffectSection, Line, LiveTag, Panel, Rule, quiet, useMoment, wait } from './kit'
import { effect } from './meta'

// 06 · Cancelar: mantén para confirmar. Lo que no tiene vuelta atrás se sostiene: mientras sostienes, la
// página se recoge hacia el botón; suelta antes y regresa con un resorte; completa y recibe el golpe.
// El anillo de avance va DENTRO del botón: es lo único vivo mientras la página es una foto.

const CODE = `import { useHold } from '@/originals/fx'

const boton = useHold<HTMLButtonElement>({
  duration: 1400,
  onProgress: setAvance, // el anillo vive dentro del botón
  onDone: () => cancelarVenta(folio),
  onCancel: () => setAviso('Soltaste antes: la venta sigue activa.'),
})

// Sin onClick: se sostiene con el dedo, el mouse, Espacio o Intro.
<button ref={boton}>
  <Anillo avance={avance} /> Mantén para cancelar venta
</button>`

const DURACION = 1400
const LINEAS = [
  { cant: 2, producto: PRODUCTOS[2] },
  { cant: 1, producto: PRODUCTOS[4] },
  { cant: 1, producto: PRODUCTOS[3] },
]
const TOTAL = LINEAS.reduce((s, l) => s + l.cant * l.producto.precio, 0)
const { subtotal: SUBTOTAL, iva: IVA_TOTAL } = desglose(TOTAL)

export function Cancelar() {
  const meta = effect('cancelar')
  const { busy, run } = useMoment({ min: 600 })
  const [avance, setAvance] = useState(0)
  const [cancelada, setCancelada] = useState('')
  const [aviso, setAviso] = useState('')
  // «Repetir» suelta Espacio cuando el sostenido termina (no a un tiempo fijo: en un equipo lento el
  // último cuadro puede llegar tarde y soltar antes lo cancelaría).
  const alTerminar = useRef<(() => void) | null>(null)
  // El avance más reciente: dice si el sostenido de «Repetir» de verdad empezó.
  const progreso = useRef(0)
  const boton = useHold<HTMLButtonElement>({
    duration: DURACION,
    onProgress: (p) => {
      progreso.current = p
      setAvance(p)
    },
    onDone: () => {
      setAviso('')
      setCancelada(hora())
      alTerminar.current?.()
    },
    onCancel: (p) => p > 0.08 && setAviso('Soltaste antes: la venta sigue activa.'),
  })

  const reiniciar = () => {
    setCancelada('')
    setAviso('')
    setAvance(0)
  }

  // Un sostenido nuevo toma la foto de la página al empezar: el «Soltaste antes» del intento anterior se
  // borra antes (en la fase de captura, antes que las escuchas de useHold) para no quedarse en la foto.
  const empezar = () => {
    if (aviso && !cancelada) flushSync(() => setAviso(''))
  }

  /** Repetir: un sostenido completo con el teclado (Espacio), como lo haría alguien en la caja. */
  const repetir = () =>
    run(async () => {
      flushSync(reiniciar)
      const el = boton.current
      if (!el) return
      const espacio = (type: 'keydown' | 'keyup') => el.dispatchEvent(new KeyboardEvent(type, { key: ' ', bubbles: true, cancelable: true }))
      // Un sostenido recién completado sigue soltando la página (su onda) y hasta que termina no acepta
      // otro: espera a que la página quede quieta y, si aun así no arranca, suelta y vuelve a intentar.
      for (let intento = 0; intento < 3; intento++) {
        await quiet(20000)
        progreso.current = 0
        const terminado = new Promise<void>((done) => (alTerminar.current = done))
        espacio('keydown')
        await wait(400)
        if (progreso.current === 0) {
          alTerminar.current = null
          espacio('keyup')
          continue
        }
        await Promise.race([terminado, wait(DURACION * 4)])
        alTerminar.current = null
        await wait(120)
        espacio('keyup')
        return
      }
    })

  return (
    <EffectSection
      meta={meta}
      code={CODE}
      file="caja/cancelar.tsx"
      busy={busy}
      onReplay={repetir}
      toolbar={<LiveTag>Venta registrada</LiveTag>}
      status={cancelada ? `Venta 000742 cancelada a las ${cancelada}. Reembolso de ${mxn(TOTAL)} a la tarjeta Visa terminación 4821.` : ''}
      hint={
        <>
          Mantén presionado el botón con el dedo, el mouse o <Kbd>Espacio</Kbd>. Suelta antes de que el anillo se llene y no pasa nada.
        </>
      }
    >
      <Panel className="max-w-[360px]">
        <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-3.5">
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-body-sm font-semibold">Venta 000742</span>
            <span className="truncate text-caption text-muted-foreground">Caja 1 · 12:58 · Diego H.</span>
          </span>
          <StatusPill tone={cancelada ? 'danger' : 'ok'}>{cancelada ? 'Cancelada' : 'Pagada'}</StatusPill>
        </div>
        <div className="flex flex-col gap-4 px-5 pt-4 pb-5">
          <div className={cx('flex flex-col gap-2', cancelada && 'line-through decoration-danger/70')}>
            {LINEAS.map(({ cant, producto }) => (
              <Line
                key={producto.id}
                label={
                  <>
                    <span className="text-foreground tabular-nums">{cant} ×</span> {producto.nombre}
                  </>
                }
                value={mxn(cant * producto.precio)}
              />
            ))}
          </div>
          <Rule dashed />
          <div className="flex flex-col gap-1.5">
            <Line label="Subtotal" value={mxn(SUBTOTAL)} />
            <Line label="IVA 16 %" value={mxn(IVA_TOTAL)} />
            <Line label={cancelada ? 'Reembolso' : 'Total'} value={cancelada ? `−${mxn(TOTAL)}` : mxn(TOTAL)} strong className={cx('pt-1', cancelada && 'text-danger')} />
          </div>

          {/*
            Siempre montado: useHold escucha a este mismo botón desde que se monta. Es lo único vivo
            mientras la página se recoge, así que el «cancelada» se ve primero aquí; el ticket cambia
            cuando la página se suelta.
          */}
          <div className="flex flex-col gap-2">
            <button
              ref={boton}
              type="button"
              aria-describedby="cancelar-ayuda"
              aria-disabled={cancelada ? true : undefined}
              onPointerDownCapture={(e) => e.isPrimary && e.button === 0 && empezar()}
              onKeyDownCapture={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && empezar()}
              className={cx(
                'press relative inline-flex h-12 items-center justify-center gap-3 rounded-xl border px-4 text-body-sm font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                cancelada ? 'border-danger bg-danger text-white' : 'border-danger/50 bg-surface text-danger hover:bg-danger/8',
              )}
            >
              <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden>
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity={cancelada ? 1 : 0.25} strokeWidth="2.5" />
                {/* El avance empieza arriba y va con las manecillas: un trazo que ya empieza ahí (la foto no ve rotaciones). */}
                {!cancelada && avance > 0.01 && <path d="M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18" pathLength={1} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeDasharray={`${avance} 1`} />}
                {cancelada && <path d="m8 12.5 2.6 2.6L16 9.7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />}
              </svg>
              {cancelada ? (
                `Venta cancelada · ${cancelada}`
              ) : (
                <span>
                  Mantén para cancelar<span className="max-sm:hidden"> venta</span>
                </span>
              )}
            </button>
            {cancelada ? (
              <div className="flex flex-col gap-3 pt-1">
                <p className="text-center text-caption text-pretty text-muted-foreground">El reembolso a Visa •••• 4821 tarda de 3 a 5 días hábiles.</p>
                <button
                  type="button"
                  onClick={reiniciar}
                  className="press h-10 rounded-xl border border-border-strong text-ui font-semibold text-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                >
                  Volver a la venta
                </button>
              </div>
            ) : (
              <p id="cancelar-ayuda" aria-live="polite" className={cx('min-h-[18px] text-center text-caption', aviso ? 'text-foreground' : 'text-faint')}>
                {aviso || 'Sostén 1.4 s. No se puede deshacer.'}
              </p>
            )}
          </div>
        </div>
      </Panel>
    </EffectSection>
  )
}
