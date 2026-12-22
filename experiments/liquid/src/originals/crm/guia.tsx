// CRM con pulso · la guía de la demo: qué probar, en un renglón discreto al pie de la app, y un
// botón para volver a empezar.

import { ArrowDown01Icon, ArrowUp01Icon, BookOpen01Icon, RefreshIcon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useState } from 'react'

import { cx } from '@/site/ui'
import { Ico } from './ui'

const PASOS: readonly [string, string][] = [
  ['Avanzar', 'pasa un trato a la siguiente etapa: una gota vuela hasta su columna.'],
  ['Arrastra', 'una tarjeta con el mouse a otra columna (en el celular, usa Avanzar).'],
  ['Lleva un trato a Ganado:', 'la página gira en oro y los indicadores suben.'],
  ['Simular prospecto:', 'llega un aviso a la esquina y la tarjeta nueva late al entrar.'],
  ['Abre un trato:', 'agenda la siguiente acción en las ruedas y activa el recordatorio.'],
  ['Enviar propuesta:', 'la página espera mientras sale el correo y gira al terminar.'],
  ['Marcar como perdido:', 'elige el motivo y mantén presionado para confirmar.'],
  ['⌘K', 'busca tratos y contactos; Intro abre el trato.'],
]

export function Guia({ onReiniciar }: { onReiniciar: () => void }) {
  const [abierta, setAbierta] = useState(false)
  const id = useId()
  // El atajo como se teclea aquí (igual que junto al buscador): ⌘K en Mac, Ctrl K en lo demás.
  const [mac, setMac] = useState(true)
  useEffect(() => setMac(/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)), [])
  return (
    <div className="@container relative bg-surface">
      {abierta && (
        <ol id={id} className="crm-fade-in grid gap-x-8 gap-y-2 px-4 pt-4 pb-1 text-caption text-muted-foreground sm:px-5 @2xl:grid-cols-2">
          {PASOS.map(([lead, resto], i) => (
            <li key={i} className="flex gap-2.5">
              <span className="w-4 shrink-0 text-right font-mono text-faint tabular-nums">{i + 1}</span>
              <span>
                <strong className="font-semibold text-foreground">{lead === '⌘K' && !mac ? 'Ctrl K' : lead}</strong> {resto}
              </span>
            </li>
          ))}
        </ol>
      )}
      <div className="flex items-center justify-between gap-3 px-4 py-2 sm:px-5">
        <button
          type="button"
          aria-expanded={abierta}
          aria-controls={id}
          onClick={() => setAbierta((g) => !g)}
          className="press -ml-2 inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full px-2.5 text-ui font-semibold text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Ico icon={BookOpen01Icon} size={16} />
          Guía de la demo
          <Ico icon={abierta ? ArrowUp01Icon : ArrowDown01Icon} size={14} />
        </button>
        <p className={cx('hidden min-w-0 truncate text-caption text-faint @3xl:block')}>Datos de ejemplo · montos sin IVA · se reinician al recargar</p>
        <button
          type="button"
          onClick={onReiniciar}
          className="press inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-full px-3 text-ui font-semibold text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <Ico icon={RefreshIcon} size={15} />
          Reiniciar
        </button>
      </div>
    </div>
  )
}
