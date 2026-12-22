import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowRight02Icon } from '@hugeicons/core-free-icons'

import { Page } from '../../site/layout'
import { PageHead } from '../../site/chrome'
import { Link, hrefOf } from '../../site/router'
import { LABS } from './list'

// El índice de los laboratorios de afinación.
export default function Labs() {
  return (
    <Page>
      <div className="flex flex-col gap-12">
        <PageHead
          eyebrow={`${LABS.length} bancos de prueba`}
          title="Laboratorios"
          lead="Las mesas de trabajo del repositorio original, cada una con sus perillas. Mueve los valores, dispara el movimiento y copia los números que te gusten."
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {LABS.map((l) => (
            <Link key={l.key} to={hrefOf(l.key)} className="group flex min-h-[180px] flex-col justify-between gap-5 rounded-[22px] border border-border bg-surface p-6 transition-colors hover:bg-muted">
              <span className="flex items-center justify-between font-mono text-micro tracking-[0.16em] text-muted-foreground uppercase">
                <span>{l.tag}</span>
                <span className="text-faint">/{l.key}</span>
              </span>
              <span className="flex flex-col gap-1.5">
                <span className="text-[17px] leading-tight font-semibold tracking-[-0.01em] text-foreground">{l.title}</span>
                <span className="text-body-sm text-muted-foreground">{l.what}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-ui font-medium text-cyan">
                Abrir
                <HugeiconsIcon icon={ArrowRight02Icon} className="size-3.5 motion-safe:transition-transform motion-safe:group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </Page>
  )
}
