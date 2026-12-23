import { Add01Icon } from '@hugeicons/core-free-icons'
import type { CSSProperties, PointerEvent, ReactNode } from 'react'

import type { Mesa as MesaDeHoy } from '~/data/salon'
import { Unidas } from '~/routes/mesas'
import { cx, Ico, vars } from '~/ui/base'
import { MesaObjeto } from '~/ui/mesa'

import { ladosDe, type Mesa, type Region } from './acomodo'
import type { Gesto } from './casos'
import { ALTO, type Seccion } from './salon'

// P06 · El plano. El suelo (rótulos, raya y barra) y las mesas son los de la pantalla de Mesas; lo que se agrega al
// editar va en capas aparte, así que sin editar se dibuja lo mismo que hoy.

/** De aquí para arriba se dibuja de dónde se recorrió una mesa; con menos, el contorno sólo estorba. */
const SE_NOTA = 3.5

const deHoy = (m: Mesa) => m as unknown as MesaDeHoy
const lugar = (x: number, y: number, w?: number, h?: number): CSSProperties => ({ left: `${x}%`, top: `${(y / ALTO) * 100}%`, ...(w && { width: `${w}%` }), ...(h && { height: `${(h / ALTO) * 100}%` }) })
const caja = (r: Region) => lugar(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0)

/** Los rótulos, la raya y el mueble de la barra. Con una sola sección no hay rótulo: ya lo dice la pestaña. */
export function Suelo({ secciones, lugares, alto, rotulo }: { secciones: readonly Seccion[]; lugares: Record<string, Region>; alto: number; rotulo: (s: Seccion, style: CSSProperties, className?: string) => ReactNode }) {
  const barra = secciones.find((s) => s.barra)
  const [primera, ...resto] = secciones.filter((s) => !s.barra)
  const solas = secciones.length === 1
  return (
    <>
      {primera && !solas && rotulo(primera, { left: 0, top: '-1.75rem' })}
      {resto.map((s, i) => rotulo(s, i ? { ...lugar(64, lugares[s.id].y0), translate: '0 -100%' } : { left: '64%', top: '-1.75rem' }))}
      {resto.length > 0 && <span aria-hidden className="absolute left-[61%] w-px bg-raya" style={{ top: '2%', height: `${((alto - (barra ? 17.4 : 3)) / ALTO) * 100}%` }} />}
      {barra && (
        <>
          {!solas && rotulo(barra, { right: '36.75%', top: `${((alto - 2.23) / ALTO) * 100}%` }, '-translate-y-1/2')}
          <span aria-hidden className="a-hundido absolute left-[64.5%] h-[5%] w-[35%] rounded-full" style={{ top: `${((alto - 3.6) / ALTO) * 100}%` }} />
        </>
      )}
    </>
  )
}

/** El asa: abraza la esquina de la mesa, donde ya no hay sillas. */
function Asa({ mesa }: { mesa: Mesa }) {
  if (mesa.forma === 'banco') return null
  return (
    <span role="slider" tabIndex={0} aria-label={`Tamaño de la mesa ${mesa.n}`} aria-valuenow={mesa.sillas} aria-valuetext={`${mesa.sillas} personas`} className="sl-asa" style={lugar(mesa.x + mesa.w / 2, mesa.y + mesa.h / 2)}>
      <svg aria-hidden viewBox="0 0 22 22">
        <path d="M19 4v5a10 10 0 0 1-10 10H4" />
      </svg>
    </span>
  )
}

/** Dónde queda una silla que se lleva de un lado a otro. */
function SillaQueVa({ mesa, a, de }: { mesa: Mesa; a: number; de: number }) {
  const en = (lado: number, fuera: number): CSSProperties => lugar(mesa.x + (lado === 1 ? 1 : lado === 3 ? -1 : 0) * (mesa.w / 2 + fuera), mesa.y + (lado === 2 ? 1 : lado === 0 ? -1 : 0) * (mesa.h / 2 + fuera), 3.3, 1.1)
  const giro = (lado: number) => ({ rotate: `${lado * 90}deg` })
  const hubo = ladosDe(mesa)[de] + 1
  return (
    <>
      <i className="sl-silla-era" style={{ ...lugar(mesa.x - mesa.w / 2 + mesa.w * (0.07 + ((hubo - 0.5) / hubo) * 0.86), mesa.y - mesa.h / 2 + 0.6, 2.6, 1.1) }} />
      <i className="sl-silla-va" style={{ ...en(a, 2.2), ...giro(a) }} />
    </>
  )
}

/** Lo que mide una mesa mientras se jala o se elige: su gente, a la vista. */
const Gente = ({ mesa }: { mesa: Mesa }) => (
  <span className="sl-gente" style={lugar(mesa.x, mesa.y - mesa.h / 2)}>
    {mesa.sillas} {mesa.sillas === 1 ? 'persona' : 'personas'}
  </span>
)

