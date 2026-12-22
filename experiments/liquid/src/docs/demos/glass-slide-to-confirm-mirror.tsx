import { HugeiconsIcon } from '@hugeicons/react'
import { AlarmClockIcon } from '@hugeicons/core-free-icons'
import { useEffect, useState } from 'react'

import { GlassSlideToConfirm } from '@/components/liquid-glass'

const clock = () => new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

// Una alarma acostada: tu propio reloj a la izquierda, y Posponer y el control apilados a la
// derecha. Posponer es un botón simple, sin vidrio: naranja plano. El riel está desnudo
// (`fill={false}`): la perilla no arrastra ningún relleno y sólo dobla la etiqueta. Con `mirror`,
// el borde de la perilla sostenida capta el botón naranja que tiene arriba.
// Donde los dos no caben lado a lado (un celular), el reloj pasa arriba.
export default function Demo() {
  // Se lee después de montar, para que nunca se muestre la hora del servidor.
  const [time, setTime] = useState('')
  useEffect(() => {
    setTime(clock())
    const id = setInterval(() => setTime(clock()), 1000)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="@container w-full max-w-2xl">
      <div className="flex flex-col items-center gap-8 @lg:flex-row @lg:justify-between">
        <div className="flex flex-col items-center @lg:items-start">
          <p className="flex items-center gap-2 text-lg text-neutral-600 dark:text-neutral-400">
            <HugeiconsIcon icon={AlarmClockIcon} className="size-5" />
            <span>
              <span className="font-light">Hora de</span> <span className="font-display">despertar</span>
            </span>
          </p>
          <p className={`mt-1 text-7xl font-semibold tracking-tight text-neutral-900 tabular-nums dark:text-white ${time ? '' : 'invisible'}`}>{time || '00:00'}</p>
        </div>
        <div className="flex w-full max-w-72 flex-col gap-3">
          <button
            type="button"
            className="h-24 w-full cursor-pointer rounded-full bg-orange-500 text-xl font-semibold text-white transition-transform duration-150 outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2 motion-safe:active:scale-[0.97]"
          >
            Posponer
          </button>
          <GlassSlideToConfirm
            size="xl"
            fill={false}
            mirror
            icon={<span className="size-7 rounded-md bg-current" />}
            fillClassName="bg-neutral-900 text-white dark:bg-white dark:text-neutral-900"
            successLabel="Detenida"
            resetAfter={2600}
            onConfirm={() => {}}
          >
            Desliza para parar
          </GlassSlideToConfirm>
        </div>
      </div>
    </div>
  )
}
