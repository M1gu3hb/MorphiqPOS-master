import { GlassBadge } from '@/components/liquid-glass'

const swatches = [
  { label: 'Abierto', badge: 'bg-emerald-600 text-white', dot: '#a7f3d0' },
  { label: 'Oferta', badge: 'bg-rose-600 text-white', dot: '#fecdd3' },
  { label: 'Pronto', badge: 'bg-amber-400 text-neutral-900', dot: '#78350f' },
  { label: 'Beta', badge: 'bg-sky-500 text-white', dot: '#e0f2fe' },
  { label: 'Pro', badge: 'bg-violet-600 text-white', dot: '#ddd6fe' },
  { label: 'Nuevo', badge: 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900', dot: '#f97316' },
]

// Una insignia, seis colores: cualquier `bg-*` con un `text-*` que se lea encima, y un `dotColor`
// de un tono distinto. Cada celda es `relative`, así que pasar el puntero sobre una celda sólo acelera su insignia.
export default function Demo() {
  return (
    <div className="grid w-full max-w-md grid-cols-3 gap-2">
      {swatches.map((swatch) => (
        <div key={swatch.label} className="relative flex flex-col items-center gap-4 rounded-3xl bg-white px-4 py-7 dark:bg-neutral-800">
          <GlassBadge className={swatch.badge} dotColor={swatch.dot}>
            {swatch.label}
          </GlassBadge>
          <code className="text-xs text-neutral-600 dark:text-neutral-400">{swatch.badge.split(' ')[0]}</code>
        </div>
      ))}
    </div>
  )
}
