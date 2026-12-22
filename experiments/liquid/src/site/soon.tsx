import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowLeft02Icon } from '@hugeicons/core-free-icons'
import type { ReactNode } from 'react'

import { Page } from './layout'
import { PageHead } from './chrome'
import { Link, hrefOf } from './router'

/** Una sección que todavía se está armando: su título, de qué va y un camino de regreso. */
export function Soon({ eyebrow, title, lead, back = '', children }: { eyebrow: string; title: string; lead: ReactNode; back?: string; children?: ReactNode }) {
  return (
    <Page>
      <div className="flex min-h-[60vh] flex-col justify-center gap-8">
        <PageHead eyebrow={eyebrow} title={title} lead={lead} />
        <p className="inline-flex w-fit items-center gap-2 rounded-full border border-border px-3 py-1 font-mono text-micro tracking-[0.14em] text-muted-foreground uppercase">
          <span className="size-1.5 animate-pulse rounded-full bg-cyan" />
          En construcción
        </p>
        {children}
        <Link to={hrefOf(back)} className="inline-flex w-fit items-center gap-1.5 text-ui font-medium text-muted-foreground hover:text-foreground">
          <HugeiconsIcon icon={ArrowLeft02Icon} className="size-4" />
          Regresar
        </Link>
      </div>
    </Page>
  )
}
