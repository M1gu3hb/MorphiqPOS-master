import { Fragment, type CSSProperties, type ReactNode } from 'react'

// Piezas del marco del sitio (no del kit): la columna con rieles, los remaches, el escenario de las demos
// y el texto con `código` y **negritas**. Tomadas del sitio de Liquid Glass UI y vestidas con Morphiq.

/** Texto con `código` y **negritas**. */
export function Inline({ text }: { text: string }) {
  const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g)
  return (
    <>
      {parts.map((p, i) =>
        p.startsWith('`') ? (
          <code key={i} className="rounded-[5px] border border-border bg-muted px-1 py-px font-mono wrap-anywhere text-[0.86em] text-foreground">
            {p.slice(1, -1)}
          </code>
        ) : p.startsWith('**') ? (
          <strong key={i} className="font-medium text-foreground">
            {p.slice(2, -2)}
          </strong>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </>
  )
}

/** La columna del sitio: 1320 px como máximo, con rieles finos a los lados. */
export const column = 'relative mx-auto w-[calc(100%-2rem)] max-w-[1320px] border-x border-rail sm:w-[calc(100%-3rem)]'

const rivetAt: Record<'tl' | 'tr' | 'bl' | 'br', CSSProperties> = {
  tl: { left: -0.5, top: -0.5, translate: '-50% -50%' },
  tr: { right: -0.5, top: -0.5, translate: '50% -50%' },
  bl: { left: -0.5, bottom: -0.5, translate: '-50% 50%' },
  br: { right: -0.5, bottom: -0.5, translate: '50% 50%' },
}

/** Remaches en las esquinas de la caja posicionada más cercana. */
export function Rivets({ at = ['tl', 'tr'] }: { at?: (keyof typeof rivetAt)[] }) {
  return (
    <>
      {at.map((k) => (
        <i key={k} aria-hidden className="rivet" style={rivetAt[k]} />
      ))}
    </>
  )
}

/** Un divisor de lado a lado con la columna dentro y remaches donde cruzan los rieles. */
export function FrameSection({ children, id, className = '', inner = '' }: { children: ReactNode; id?: string; className?: string; inner?: string }) {
  return (
    <section id={id} className={`border-t border-rail ${className}`}>
      <div className={`${column} ${inner}`}>
        <Rivets />
        {children}
      </div>
    </section>
  )
}

/**
 * El escenario de una demo: un color plano y opaco (--stage) que el vidrio dobla. Nada de degradados,
 * imágenes ni filtros detrás del vidrio: la foto de la página que toma el motor no los ve.
 */
export function Stage({ children, className = '', style }: { children: ReactNode; className?: string; style?: CSSProperties }) {
  return (
    <div className={`relative flex items-center justify-center bg-stage ${className}`} style={style}>
      {children}
    </div>
  )
}

/** Etiqueta pequeña en monoespaciada: "01", "EXP·002". */
export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`font-mono text-caption tracking-[0.14em] text-muted-foreground uppercase ${className}`}>{children}</p>
}

/** Retraso de la entrada (y, para bloques, una subida más corta que el 20% de los títulos). */
export const at = (d: number, rise?: string) => ({ '--d': `${d}s`, ...(rise ? { '--rise': rise } : {}) }) as CSSProperties

/** Encabezado de página: etiqueta, título en display y entradilla. */
export function PageHead({ eyebrow, title, lead, children }: { eyebrow?: string; title: ReactNode; lead?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-col gap-4">
      {eyebrow && <Eyebrow className="text-cyan">{eyebrow}</Eyebrow>}
      <h1 className="font-display text-[28px] leading-[1.12] tracking-[-0.01em] text-balance text-foreground sm:text-[38px]">{title}</h1>
      {lead && <p className="max-w-[62ch] text-lead text-pretty text-muted-foreground">{lead}</p>}
      {children}
    </header>
  )
}