export type PlanoProps = {
  secciones: readonly Seccion[]
  lugares: Record<string, Region>
  alto: number
  mesas: readonly Mesa[]
  elegida?: number
  seccion?: string
  gesto?: Gesto
  rastro?: readonly Mesa[]
  /** Con la que choca el nombre que se escribe. */
  choca?: number
  escribe?: ReactNode
  alElegir?: (m: Mesa) => void
  alElegirSeccion?: (id: string) => void
  alPresionar?: (e: PointerEvent<HTMLDivElement>) => void
  /** Tocar el hueco de la primera mesa, cuando no hay ninguna. */
  alPrimera?: () => void
}

export function PlanoSalon({ secciones, lugares, alto, mesas, elegida, seccion, gesto, rastro, choca, escribe, alElegir, alElegirSeccion, alPresionar, alPrimera }: PlanoProps) {
  const mesa = mesas.find((m) => m.n === elegida)
  const lleva = gesto?.tipo === 'mueve' ? mesas.find((m) => m.n === gesto.n) : undefined
  const recibe = gesto?.tipo === 'junta' ? 'todo' : lleva && rastro?.some((r) => r.n === lleva.n && r.zona !== lleva.zona) ? lleva.zona : undefined
  const seVa = gesto?.tipo === 'saca' ? gesto.id : undefined
  const movidas = rastro?.filter((r) => mesas.some((m) => m.n === r.n && m.n !== gestoN(gesto) && Math.hypot(m.x - r.x, m.y - r.y) >= SE_NOTA)) ?? []
  return (
    <div className="sl-plano" data-dentro={lleva || gesto?.tipo === 'crece' ? '' : undefined} style={vars({ '--sl-alto': alto })} onPointerDown={alPresionar}>
      <div className="a-plano">
        {(lleva || gesto?.tipo === 'crece') && <span aria-hidden className="sl-cuadricula" />}
        {recibe && recibe !== 'todo' && <span aria-hidden className="sl-recibe" style={caja(lugares[recibe])} />}
        {recibe === 'todo' && <span aria-hidden className="sl-recibe" style={caja({ x0: 62, y0: 1, x1: 100, y1: 49 })} />}
        <Suelo
          secciones={secciones}
          lugares={lugares}
          alto={alto}
          rotulo={(s, style, className) => (
            <button key={s.id} type="button" className={cx('a-etiqueta sl-rotulo', className)} data-seccion={s.id} data-apagada={s.apagada || s.id === seVa ? '' : undefined} aria-pressed={seccion === s.id} style={style} onClick={() => alElegirSeccion?.(s.id)}>
              {s.nombre}
            </button>
          )}
        />
        {lleva && gesto?.tipo === 'mueve' && (
          <>
            {gesto.guias.x !== undefined && <span aria-hidden className="sl-guia" data-eje="x" style={{ left: `${gesto.guias.x}%`, height: `${(alto / ALTO) * 100}%` }} />}
            {gesto.guias.y !== undefined && <span aria-hidden className="sl-guia" data-eje="y" style={{ top: `${(gesto.guias.y / ALTO) * 100}%` }} />}
          </>
        )}
        {movidas.map((r) => (
          <span key={r.n} aria-hidden className="sl-rastro" data-forma={r.forma} style={lugar(r.x, r.y, r.w * 0.82, r.h * 0.82)} />
        ))}
        {gesto?.tipo === 'crece' && <span aria-hidden className="sl-rastro" data-forma={gesto.de.forma} style={lugar(gesto.de.x, gesto.de.y, gesto.de.w * 0.82, gesto.de.h * 0.82)} />}
        {!mesas.length && (
          <button type="button" className="sl-huella sl-primera" aria-label="Añadir la primera mesa" style={lugar(11, 11, 11, 11)} onClick={alPrimera}>
            <Ico icon={Add01Icon} size={22} />
          </button>
        )}
        <Unidas mesas={mesas.map(deHoy)} apagadas={false} />
        {mesas.map((m) =>
          m.n === lleva?.n ? (
            <span key={m.n} aria-hidden className="sl-huella" data-forma={m.forma} style={lugar(m.x, m.y, m.w, m.h)} />
          ) : (
            <MesaObjeto
              key={m.n}
              mesa={deHoy(m)}
              enPlano
              elegida={m.n === elegida}
              apagada={(seVa !== undefined && m.zona === seVa) || secciones.some((s) => s.id === m.zona && s.apagada) || (seccion !== undefined && m.zona !== seccion)}
              className={cx(m.n === choca && 'sl-choca', m.n === elegida && escribe !== undefined && 'sl-escribiendo')}
              alElegir={() => alElegir?.(m)}
            />
          ),
        )}
        {lleva && gesto?.tipo === 'mueve' && (
          <MesaObjeto mesa={deHoy({ ...lleva, x: gesto.x, y: gesto.y })} enPlano className="sl-suelta" />
        )}
        {mesa && !lleva && !escribe && gesto?.tipo !== 'silla' && <Asa mesa={mesa} />}
        {mesa && gesto?.tipo === 'crece' && <Gente mesa={mesa} />}
        {mesa && gesto?.tipo === 'silla' && <SillaQueVa mesa={mesa} de={gesto.de} a={gesto.a} />}
        {mesa && escribe && (
          <span className="sl-escribe" style={lugar(mesa.x, mesa.y)}>
            {escribe}
          </span>
        )}
      </div>
    </div>
  )
}

const gestoN = (g?: Gesto) => (g && 'n' in g ? g.n : undefined)
