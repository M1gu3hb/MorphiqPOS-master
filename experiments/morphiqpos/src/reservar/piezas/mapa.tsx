import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'

import { momento } from '~/portal/momentos'

import type { Lugares, MesaDelPlano, Plano } from '../datos/tipos'
import { flechas, vars } from '../base'
import { alturaDelPiso, faltaAlDedo, PUNTO, type Caja, type Camara, type ventanaDe } from '../escena'

// EL MAPA, tal cual está el restaurante: las mismas mesas, en el mismo lugar y con las mismas sillas que ve quien atiende. Sólo dice
// libre u ocupada. En un teléfono se ve una zona a la vez y, si es más grande que la pantalla, se recorre con el dedo.

export type DeMesa = 'libre' | 'ocupada' | 'chica'
export const comoEsta = (m: MesaDelPlano, l: Lugares | null, personas: number): DeMesa => (m.sillas < personas ? 'chica' : l?.mesas.find((x) => x.id === m.id)?.libre ? 'libre' : 'ocupada')
/** La que se propone: la más justa de las libres. La barra sólo si no hay otra. */
export const proponeMesa = (p: Plano, l: Lugares | null, personas: number) =>
  p.mesas.filter((m) => comoEsta(m, l, personas) === 'libre').sort((a, b) => Number(a.forma === 'banco') - Number(b.forma === 'banco') || a.sillas - b.sillas)[0] ?? null

const giros = (m: MesaDelPlano) => {
  const inicio = m.sillas === 2 ? 90 : m.forma === 'cuadrada' ? 0 : 45
  return Array.from({ length: m.sillas }, (_, k) => inicio + (k * 360) / m.sillas)
}
export function Sillas({ m }: { m: MesaDelPlano }) {
  if (m.forma === 'banco') return null
  if (m.forma === 'larga') {
    const lado = Math.ceil(m.sillas / 2)
    return (
      <>
        {Array.from({ length: m.sillas }, (_, k) => (
          <i key={k} className="r-m-silla" style={{ left: `${7 + (((k % lado) + 0.5) / lado) * 86}%`, top: k >= lado ? '100%' : 0 }} />
        ))}
      </>
    )
  }
  return (
    <>
      {giros(m).map((g) => (
        <i key={g} className="r-m-silla" style={{ left: `${50 + 51 * Math.sin((g * Math.PI) / 180)}%`, top: `${50 - 51 * Math.cos((g * Math.PI) / 180)}%`, rotate: `${g}deg` }} />
      ))}
    </>
  )
}
const DICE: Readonly<Record<DeMesa, string>> = { libre: 'libre', ocupada: 'ocupada', chica: 'no caben' }

/** Antes de esto es un toque a una mesa; después, se está recorriendo. */
const HOLGURA = 8
/** Al soltarlo sigue de largo lo que recorrería en este rato, y se acomoda con su resorte. */
const SIGUE_MS = 140

/** Recorrer el mapa jalándolo. El clic que cierra el jalón es del mapa, no de la mesa que quedó debajo. */
function useRecorrer(puede: boolean, alRecorrer: (dx: number, dy: number) => void) {
  const toma = useRef<{ id: number; x: number; y: number; t: number; vx: number; vy: number; va: boolean } | null>(null)
  const [jala, ponJala] = useState(false)
  if (!puede) return { jala: false, gestos: {} }
  const suelta = (e: PointerEvent) => {
    const d = toma.current
    toma.current = null
    if (!d?.va) return
    ponJala(false)
    if (e.type === 'pointerup' && e.timeStamp - d.t < 60) alRecorrer(d.vx * SIGUE_MS, d.vy * SIGUE_MS)
  }
  return {
    jala,
    gestos: {
      onPointerDown: (e: PointerEvent) => void (e.isPrimary && e.button === 0 && (toma.current = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, vy: 0, va: false })),
      onPointerMove: (e: PointerEvent) => {
        const d = toma.current
        if (!d || d.id !== e.pointerId) return
        const [dx, dy, dt] = [e.clientX - d.x, e.clientY - d.y, Math.max(1, e.timeStamp - d.t)]
        if (!d.va && Math.hypot(dx, dy) < HOLGURA) return
        if (!d.va) {
          e.currentTarget.setPointerCapture(e.pointerId)
          ponJala(true)
        }
        toma.current = { ...d, x: e.clientX, y: e.clientY, t: e.timeStamp, vx: dx / dt, vy: dy / dt, va: true }
        alRecorrer(dx, dy)
      },
      onPointerUp: suelta,
      onPointerCancel: suelta,
    },
  }
}

