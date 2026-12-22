import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft02Icon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'

import { Link, hrefOf } from '@/site/router'

import { labByKey } from './list'

// El mismo marco arriba de cada laboratorio: el regreso al índice, el título, su etiqueta y qué afina (de
// list.ts, lo mismo que dice su tarjeta en /liquid/labs). Lo que un laboratorio quiera decir de más va como hijo.

export function LabHead({ lab: key, children }: { lab: string; children?: ReactNode }) {
  const lab = labByKey(key)
  return (
    <header className="flex flex-col gap-3">
      <Link to={hrefOf('labs')} className="press inline-flex w-fit items-center gap-1.5 rounded-md text-ui font-medium text-muted-foreground hover:text-foreground">
        <HugeiconsIcon icon={ArrowLeft02Icon} className="size-4" />
        Laboratorios
      </Link>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
        <h1 className="font-display text-[21px] leading-tight tracking-[-0.01em] text-balance text-foreground sm:text-[26px]">{lab?.title ?? key}</h1>
        {lab && <p className="font-mono text-micro tracking-[0.14em] text-muted-foreground uppercase">Laboratorio · {lab.tag}</p>}
      </div>
      {lab && <p className="max-w-[72ch] text-body-sm text-pretty text-muted-foreground">{lab.what}</p>}
      {children}
    </header>
  )
}
