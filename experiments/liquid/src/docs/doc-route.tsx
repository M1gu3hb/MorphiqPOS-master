import { use } from 'react'

import { cached } from '../site/load'
import type { RouteProps } from '../site/routes'
import { BODIES, pageBySlug } from './catalog'
import { DocArticle, DocsShell } from './doc-page'

/** /liquid/<componente>: la página de documentación de un componente. */
export default function DocRoute({ slug }: RouteProps) {
  const meta = pageBySlug(slug)!
  const body = use(cached(`body:${slug}`, BODIES[slug])).default
  return (
    <DocsShell>
      <DocArticle key={slug} page={{ ...meta, ...body }} />
    </DocsShell>
  )
}
