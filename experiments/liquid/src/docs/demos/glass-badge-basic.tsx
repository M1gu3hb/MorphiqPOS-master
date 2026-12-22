import { useEffect, useState } from 'react'

import { GlassBadge } from '@/components/liquid-glass'

// Una tarjeta simple con una insignia naranja en la esquina. Pasa el puntero sobre la tarjeta: el texto fluye más rápido.
export default function Demo() {
  // El mes en curso, en español. Se pone después de montar: una página prerenderizada puede tener meses.
  const [month, setMonth] = useState('noviembre')
  useEffect(() => {
    setMonth(new Intl.DateTimeFormat('es-MX', { month: 'long' }).format(new Date()))
  }, [])

  return (
    <div className="relative w-full max-w-xs rounded-[28px] border border-neutral-950/15 p-6 dark:border-white/20">
      <p className="font-display text-2xl text-neutral-950 capitalize dark:text-white">{month}</p>
      <p className="mt-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-400">Controles deslizantes, interruptores y casillas, ahora de vidrio líquido.</p>
      <GlassBadge className="absolute -top-2.5 -right-2.5 bg-orange-600">Nuevo</GlassBadge>
    </div>
  )
}
