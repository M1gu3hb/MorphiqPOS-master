import { HugeiconsIcon } from '@hugeicons/react'
import { FlameIcon, HeadphonesIcon, SmartWatch01Icon, SmartphoneIcon } from '@hugeicons/core-free-icons'

import { GlassCard } from '@/components/liquid-glass'

// Una pantalla de inicio con widgets sobre un fondo de pantalla quieto: bandas de color y tres discos de
// orilla nítida, todo con CSS simple, y los bordes los doblan. Nada se mueve detrás de las tarjetas, así
// que no necesitan `live`: como todo el vidrio del kit, sólo se vuelven a pintar cuando algo cambia, y en
// reposo dejan de dibujar.
const wallpaper = 'linear-gradient(155deg, #0a84ff 0 24%, #5e5ce6 24% 46%, #bf5af2 46% 66%, #ff375f 66% 84%, #ff9f0a 84%)'

/** Un anillo de progreso con CSS simple: un degradado cónico con el centro recortado por una máscara. */
function Ring({ value, colour }: { value: number; colour: string }) {
  const hole = 'radial-gradient(farthest-side, transparent calc(100% - 9px), #000 calc(100% - 8px))'
  return (
    <span
      role="img"
      aria-label={`${Math.round(value * 100)}%`}
      className="block aspect-square rounded-full"
      style={{
        background: `conic-gradient(${colour} ${value * 100}%, color-mix(in srgb, ${colour} 22%, transparent) 0)`,
        maskImage: hole,
        WebkitMaskImage: hole,
      }}
    />
  )
}

const move = { done: 420, goal: 600 }
const devices = [
  { name: 'Celular', level: 82, icon: SmartphoneIcon },
  { name: 'Audífonos', level: 64, icon: HeadphonesIcon },
  { name: 'Reloj', level: 18, icon: SmartWatch01Icon },
]
const track = { title: 'Líquido lento', artist: 'Vitral', played: 0.38, elapsed: '1:12', left: '-2:04' }

export default function Demo() {
  return (
    <div className="relative flex w-full max-w-2xl justify-center overflow-hidden rounded-3xl px-3 py-10 sm:px-5 sm:py-16" style={{ background: wallpaper }}>
      <div aria-hidden className="absolute inset-0">
        <span className="absolute -top-10 left-[8%] size-40 rounded-full bg-[#ffd60a]" />
        <span className="absolute top-[38%] right-[6%] size-56 rounded-full bg-[#30d158]" />
        <span className="absolute -bottom-16 left-[22%] size-48 rounded-full bg-white" />
      </div>

      <div className="relative grid w-full max-w-[316px] grid-cols-2 gap-3 sm:max-w-[372px] sm:gap-5">
        {/* Actividad: un anillo, una cifra. */}
        <GlassCard className="flex aspect-square flex-col justify-between p-3 sm:p-4">
          <span className="relative w-12 sm:w-[72px]">
            <Ring value={move.done / move.goal} colour="#ff375f" />
            <HugeiconsIcon icon={FlameIcon} className="absolute inset-0 m-auto size-4 fill-current text-[#ff375f] sm:size-5" />
          </span>
          <div>
            <p className="text-[20px] leading-none font-semibold tracking-[-0.03em] tabular-nums sm:text-[26px]">
              {move.done}
              <span className="opacity-50">/{move.goal}</span>
            </p>
            <p className="mt-1 text-[10px] font-semibold tracking-wide whitespace-nowrap text-[#ff375f] uppercase sm:text-[11px]">Kcal activas</p>
          </div>
        </GlassCard>

        {/* Baterías: un nivel por dispositivo. */}
        <GlassCard className="flex aspect-square flex-col justify-between p-3 sm:p-4">
          {devices.map(({ name, level, icon }) => (
            <div key={name}>
              <p className="flex items-center gap-1 text-[11px] leading-none font-semibold sm:gap-1.5 sm:text-[12px]">
                <HugeiconsIcon icon={icon} className="size-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">{name}</span>
                <span className="tabular-nums opacity-60">{level}%</span>
              </p>
              <span className="mt-1.5 block h-1 overflow-hidden rounded-full bg-current/15">
                <span className="block h-full rounded-full" style={{ width: `${level}%`, background: level > 20 ? '#30d158' : '#ff375f' }} />
              </span>
            </div>
          ))}
        </GlassCard>

        {/* Reproduciendo: la portada, la canción y cuánto lleva. */}
        <GlassCard className="col-span-2 flex items-center gap-3.5 p-3.5 sm:gap-5 sm:p-5">
          <span
            aria-hidden
            className="size-[72px] shrink-0 rounded-2xl sm:size-[104px]"
            style={{ background: 'radial-gradient(circle at 30% 30%, #ffd60a 0 22%, transparent 23%), linear-gradient(135deg, #ff375f, #5e5ce6)' }}
          />
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-semibold tracking-wide uppercase opacity-60">Reproduciendo</p>
            <p className="mt-1 truncate text-[17px] leading-tight font-semibold tracking-[-0.01em]">{track.title}</p>
            <p className="truncate text-[13px] font-medium opacity-60">{track.artist}</p>
            <span className="mt-3 block h-1 overflow-hidden rounded-full bg-current/15">
              <span className="block h-full rounded-full bg-current" style={{ width: `${track.played * 100}%` }} />
            </span>
            <p className="mt-1.5 flex justify-between text-[11px] font-medium tabular-nums opacity-60">
              <span>{track.elapsed}</span>
              <span>{track.left}</span>
            </p>
          </div>
        </GlassCard>
      </div>
    </div>
  )
}
