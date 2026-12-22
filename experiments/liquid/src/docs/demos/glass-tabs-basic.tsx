import NumberFlow from '@number-flow/react'
import { useState, useSyncExternalStore } from 'react'

import { GlassTabs } from '@/components/liquid-glass'

const distance = { day: 8.4, week: 52.1, month: 214, year: 2480 }
// Lo que se lee bajo la cifra, según el periodo elegido.
const period = { day: 'de hoy', week: 'de esta semana', month: 'de este mes', year: 'de este año' }

// En un celular de menos de 360 px, los cuatro segmentos grandes no caben en la pantalla: los chicos sí.
const NARROW = '(max-width: 359px)'
const watchNarrow = (change: () => void) => {
  const query = matchMedia(NARROW)
  query.addEventListener('change', change)
  return () => query.removeEventListener('change', change)
}

// Haz clic o arrastra: la selección se desliza como una lente que dobla las etiquetas por las que pasa.
// La cifra rueda hasta su nuevo valor con NumberFlow (`@number-flow/react`).
export default function Demo() {
  const [range, setRange] = useState<keyof typeof distance>('week')
  const narrow = useSyncExternalStore(watchNarrow, () => matchMedia(NARROW).matches, () => false)
  return (
    <div className="flex flex-col items-center gap-8">
      <div className="text-center">
        <p className="text-6xl font-semibold tracking-tight text-neutral-900 tabular-nums dark:text-white">
          <NumberFlow value={distance[range]} locales="es-MX" />
          <span className="ml-1.5 text-2xl font-medium text-neutral-500">km</span>
        </p>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">Distancia {period[range]}</p>
      </div>
      <GlassTabs
        aria-label="Periodo"
        size={narrow ? 'sm' : 'lg'}
        value={range}
        onValueChange={setRange}
        options={[
          { value: 'day', label: 'Día' },
          { value: 'week', label: 'Semana' },
          { value: 'month', label: 'Mes' },
          { value: 'year', label: 'Año' },
        ]}
      />
    </div>
  )
}
