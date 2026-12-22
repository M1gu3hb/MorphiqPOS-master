import { GlassBadge } from '@/components/liquid-glass'

// Una insignia rosa en la esquina de un producto. La mitad cuelga sobre la portada amarilla y
// la otra mitad sobre la página, así que las dos se ven a través del vidrio.
export default function Demo() {
  return (
    <div className="relative w-full max-w-xs">
      <div className="flex aspect-[4/3] items-center justify-center rounded-[28px] bg-[#ffd60a]">
        <span className="flex size-40 items-center justify-center rounded-full bg-neutral-900">
          <span className="flex size-14 items-center justify-center rounded-full bg-[#ff375f]">
            <span className="size-2 rounded-full bg-[#ffd60a]" />
          </span>
        </span>
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-4 px-1">
        <p className="text-[17px] font-semibold tracking-tight text-neutral-900 dark:text-white">Ruta nocturna LP</p>
        <p className="text-[15px] text-neutral-600 tabular-nums dark:text-neutral-400">
          <s>$599</s> <span className="font-semibold text-neutral-900 dark:text-white">$419</span>
        </p>
      </div>
      <GlassBadge className="absolute -top-2.5 -right-2.5 bg-rose-600" dotColor="#ffd60a">
        Oferta
      </GlassBadge>
    </div>
  )
}
