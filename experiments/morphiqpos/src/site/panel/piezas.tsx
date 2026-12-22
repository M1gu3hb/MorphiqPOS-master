import { useId, type CSSProperties, type ReactNode } from 'react'

import { Deslizador } from '~/ui/entradas'
import { cx } from '~/ui/base'

import { RANGOS } from '../prefs'
import { useMedido } from './costo'

// Las piezas con las que se arma el panel: sección, campo con su explicación, deslizador con su valor y
// la etiqueta de costo (fija y, tras un cambio, medida).

/** Una sección del panel: título, una línea que explica para qué sirve y sus campos. */
export function Seccion({ id, titulo, nota, children }: { id: string; titulo: string; nota?: string; children: ReactNode }) {
  return (
    <section id={`panel-${id}`} aria-labelledby={`panel-${id}-t`} className="a-panel-seccion">
      <h3 id={`panel-${id}-t`} tabIndex={-1} className="a-panel-titulo rounded-[6px] outline-offset-4">
        {titulo}
      </h3>
      {nota && <p className="a-etiqueta mt-1 text-pretty">{nota}</p>}
      <div className="mt-2">{children}</div>
    </section>
  )
}

/** Un campo: su nombre y explicación arriba, el control abajo. `rotulo` es lo que lo nombra para lectores de pantalla. */
export function Campo({ nombre, nota, extra, children, className }: { nombre: string; nota?: ReactNode; extra?: ReactNode; children: ReactNode; className?: string }) {
  const id = useId()
  return (
    <div role="group" aria-labelledby={`${id}-n`} aria-describedby={nota ? `${id}-d` : undefined} className={cx('a-panel-campo', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <p id={`${id}-n`} className="text-[0.9375rem] font-medium">
          {nombre}
        </p>
        {extra}
      </div>
      {nota && (
        <p id={`${id}-d`} className="a-etiqueta mt-0.5 text-pretty">
          {nota}
        </p>
      )}
      <div className="mt-2.5">{children}</div>
    </div>
  )
}

type ClaveRango = keyof typeof RANGOS

/** Un deslizador construido con los límites de `RANGOS`; muestra el valor a la derecha y lo dice en palabras. */
export function CampoDeslizador({
  nombre,
  nota,
  clave,
  valor,
  alCambiar,
  mostrar,
  decir,
  marcas,
}: {
  nombre: string
  nota?: ReactNode
  clave: ClaveRango
  valor: number
  alCambiar: (v: number) => void
  /** Cómo se ve el valor: «40 %». */
  mostrar: (v: number) => string
  /** Cómo se dice: «40 por ciento». */
  decir: (v: number) => string
  marcas?: readonly { valor: number; texto: string }[]
}) {
  const r = RANGOS[clave]
  return (
    <Campo nombre={nombre} nota={nota} extra={<output className="a-panel-valor">{mostrar(valor)}</output>}>
      <Deslizador valor={valor} alCambiar={alCambiar} min={r.min} max={r.max} paso={r.paso} etiqueta={nombre} texto={decir(valor)} marcas={marcas} />
    </Campo>
  )
}

export type NivelCosto = 'bajo' | 'medio' | 'alto'
const TEXTO_COSTO: Record<NivelCosto, string> = { bajo: 'Costo bajo', medio: 'Costo medio', alto: 'Costo alto' }

/** La etiqueta fija de lo que cuesta la opción y, después de cambiarla, lo que se midió: «58 → 41 cuadros por segundo». */
export function Costo({ nivel, clave, className }: { nivel: NivelCosto | null; clave?: string; className?: string }) {
  const medido = useMedido(clave ?? '')
  let medida: string | null = null
  if (clave && medido) {
    if (medido.despues === 'midiendo') medida = 'Midiendo el efecto…'
    else if (medido.antes && medido.despues) medida = `${medido.antes} → ${medido.despues} cuadros por segundo`
    else medida = 'No se pudo medir el efecto'
  }
  if (!nivel && !medida) return null
  return (
    <p className={cx('a-panel-costo', className)}>
      {nivel && (
        <span className="a-panel-costo-nivel" data-nivel={nivel}>
          {/* Tres barras que suben: cuántas van llenas es el costo (por posición, no por color). */}
          <span aria-hidden className="a-panel-costo-barras">
            <i />
            <i />
            <i />
          </span>
          {TEXTO_COSTO[nivel]}
        </span>
      )}
      {clave && (
        <span role="status" className="a-panel-medida">
          {medida}
        </span>
      )}
    </p>
  )
}

/**
 * Opciones en tejas: cada una con su muestra viva arriba y su nombre abajo. Radios nativos (ocultos) con el mismo
 * nombre: las flechas cambian de opción y el lector dice «3 de 9». La muestra no se anuncia (es decorativa).
 */
export function Tejas<T extends string>({
  etiqueta,
  opciones,
  valor,
  alCambiar,
  muestra,
  columnas = 3,
}: {
  etiqueta: string
  opciones: readonly { value: T; label: string }[]
  valor: T
  alCambiar: (v: T) => void
  muestra: (v: T) => ReactNode
  columnas?: number
}) {
  const nombre = useId()
  return (
    <div role="radiogroup" aria-label={etiqueta} className="a-panel-tejas" style={{ '--columnas': columnas } as CSSProperties}>
      {opciones.map((o) => (
        <label key={o.value} className="a-panel-teja" data-elegida={o.value === valor ? '' : undefined}>
          <input type="radio" name={nombre} value={o.value} checked={o.value === valor} onChange={() => alCambiar(o.value)} className="sr-only" />
          <span aria-hidden className="a-panel-teja-muestra">
            {muestra(o.value)}
          </span>
          <span className="a-panel-teja-nombre">{o.label}</span>
        </label>
      ))}
    </div>
  )
}

/**
 * Opciones en lista: cada una con su nombre y una línea que dice qué hace. Radios nativos (ocultos), como las tejas.
 * Para elegir qué contesta el otro lado (la impresora, la cocina, la terminal).
 */
export function Opciones<T extends string>({ etiqueta, opciones, valor, alCambiar }: { etiqueta: string; opciones: readonly { value: T; label: string; nota: string }[]; valor: T; alCambiar: (v: T) => void }) {
  const nombre = useId()
  return (
    <div role="radiogroup" aria-label={etiqueta} className="a-panel-opciones">
      {opciones.map((o) => (
        <label key={o.value} className="a-panel-opcion" data-elegida={o.value === valor ? '' : undefined}>
          <input type="radio" name={nombre} value={o.value} checked={o.value === valor} onChange={() => alCambiar(o.value)} className="sr-only" />
          <span className="min-w-0">
            <span className="block text-[0.875rem] font-medium">{o.label}</span>
            <span className="a-etiqueta block text-pretty">{o.nota}</span>
          </span>
        </label>
      ))}
    </div>
  )
}
