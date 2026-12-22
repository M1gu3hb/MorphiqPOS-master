import { HugeiconsIcon } from '@hugeicons/react'
import { CloudIcon, NavigationIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState, type CSSProperties } from 'react'

import { GlassCard } from '@/components/liquid-glass'

// Dos filas de color se deslizan detrás de dos tarjetas, y los bordes las doblan a su paso. Las filas
// se mueven, así que las tarjetas son `live`: vuelven a pintar lo que tienen detrás en cada cuadro.
const colours = ['#0a84ff', '#ff6b3d', '#30d158', '#ff375f', '#ffd60a', '#bf5af2']

function Row({ shift, seconds, reverse = false }: { shift: number; seconds: number; reverse?: boolean }) {
  const pills = [...colours, ...colours].map((_, i) => colours[(i + shift) % colours.length])
  return (
    // Dos mitades idénticas se desplazan exactamente una mitad, con la marquesina del propio kit (se detiene con movimiento reducido).
    <div
      data-glass-marquee
      className="flex w-max"
      style={{ '--glass-marquee-duration': `${seconds}s`, animationDirection: reverse ? 'reverse' : undefined } as CSSProperties}
    >
      {[0, 1].map((half) => (
        <div key={half} className="flex gap-3 pr-3">
          {pills.map((colour, i) => (
            <span key={i} className="h-12 w-24 shrink-0 rounded-full" style={{ background: colour }} />
          ))}
        </div>
      ))}
    </div>
  )
}

// Las filas aparecen y se desvanecen a los lados con una máscara: una rampa SVG, transparente en las orillas
// y sólida a partir del 10%, estirada a todo lo ancho (tan angosta que no llega a las tarjetas).
const FADE = `url("data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 1" preserveAspectRatio="none"><linearGradient id="f"><stop offset="0" stop-opacity="0"/><stop offset=".1"/><stop offset=".9"/><stop offset="1" stop-opacity="0"/></linearGradient><rect width="100" height="1" fill="url(#f)"/></svg>',
)}")`
const fade: CSSProperties = {
  maskImage: FADE,
  WebkitMaskImage: FADE,
  maskSize: '100% 100%',
  WebkitMaskSize: '100% 100%',
  maskRepeat: 'no-repeat',
  WebkitMaskRepeat: 'no-repeat',
}

/** Hoy, leído después de montar para que una página prerenderizada no se quede en el día en que se generó. */
function useToday() {
  const [today, setToday] = useState<Date | null>(null)
  useEffect(() => setToday(new Date()), [])
  return today
}

export default function Demo() {
  const today = useToday()
  const events = [
    { title: 'Revisión de diseño', note: '10:00 · Estudio', colour: '#0a84ff' },
    { title: 'Junta diaria del equipo', note: '14:30 · Sala 4', colour: '#ff6b3d' },
  ]
  return (
    // Donde las dos tarjetas no caben lado a lado (un celular), sólo se muestra la primera, centrada sobre las dos filas.
    // Las filas van de un lado al otro del escenario (`data-bleed`: los escenarios del sitio quitan su relleno lateral para ellas).
    <div data-bleed className="@container relative flex w-full items-center justify-center gap-5 py-14">
      <div aria-hidden className="absolute inset-0 flex flex-col justify-center gap-3 overflow-hidden" style={fade}>
        <Row shift={0} seconds={40} />
        <Row shift={3} seconds={48} reverse />
      </div>

      <GlassCard live className="flex size-44 flex-col justify-between p-4">
        <div>
          <p className="flex items-center gap-1 text-[13px] font-semibold">
            Ciudad de México
            <HugeiconsIcon icon={NavigationIcon} className="size-2.5 fill-current" />
          </p>
          <p className="mt-0.5 text-[44px] leading-none font-light tracking-[-0.04em]">16°</p>
        </div>
        <div className="text-[12px] leading-snug font-semibold">
          <HugeiconsIcon icon={CloudIcon} className="mb-1 size-4 fill-current" />
          <p>Nublado</p>
          <p className="opacity-60">Máx.: 19° Mín.: 15°</p>
        </div>
      </GlassCard>

      <GlassCard live className="hidden h-44 w-64 flex-col justify-between p-5 @min-[452px]:flex">
        <div className="flex items-baseline justify-between">
          <p className="text-[14px] font-semibold capitalize">{today ? today.toLocaleDateString('es-MX', { weekday: 'long' }) : 'Hoy'}</p>
          <p className="text-[34px] leading-none font-semibold tracking-[-0.05em] tabular-nums">{today?.getDate()}</p>
        </div>
        <ul className="flex flex-col gap-2">
          {events.map((e) => (
            <li key={e.title} className="flex items-stretch gap-2.5">
              <span className="w-1 shrink-0 rounded-full" style={{ background: e.colour }} />
              <span>
                <span className="block text-[13px] leading-tight font-semibold">{e.title}</span>
                <span className="block text-[11px] font-medium opacity-60">{e.note}</span>
              </span>
            </li>
          ))}
        </ul>
      </GlassCard>
    </div>
  )
}
