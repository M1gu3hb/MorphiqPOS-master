import { useEffect, useMemo, useRef, useState } from 'react'

import { NEGOCIO } from '~/data/restaurante'
import type { VestidoFachada } from '~/maqueta/fachada'
import { CANTO_CALLE, CARTEL, LETRA_CANTO, LETRERO, PLACA, pintaCanto, pintaCartel, pintaLetrero, pintaPlaca } from '~/maqueta/pintado'
import { FRENTE } from '~/maqueta/sitios'
import { negocio } from '~/site/negocio-vivo'
import { usePrefs } from '~/site/prefs'
import { imagenFachada, TONOS_MAQUETA } from '~/tokens'

import { deFachada } from './quieta'
import { useRotulos } from './rotulos'
import { useViva } from './viva'

// La fachada del negocio en la pantalla. Completa: el 3D vivo, que se repinta con cada letra. Ligera, sin tarjeta de video
// o si algo falla: la misma fachada de frente, ya dibujada, con las mismas letras pintadas encima.

/** `prendida`: con las luces de la noche, mientras se mueve la hora en que cambia el día. */
export function Fachada({ prendida }: { prendida: boolean }) {
  const { tema, paleta, version } = usePrefs()
  const rotulos = useRotulos()
  const [sin3D, setSin3D] = useState(false)
  const noche = tema === 'dark'
  const tono = TONOS_MAQUETA[paleta ?? 'morphiq']
  const v = useMemo<VestidoFachada | null>(() => rotulos && { ...rotulos, noche, prendida, tono, mesas: NEGOCIO.mesas }, [rotulos, noche, prendida, tono])
  if (version === 'ligera' || sin3D) return <DeFrente v={v} />
  return <EnTresD v={v} paleta={paleta ?? 'morphiq'} como={() => ['fachada', negocio(), noche, prendida, tono]} alFallar={() => setSin3D(true)} />
}

function EnTresD({ v, paleta, como, alFallar }: { v: VestidoFachada | null; paleta: string; como: () => unknown; alFallar: () => void }) {
  const { lienzo, viva, lista, viste } = useViva((con) => import('~/maqueta/fachada-viva').then(({ montarFachada }) => montarFachada(con)), alFallar, como, () => deFachada(paleta))
  useEffect(() => (viva && v ? viste(viva.vestir(v)) : undefined), [viva, viste, v])
  return <canvas ref={lienzo} aria-hidden data-lista={lista ? '' : undefined} />
}

type Rotulo = keyof typeof FRENTE
const TAMANOS: Record<Rotulo, readonly [number, number]> = { letrero: LETRERO, canto: CANTO_CALLE, placa: PLACA, cartel: CARTEL }

function DeFrente({ v }: { v: VestidoFachada | null }) {
  const { tema, paleta } = usePrefs()
  const letrero = useRef<HTMLCanvasElement>(null)
  const canto = useRef<HTMLCanvasElement>(null)
  const placa = useRef<HTMLCanvasElement>(null)
  const cartel = useRef<HTMLCanvasElement>(null)
  const luz = v?.prendida ? 'dark' : tema
  // La de noche se trae antes, para que al mover la hora las luces se prendan sin esperar.
  useEffect(() => {
    if (tema !== 'dark') new Image().src = imagenFachada(paleta, 'dark')
  }, [paleta, tema])
  useEffect(() => {
    if (!v) return
    const noche = v.noche || !!v.prendida
    const en = (l: HTMLCanvasElement | null, pinta: (c: CanvasRenderingContext2D, w: number, h: number) => void) => {
      const c = l?.getContext('2d')
      if (!l || !c) return
      c.clearRect(0, 0, l.width, l.height)
      pinta(c, l.width, l.height)
    }
    en(letrero.current, (c, w, h) => pintaLetrero(c, w, h, { ...v, noche }))
    en(canto.current, (c, w, h) => pintaCanto(c, w, h, { ...v, noche }, LETRA_CANTO))
    en(placa.current, (c, w, h) => pintaPlaca(c, w, h, v.calle))
    en(cartel.current, (c, w, h) => pintaCartel(c, w, h, v.horario))
  }, [v])
  const lienzos = { letrero, canto, placa, cartel }
  return (
    <div className="ng-frente" aria-hidden>
      <div>
        <img src={imagenFachada(paleta, luz)} alt="" width={1400} height={930} draggable={false} />
        {(Object.keys(FRENTE) as Rotulo[]).map((k) => {
          const [x0, y0, x1, y1] = FRENTE[k]
          return <canvas key={k} ref={lienzos[k]} width={TAMANOS[k][0]} height={TAMANOS[k][1]} style={{ left: `${x0 * 100}%`, top: `${y0 * 100}%`, width: `${(x1 - x0) * 100}%`, height: `${(y1 - y0) * 100}%` }} />
        })}
      </div>
    </div>
  )
}
