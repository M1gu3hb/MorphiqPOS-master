import type { ReactNode } from 'react'

import { cx } from '~/ui/base'
import { Suelta } from '~/ui/tarjeta'

// El marco de la librería (Componentes): una sección por pieza, con su nombre y su nota a la izquierda y las
// muestras a la derecha, y el nombre de cada estado bajo su muestra. Lo usan `componentes.tsx` y las secciones
// que viven en `routes/piezas/`.

export function Seccion({ i, titulo, nota, children }: { i: number; titulo: string; nota: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-5 border-t border-raya py-10 lg:grid-cols-[17rem_1fr] lg:py-12">
      <Suelta i={i} className="lg:sticky lg:top-8 lg:self-start">
        <h2 className="text-[1.5rem] leading-tight font-light tracking-[-0.03em]">{titulo}</h2>
        <p className="a-etiqueta mt-2 max-w-[40ch] text-pretty">{nota}</p>
      </Suelta>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

/** El nombre de un estado, bajo su muestra. */
export function Estado({ nombre, children, className }: { nombre: string; children: ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col items-start gap-2.5', className)}>
      {children}
      <span className="text-[0.6875rem] text-tenue">{nombre}</span>
    </div>
  )
}