export function Mapa({ plano, lugares, personas, elegida, alElegir, alNegar, escena, ventana, camara, alRecorrer, alAsomar, conDedo, zona, alZona }: { plano: Plano; lugares: Lugares | null; personas: number; elegida: string | null; alElegir: (id: string) => void; /** Tocó una que no se puede: por qué. */ alNegar: (dice: string) => void; escena: Caja; ventana: ReturnType<typeof ventanaDe>; camara: Camara; /** Se jaló tanto, en pixeles. */ alRecorrer: (dx: number, dy: number) => void; /** Se llegó a ella con el teclado: que se vea. */ alAsomar: (id: string) => void; /** En su propia página. En la vista previa, el dedo desplaza la configuración. */ conDedo: boolean; zona: string; alZona: (id: string) => void }) {
  const [toco, ponToco] = useState<string | null>(null)
  const z = plano.zonas.find((x) => x.id === zona) ?? plano.zonas[0]
  const pisoDe = (id: string) => alturaDelPiso(plano, plano.zonas.find((x) => x.id === id)?.piso ?? '')
  const parada = elegida ?? plano.mesas.find((m) => m.zona === z.id && comoEsta(m, lugares, personas) === 'libre')?.id
  const { jala, gestos } = useRecorrer(camara.corre.x > 0 || camara.corre.y > 0, alRecorrer)
  return (
    <div className="r-mapa" data-recorre={conDedo && 'onPointerDown' in gestos ? '' : undefined} data-jala={jala ? '' : undefined} {...gestos}>
      <div className="r-ventana" data-corta={ventana ? '' : undefined} style={ventana ? vars({ '--desde': `${ventana.desde}px`, '--hasta': `${ventana.hasta}px` }) : undefined}>
        <div className="r-plano" role="radiogroup" aria-label="Mesa" style={{ transform: `translate(${camara.x}px, ${camara.y}px) scale(${camara.k})` }}>
          {plano.zonas.map((x) => (
            <span key={x.id} aria-hidden className="r-zona" data-aqui={x.id === z.id ? '' : undefined} style={{ left: x.x0 * PUNTO, top: (alturaDelPiso(plano, x.piso) + x.y0) * PUNTO, width: (x.x1 - x.x0) * PUNTO, height: (x.y1 - x.y0) * PUNTO }} />
          ))}
          {plano.mesas.map((m) => {
            const esta = comoEsta(m, lugares, personas)
            return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={elegida === m.id}
                  aria-disabled={esta !== 'libre' || undefined}
                  aria-label={`${/^\d/.test(m.nombre) ? `Mesa ${m.nombre}` : m.nombre}, ${plano.zonas.find((x) => x.id === m.zona)?.nombre}, para ${m.sillas}, ${DICE[esta]}`}
                  tabIndex={m.id === parada ? 0 : -1}
                  className="r-m"
                  data-forma={m.forma}
                  data-esta={esta}
                  data-tiembla={toco === m.id ? '' : undefined}
                  style={{ left: (m.x - m.w / 2) * PUNTO, top: (pisoDe(m.zona) + m.y - m.h / 2) * PUNTO, width: m.w * PUNTO, height: m.h * PUNTO, '--letras': m.nombre.length, '--dedo': `${-faltaAlDedo(m, camara)}px` } as CSSProperties}
                  onKeyDown={flechas}
                  onFocus={(e) => e.currentTarget.matches(':focus-visible') && alAsomar(m.id)}
                  onAnimationEnd={() => ponToco(null)}
                  onClick={() => {
                    if (esta !== 'libre') {
                      ponToco(m.id)
                      alNegar(esta === 'chica' ? `Ahí caben ${m.sillas}.` : 'Está ocupada a esa hora.')
                      return momento('error')
                    }
                    momento('opcion')
                    alElegir(m.id)
                  }}
                >
                  <Sillas m={m} />
                  <span className="r-m-tabla">
                    <b>{m.nombre}</b>
                  </span>
                </button>
            )
          })}
        </div>
      </div>
      {plano.zonas.length > 1 && (
        <div className="r-zonas" role="tablist" aria-label="Zona" style={{ top: escena.y + 4, width: escena.w }}>
          {plano.zonas.map((x) => (
            <button key={x.id} type="button" role="tab" aria-selected={x.id === z.id} tabIndex={x.id === z.id ? 0 : -1} onKeyDown={flechas} onClick={() => (momento('opcion'), alZona(x.id))}>
              {x.nombre}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
