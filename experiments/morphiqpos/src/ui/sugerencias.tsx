import { Add01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import type { Categoria } from '~/data/menu'
import { enDinero } from '~/data/restaurante'

import { avisar } from './aviso'
import { cx, Ico } from './base'
import type { Forzar } from './superficies-base'

// Sugerencias para una mesa, como burbujas de chat: un mensaje con lo que suele acompañar a lo pedido y, debajo,
// fichas redondas por categoría. Tocar una la agrega y lo dice con un aviso (que ofrece deshacer).
// Con «Color por categoría» encendido cada ficha toma el degradado de su sección; apagado, queda cristal. El signo dice
// qué hace tocarla: «+» agrega; la palomita, ya está.

export type Sugerencia = { id: string; cat: Categoria; nombre: string; precio: number; agotado: boolean }

export function Sugerencias({
  titulo,
  nota,
  opciones,
  cargando,
  deshabilitado,
  forzar,
}: {
  titulo: string
  nota?: string
  opciones: readonly Sugerencia[]
  cargando?: boolean
  deshabilitado?: boolean
  /** Fuerza «encima» o «presionado» en la primera ficha libre (para la muestra). */
  forzar?: Forzar
}) {
  const [agregadas, setAgregadas] = useState<ReadonlySet<string>>(new Set())
  const quita = (id: string) => setAgregadas((s) => new Set([...s].filter((x) => x !== id)))
  const primera = opciones.find((o) => !o.agotado)?.id

  // Es un interruptor (aria-pressed): otro toque la quita, sin aviso (ya se ve que se fue).
  const toca = (o: Sugerencia) => {
    if (agregadas.has(o.id)) return quita(o.id)
    setAgregadas((s) => new Set(s).add(o.id))
    avisar({ titulo: 'Agregado a la comanda', detalle: `${o.nombre} · ${enDinero(o.precio)}`, tono: 'bien', icono: Tick02Icon, accion: { texto: 'Deshacer', alHacer: () => quita(o.id) } })
  }

  return (
    <div className="s-chat" data-deshabilitado={deshabilitado ? '' : undefined}>
      <div className="s-burbuja">
        <p className="text-[0.9375rem] leading-snug font-medium tracking-[-0.01em]">{titulo}</p>
        {nota && <p className="a-etiqueta mt-0.5">{nota}</p>}
      </div>
      {cargando ? (
        <div role="status" className="s-fichas" data-cargando>
          <span className="sr-only">Cargando las sugerencias…</span>
          {[132, 96, 150].map((w) => (
            <span key={w} aria-hidden className="a-hueso h-11 rounded-full" style={{ width: w }} />
          ))}
        </div>
      ) : (
        <ul className="s-fichas" aria-label={titulo}>
          {opciones.map((o) => {
            const puesta = agregadas.has(o.id)
            return (
              <li key={o.id}>
                <button
                  type="button"
                  className="s-ficha"
                  data-categoria={o.cat}
                  data-puesta={puesta ? '' : undefined}
                  data-forzar={o.id === primera ? forzar : undefined}
                  disabled={deshabilitado || o.agotado}
                  aria-pressed={puesta}
                  aria-label={`${o.nombre}, ${enDinero(o.precio)}${o.agotado ? ', agotado' : puesta ? ', agregado' : ''}`}
                  onClick={() => toca(o)}
                >
                  <span aria-hidden className="s-ficha-signo">
                    <Ico icon={puesta ? Tick02Icon : Add01Icon} size={11} stroke={puesta ? 3 : 2.4} />
                  </span>
                  <span aria-hidden className="s-ficha-nombre">
                    {o.nombre}
                  </span>
                  <span aria-hidden className={cx('s-ficha-precio', o.agotado && 'font-medium')}>
                    {o.agotado ? 'Agotado' : `+\u2060${enDinero(o.precio)}`}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
