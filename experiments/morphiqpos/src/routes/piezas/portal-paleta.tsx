import { useEffect, useState, type ReactNode } from 'react'

import { coloresDe, esHex, type Hex, type Tema } from '~/portal/colores'
import { CAMPO } from '~/ui/entradas'
import { DesplegableCaja, DesplegableTitulo } from '~/ui/menus'

// Cualquier color sirve: si así no se leería, se dice y se enseña cómo queda.

const COLORES: readonly (readonly [Hex, string])[] = [
  ['#c81e1e', 'Rojo'], ['#e8481f', 'Brasa'], ['#f08a24', 'Naranja'], ['#ffc21a', 'Mostaza'], ['#c8ff2e', 'Lima'], ['#5aa02c', 'Verde'],
  ['#7a2233', 'Vino'], ['#a4552a', 'Barro'], ['#8a6a3a', 'Café'], ['#5b6b2f', 'Olivo'], ['#14532d', 'Verde botella'], ['#0f766e', 'Turquesa'],
  ['#ff4d92', 'Rosa'], ['#d98aa8', 'Rosa viejo'], ['#8f4ab8', 'Morado'], ['#1f5fd0', 'Azul'], ['#38a3d1', 'Azul cielo'], ['#17324d', 'Azul noche'],
]

/** Los colores que más se piden y, si no está, su código. */
export function Paleta({ valor, alPoner }: { valor: Hex | null; alPoner: (hex: Hex) => void }) {
  const [escrito, setEscrito] = useState<string>(valor ?? '')
  useEffect(() => setEscrito(valor ?? ''), [valor])
  const conGato = escrito && !escrito.startsWith('#') ? `#${escrito}` : escrito
  return (
    <>
      <div className="pq-paleta">
        {COLORES.map(([hex, nombre]) => (
          <button key={hex} type="button" aria-label={nombre} title={nombre} aria-pressed={valor === hex} style={{ background: hex }} onClick={() => alPoner(hex)} />
        ))}
      </div>
      <label className="pq-codigo-color">
        Su código
        <input
          className={CAMPO}
          value={escrito}
          maxLength={7}
          placeholder="#1f5fd0"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={escrito.length >= 6 && !esHex(conGato) ? true : undefined}
          onChange={(ev) => {
            const v = ev.target.value.trim().toLowerCase()
            setEscrito(v)
            const h = v.startsWith('#') ? v : `#${v}`
            if (esHex(h)) alPoner(h)
          }}
        />
      </label>
    </>
  )
}

/** `align`: hacia dónde se abre. Nunca encima del teléfono: ahí se ve el color que se está poniendo. */
export function CajaDeColor({ titulo, valor, tema, align = 'end', alPoner, children }: { titulo: string; valor: Hex | null; tema: Tema; align?: 'start' | 'end'; alPoner: (hex: Hex) => void; children?: ReactNode }) {
  const k = valor ? coloresDe(valor, tema) : null
  return (
    <DesplegableCaja className="pq-caja-color" side="top" sobre="edge" align={align}>
      <DesplegableTitulo>{titulo}</DesplegableTitulo>
      <Paleta valor={valor} alPoner={alPoner} />
      {k?.ajustado && (
        <p className="pq-ajustado">
          <span style={{ color: k.letra, background: k.papel }}>Aa</span>
          En las letras va un poco más {tema === 'dark' ? 'claro' : 'oscuro'}, para que se lea.
        </p>
      )}
      {children}
    </DesplegableCaja>
  )
}
