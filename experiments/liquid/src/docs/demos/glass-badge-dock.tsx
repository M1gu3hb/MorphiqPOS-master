import { HugeiconsIcon } from '@hugeicons/react'
import { Home01Icon, LibraryIcon, Search01Icon, ShoppingBag01Icon } from '@hugeicons/core-free-icons'

import { GlassBadge } from '@/components/liquid-glass'

const items = [
  { label: 'Inicio', icon: Home01Icon, active: true },
  { label: 'Buscar', icon: Search01Icon },
  { label: 'Biblioteca', icon: LibraryIcon },
  { label: 'Tienda', icon: ShoppingBag01Icon, badge: 'Nuevo' },
]

// Una insignia naranja en un elemento de un Dock. El botón es `relative`: la insignia cuelga
// de su esquina y se acelera cuando pasas el puntero sobre ese botón.
export default function Demo() {
  return (
    <nav aria-label="Dock" className="flex items-center gap-1.5 rounded-full bg-white p-2 dark:bg-neutral-800">
      {items.map((item) => (
        <button
          key={item.label}
          type="button"
          aria-label={item.label}
          className={`relative flex size-14 items-center justify-center rounded-full ${
            item.active ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'text-neutral-500 dark:text-neutral-400'
          }`}
        >
          <HugeiconsIcon icon={item.icon} className="size-6" />
          {item.badge && (
            <GlassBadge className="absolute -top-3 left-8 bg-orange-500" dotColor="#fff7ed">
              {item.badge}
            </GlassBadge>
          )}
        </button>
      ))}
    </nav>
  )
}
