import { useEffect, useRef, useState } from 'react'

import { usePrefs } from '~/site/prefs'

import type { Mostrador as Escena } from './cajones'
import type { Vivos } from './cajones-vivos'
import { VISTA, type Caja } from './casos'
import type { Recuadro } from './cajones-vivos'
import { enDos } from './cajones'
import RECUADROS from './recuadros.json'

// El mostrador en la pantalla. Completa: el 3D vivo. Ligera: el mismo mostrador de frente, ya dibujado, con los nombres y
// las iniciales en letras de verdad encima.

export function MostradorVivo({ escena }: { escena: Omit<Escena, 'noche'> }) {
  const { tema } = usePrefs()
  const lienzo = useRef<HTMLCanvasElement>(null)
  const vivos = useRef<Vivos | null>(null)
  const [lista, setLista] = useState(false)
  useEffect(() => {
    let sigue = true
    const viste = async () => {
      const [{ montarMostrador }] = await Promise.all([import('./cajones-vivos'), document.fonts.load('500 40px Geist'), document.fonts.load('600 40px Geist')])
      if (!sigue || !lienzo.current) return
      vivos.current ??= montarMostrador(lienzo.current, VISTA)
      vivos.current.vestir({ noche: tema === 'dark', ...escena })
      setLista(true)
    }
    void viste()
    return () => {
      sigue = false
    }
  }, [escena, tema])
  useEffect(() => () => vivos.current?.desmontar(), [])
  return <canvas ref={lienzo} aria-hidden data-lista={lista ? '' : undefined} />
}

/** El nombre en su rótulo: en un renglón, o en dos si es largo. */
function Rotulo({ nombre, en: [x = 0, y = 0, w = 0, h = 0] }: { nombre: string; en: number[] }) {
  const cabe = (s: string, tope: number) => Math.min(tope, (w * 0.9) / (s.length * 0.53))
  const renglones = cabe(nombre, h * 0.6) < h * 0.36 ? enDos(nombre) : [nombre]
  const talla = Math.min(...renglones.map((r) => cabe(r, renglones.length > 1 ? h * 0.36 : h * 0.6)))
  return renglones.map((r, i) => (
    <text key={r} x={x + w / 2} y={y + h / 2 + talla * 0.35 + (i - (renglones.length - 1) / 2) * talla * 1.12} fontSize={talla} fontWeight={500}>
      {r}
    </text>
  ))
}

export function MostradorLigero({ caso, cajas }: { caso: string; cajas: readonly Caja[] }) {
  const { tema } = usePrefs()
  const luz = tema === 'dark' ? 'noche' : 'dia'
  const lugares = (RECUADROS as Record<string, Recuadro[]>)[caso] ?? []
  return (
    <div className="ac-frente">
      <img src={`/morphiqpos/assets/cajas/${caso}-${luz}.webp`} alt="" width={1350} height={1290} draggable={false} />
      <svg viewBox="0 0 1350 1290" aria-hidden>
        {lugares.map(({ id, rotulo, ficha, fecha }) => {
          const c = cajas.find((x) => x.id === id)
          return (
          <g key={id} fill="#17131f" textAnchor="middle">
            <Rotulo nombre={c?.nombre ?? ''} en={rotulo} />
            {fecha && (
              <>
                <text x={fecha[0]! + fecha[2]! / 2} y={fecha[1]! + fecha[3]! * 0.56} fontSize={fecha[3]! * 0.52} fontWeight={600}>
                  20
                </text>
                <text x={fecha[0]! + fecha[2]! / 2} y={fecha[1]! + fecha[3]! * 0.86} fontSize={fecha[3]! * 0.24} fontWeight={500}>
                  DIC
                </text>
              </>
            )}
            {c?.quien && ficha && (
              <text x={ficha[0]! + ficha[2]! / 2} y={ficha[1]! + ficha[3]! * 0.65} fontSize={ficha[3]! * 0.44} fontWeight={600}>
                {c.quien.iniciales}
              </text>
            )}
          </g>
          )
        })}
      </svg>
    </div>
  )
}
