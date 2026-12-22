import { useState } from 'react'
import { flushSync } from 'react-dom'

import { TONE_COLORS, TONE_LABELS, turn, warmTurn } from '@/originals/fx'
import type { Tone } from '@/originals/fx'
import { ToneSwatch } from '@/originals/parts'
import { Inline } from '@/site/chrome'
import { cx } from '@/site/ui'

import { Salto, useModo } from './indice'
import { useMoment } from './kit'

// Los seis tonos del giro: qué resultado dice cada color, la forma de su movimiento y en qué caso de
// esta página aparece. «Probar» gira la pantalla con ese tono desde el botón, uno a la vez. Con
// movimiento reducido o sin WebGL2 quedan los colores, que son los mismos que usa la interfaz.
//
// Las muestras son bloques de color plano (sin degradados): la foto de la página que toma el motor al
// inclinarla tiene que verlas igual.

type Caso = { id: string; nombre: string }

const TONOS: { tone: Tone; para: string; forma: string; casos: Caso[] }[] = [
  {
    tone: 'exito',
    para: 'Pago aprobado, trato ganado.',
    forma: 'El golpe completo, con un respiro para que el botón muestre su palomita.',
    casos: [{ id: 'cobrar', nombre: 'Cobrar' }],
  },
  {
    tone: 'error',
    para: 'Un rechazo que te lleva a otra pantalla.',
    forma: 'Corto y seco: el golpe llega fuerte y la ola es breve, casi sin partículas.',
    casos: [{ id: 'rechazar', nombre: 'Rechazar' }],
  },
  {
    tone: 'aviso',
    para: 'Atención sin alarma: la sesión de caja está por vencer, quedan pocas piezas.',
    forma: 'Lento y suave, sin golpe fuerte: una ola larga y baja que pide atención sin asustar.',
    casos: [],
  },
  {
    tone: 'marca',
    para: 'El neutro de Morphiq, para lo que no es éxito ni error. Es el tono por defecto.',
    forma: 'La ola del kit, tal cual.',
    casos: [
      { id: 'escanear', nombre: 'Escanear' },
      { id: 'agregar', nombre: 'Agregar' },
    ],
  },
  {
    tone: 'oro',
    para: 'Celebrar: la meta del trimestre, el récord del día.',
    forma: 'Más partículas, más grandes y más lejos. Resérvalo para que siga valiendo.',
    casos: [{ id: 'celebrar', nombre: 'Celebrar' }],
  },
  {
    tone: 'noche',
    para: 'Cerrar el día o entrar al modo nocturno.',
    forma: 'Pausado y profundo: mientras la página se inclina, el resto de la pantalla se oscurece un poco.',
    casos: [{ id: 'turno', nombre: 'Cambiar de turno' }],
  },
]

/** Los seis tonos: color, uso, forma del movimiento, dónde aparece en la página y «Probar». */
export function Tonos() {
  const modo = useModo()
  // Un giro a la vez para toda la tabla, con el mismo respiro que los casos (2.6 s como mínimo).
  const { busy, run } = useMoment({ min: 2600 })
  const [activo, setActivo] = useState<Tone | null>(null)
  const [anuncio, setAnuncio] = useState('')

  const probar = (tone: Tone, boton: HTMLButtonElement) =>
    run(() => {
      // «En curso» entra antes de la foto de la página.
      flushSync(() => {
        setActivo(tone)
        setAnuncio(`Giro de pantalla en tono ${TONE_LABELS[tone]}.`)
      })
      turn(boton, { tone })
    })

  const animado = modo === 'completo'
  const nota = modo === 'reducido' ? 'Tienes activado el movimiento reducido' : modo === 'sin-webgl' ? 'Este equipo no tiene WebGL2' : ''

  return (
    <section id="tonos" aria-labelledby="tonos-titulo" className="flex flex-col gap-10 border-t border-border pt-14 sm:pt-20">
      <div className="flex flex-col gap-4">
        <span className="font-mono text-caption tracking-[0.14em] text-faint uppercase">Los seis tonos</span>
        <h2 id="tonos-titulo" className="text-[30px] leading-[1.08] font-semibold tracking-[-0.03em] text-balance text-foreground sm:text-[36px]">
          El color dice el resultado
        </h2>
        <p className="max-w-[62ch] text-body text-pretty text-muted-foreground">
          <Inline text="Cada giro lleva un tono: el color dice qué pasó y la forma del movimiento lo confirma. Usa los mismos colores en tu interfaz con `TONE_COLORS`, para que el botón y la ola hablen el mismo color." />
        </p>
        {nota && (
          <p className="text-caption text-pretty text-faint">
            {nota}: aquí no hay giro que probar, pero los colores y su significado son los mismos.
          </p>
        )}
      </div>

      <ul className="grid gap-px overflow-hidden rounded-2xl border border-border bg-border sm:grid-cols-2 xl:grid-cols-3">
        {TONOS.map((t) => {
          const [profundo, vivo, claro, palido] = TONE_COLORS[t.tone]
          const nombre = TONE_LABELS[t.tone]
          const enCurso = busy && activo === t.tone
          return (
            <li key={t.tone} className="flex gap-4 bg-background p-5 sm:p-6">
              {/* La muestra: los cuatro colores del tono, del pálido al profundo, como una tarjeta de pintura. */}
              <span aria-hidden className="grid w-10 shrink-0 grid-rows-4 overflow-hidden rounded-lg border border-border">
                {[palido, claro, vivo, profundo].map((color) => (
                  <span key={color} style={{ background: color }} />
                ))}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                  <h3 className="text-body font-semibold text-foreground">{nombre}</h3>
                  <code className="font-mono text-caption text-faint">tone: '{t.tone}'</code>
                </div>
                <p className="text-body-sm text-pretty text-foreground">{t.para}</p>
                <p className="text-caption text-pretty text-muted-foreground">{t.forma}</p>
                <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pt-2">
                  <p className="text-caption text-faint">
                    {t.casos.length === 0 ? (
                      'Sin caso en esta página.'
                    ) : (
                      <>
                        En la página:{' '}
                        {t.casos.map((c, i) => (
                          <span key={c.id}>
                            {i > 0 && ' y '}
                            <Salto id={c.id} className="text-muted-foreground hover:text-foreground">
                              {c.nombre}
                            </Salto>
                          </span>
                        ))}
                      </>
                    )}
                  </p>
                  {animado && (
                    <button
                      type="button"
                      onClick={(e) => !busy && probar(t.tone, e.currentTarget)}
                      onPointerEnter={(e) => warmTurn(e.currentTarget)}
                      onFocus={(e) => warmTurn(e.currentTarget)}
                      aria-disabled={busy || undefined}
                      aria-label={enCurso ? `En curso: giro en tono ${nombre}` : `Probar el giro en tono ${nombre}`}
                      className={cx(
                        'press ml-auto inline-flex h-8 shrink-0 items-center gap-2 rounded-full border border-border-strong bg-surface pr-3.5 pl-2.5 text-ui font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
                        busy ? 'cursor-progress text-muted-foreground' : 'text-foreground hover:border-brand/45 hover:bg-muted',
                      )}
                    >
                      <ToneSwatch tone={t.tone} className="size-2.5" />
                      {enCurso ? 'En curso' : 'Probar'}
                    </button>
                  )}
                </div>
              </div>
            </li>
          )
        })}
      </ul>

      <p role="status" className="sr-only">
        {anuncio}
      </p>
    </section>
  )
}
