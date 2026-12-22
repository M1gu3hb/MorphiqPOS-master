import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowRight02Icon } from '@hugeicons/core-free-icons'

import { Page } from '../site/layout'
import { Link, hrefOf } from '../site/router'

export default function NotFound() {
  return (
    <Page>
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-5 text-center">
        <p className="font-mono text-caption tracking-[0.2em] text-cyan uppercase">404</p>
        <h1 className="font-display text-[28px] text-foreground sm:text-[36px]">Esta página no existe</h1>
        <p className="max-w-[44ch] text-body text-muted-foreground">Quizá se movió, o la dirección tiene un error. Desde aquí puedes volver al inicio o abrir los componentes.</p>
        <div className="flex gap-3">
          <Link to={hrefOf('')} className="press inline-flex h-10 items-center rounded-xl border border-border-strong px-4 text-body-sm font-medium text-foreground hover:bg-muted">
            Inicio
          </Link>
          <Link to={hrefOf('componentes')} className="press inline-flex h-10 items-center gap-2 rounded-xl bg-foreground px-4 text-body-sm font-medium text-background">
            Componentes
            <HugeiconsIcon icon={ArrowRight02Icon} className="size-4" />
          </Link>
        </div>
      </div>
    </Page>
  )
}
