import { Cancel01Icon, Search01Icon } from '@hugeicons/core-free-icons'
import { useDeferredValue, useEffect, useRef, useState } from 'react'

import type { Categoria } from '~/data/menu'

import { Ico } from './base'
import { busca } from './datos/carta'
import { Renglon, type DeCarta } from './de-carta'
import { Vista } from './vista'

// Buscar: escribir y ver, sin botón de por medio. Sin escribir nada, lo más pedido.

export function Buscar({ foto, estilo, secciones, dicho, alAbrir, alSumar, alCerrar }: Pick<DeCarta, 'foto' | 'estilo' | 'secciones' | 'alAbrir' | 'alSumar'> & { dicho: string | null; alCerrar: () => void }) {
  const campo = useRef<HTMLInputElement>(null)
  const [texto, setTexto] = useState('')
  const t = useDeferredValue(texto.trim())
  useEffect(() => campo.current?.focus(), [])
  const salen = secciones.flatMap((s) => s.platillos)
  const nombres = Object.fromEntries(secciones.map((s) => [s.id, s.nombre])) as Partial<Record<Categoria, string>>
  const hallados = t ? busca(t, salen, nombres) : salen.filter((p) => p.marcas?.includes('popular'))
  const dice = !t ? (hallados.length ? 'Lo más pedido' : '') : hallados.length ? (hallados.length === 1 ? '1 platillo' : `${hallados.length} platillos`) : `No hay nada con «${t}». Prueba con otra palabra.`
  return (
    <Vista
      cual="buscar"
      titulo="Buscar en la carta"
      dicho={dicho}
      alCerrar={alCerrar}
      cabeza={
        <header className="p-busca-cab">
          <label>
            <Ico icon={Search01Icon} size={19} />
            <input ref={campo} type="search" value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar en la carta" aria-label="Buscar en la carta" maxLength={60} autoComplete="off" autoCorrect="off" spellCheck={false} enterKeyHint="search" onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
          </label>
          <button type="button" className="p-cierra" aria-label="Volver a la carta" onClick={alCerrar}>
            <Ico icon={Cancel01Icon} size={20} />
          </button>
        </header>
      }
    >
      <p className="p-busca-dice" role="status">
        {dice}
      </p>
      {hallados.map((p) => (
        <div key={p.id} data-categoria={p.categoria}>
          <Renglon p={p} foto={foto} estilo={estilo} alAbrir={alAbrir} alSumar={alSumar} />
        </div>
      ))}
    </Vista>
  )
}
