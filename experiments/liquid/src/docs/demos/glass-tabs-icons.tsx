import { HugeiconsIcon } from '@hugeicons/react'
import { LayoutGridIcon, ListIcon, Rows3Icon } from '@hugeicons/core-free-icons'
import { useState, useSyncExternalStore } from 'react'

import { GlassTabs } from '@/components/liquid-glass'

// Cómo se ve cada vista: cuántos bloques, en cuántas columnas y de qué altura.
const layouts = {
  list: { blocks: 4, columns: 'grid-cols-1', block: 'h-6' },
  grid: { blocks: 6, columns: 'grid-cols-3', block: 'h-14' },
  rows: { blocks: 2, columns: 'grid-cols-1', block: 'h-14' },
}

// En un celular angosto, los tres segmentos grandes con «Cuadrícula» no caben: los chicos sí.
const NARROW = '(max-width: 459px)'
const watchNarrow = (change: () => void) => {
  const query = matchMedia(NARROW)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

// Íconos junto a las etiquetas, en un tamaño más grande.
export default function Demo() {
  const [layout, setLayout] = useState<keyof typeof layouts>('grid')
  const narrow = useSyncExternalStore(watchNarrow, () => matchMedia(NARROW).matches, () => false)
  const { blocks, columns, block } = layouts[layout]
  return (
    <div className="flex flex-col items-center gap-8">
      <div aria-hidden className={`grid h-[120px] w-full max-w-72 content-start gap-2 ${columns}`}>
        {Array.from({ length: blocks }, (_, i) => (
          <span key={i} className={`rounded-lg bg-black/10 dark:bg-white/10 ${block}`} />
        ))}
      </div>
      <GlassTabs
        aria-label="Vista"
        size={narrow ? 'sm' : 'lg'}
        value={layout}
        onValueChange={setLayout}
        options={[
          { value: 'list', label: 'Lista', icon: <HugeiconsIcon icon={ListIcon} /> },
          { value: 'grid', label: 'Cuadrícula', icon: <HugeiconsIcon icon={LayoutGridIcon} /> },
          { value: 'rows', label: 'Filas', icon: <HugeiconsIcon icon={Rows3Icon} /> },
        ]}
      />
    </div>
  )
}
