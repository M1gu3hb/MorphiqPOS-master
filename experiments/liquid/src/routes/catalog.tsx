import { ComponentGrid } from '../docs/component-grid'
import { DocsShell } from '../docs/doc-page'
import { CATALOG } from '../docs/catalog'
import { PageHead } from '../site/chrome'

// Todos los componentes del kit en vivo, como la portada de la documentación original.
export default function Catalog() {
  return (
    <DocsShell>
      <div className="flex min-w-0 flex-1 flex-col gap-10 py-10 md:py-14">
        <PageHead
          eyebrow={`${CATALOG.length} componentes · en vivo`}
          title="Componentes"
          lead="Cada uno hace una sola cosa que ningún otro hace. Todos corren sobre un solo motor WebGL2 que dobla la página que tienen detrás: tócalos, arrástralos, ábrelos."
        />
        <ComponentGrid />
      </div>
    </DocsShell>
  )
}
