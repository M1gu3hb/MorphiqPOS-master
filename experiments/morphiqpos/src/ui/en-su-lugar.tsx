import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'

import { avisar } from './aviso'
import { cx, vars } from './base'

// Lo que se corrige donde se lee, sin abrir nada: se toca, se escribe y al salir ya quedó. Esc lo deja como estaba.

const alTeclear = (e: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>, dejar: () => void) => {
  if (e.key === 'Enter') {
    e.preventDefault()
    e.currentTarget.blur()
  } else if (e.key === 'Escape') {
    e.stopPropagation()
    dejar()
    // Con el valor de antes ya puesto, salir no guarda nada.
    const campo = e.currentTarget
    requestAnimationFrame(() => campo.blur())
  }
}

/** Un nombre o una frase. Crece con lo que se escribe. */
export function TextoEnSuLugar({ valor, etiqueta, alGuardar, puede = (t) => t.length > 0, largo = 60, pista, alFoco, className }: { valor: string; etiqueta: string; alGuardar: (t: string) => void; puede?: (t: string) => boolean; largo?: number; pista?: string; alFoco?: boolean; className?: string }) {
  const [escrito, setEscrito] = useState(valor)
  const campo = useRef<HTMLTextAreaElement>(null)
  useEffect(() => setEscrito(valor), [valor])
  useEffect(() => {
    if (alFoco) campo.current?.focus()
  }, [alFoco])
  return (
    <textarea
      ref={campo}
      rows={1}
      aria-label={etiqueta}
      value={escrito}
      maxLength={largo}
      placeholder={pista}
      spellCheck={false}
      onChange={(e) => setEscrito(e.target.value.replace(/\n/g, ' '))}
      onKeyDown={(e) => alTeclear(e, () => setEscrito(valor))}
      onBlur={() => {
        const limpio = escrito.trim()
        if (limpio === valor) return setEscrito(valor)
        if (!puede(limpio)) return setEscrito(valor)
        alGuardar(limpio)
      }}
      className={cx('a-en-su-lugar', className)}
    />
  )
}

/**
 * «1,250» son mil doscientos cincuenta y «12,5» son doce y medio: hay teclados que sólo dan la coma. En «1.250,50» los centavos
 * van al final. «1.250» de dinero no se adivina: puede ser mil o uno y cuarto.
 */
export function numeroEscrito(t: string, dinero = false) {
  const alReves = t.includes('.') && t.lastIndexOf(',') > t.lastIndexOf('.')
  if (dinero && !alReves && /^\d{1,3}\.\d{3}$/.test(t)) return NaN
  if (alReves || /^\d{1,3}(\.\d{3}){2,}$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'))
  return Number((/^\d*,\d{1,2}$/.test(t) ? t.replace(',', '.') : t.replace(/,/g, '')) || 'x')
}
/** Sólo las cifras de lo que se tecleó o se pegó. «2x1 95» no es un número: se deja lo que había. */
export const soloCifras = (t: string, decimales: number) => (/\d[^\d.,\s]+\s*\d/.test(t) ? null : t.replace(decimales ? /[^\d.,]/g : /[^\d,]/g, '').slice(0, LARGO))
const LARGO = 12
const TOPE = 9_999_999

/** Un número: un precio, unos gramos. `null` si se borró, cuando se puede dejar en blanco. */
export function NumeroEnSuLugar({ valor, etiqueta, alGuardar, antes, despues, decimales = 0, alFoco, className }: { valor: number | null; etiqueta: string; alGuardar: (n: number) => void; antes?: string; despues?: string; decimales?: number; alFoco?: boolean; className?: string }) {
  const dice = (n: number | null) => (n === null ? '' : String(Number(n.toFixed(decimales))))
  const [escrito, setEscrito] = useState(dice(valor))
  const [dentro, setDentro] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const dinero = antes?.includes('$') ?? false
  const n = numeroEscrito(escrito, dinero)
  // Fuera del campo se lee completo: con sus comas y, si es dinero, con sus dos centavos. Al entrar, sólo las cifras.
  const completo = (x: number) => x.toLocaleString('es-MX', { minimumFractionDigits: dinero && !Number.isInteger(x) ? 2 : 0, maximumFractionDigits: decimales })
  const visto = dentro || !escrito || !Number.isFinite(n) ? escrito : completo(n)
  useLayoutEffect(() => {
    if (dentro) campo.current?.select()
  }, [dentro])
  useEffect(() => setEscrito(dice(valor)), [valor])
  useEffect(() => {
    if (alFoco) campo.current?.focus()
  }, [alFoco])
  return (
    <label className={cx('a-en-su-lugar a-en-su-lugar-numero', className)}>
      {antes && <span aria-hidden>{antes}</span>}
      <input
        ref={campo}
        inputMode={decimales ? 'decimal' : 'numeric'}
        autoComplete="off"
        aria-label={etiqueta}
        value={visto}
        placeholder="0"
        style={vars({ '--largo': Math.max(1, visto.length) })}
        onFocus={() => setDentro(true)}
        onChange={(e) => setEscrito(soloCifras(e.target.value, decimales) ?? escrito)}
        onKeyDown={(e) => alTeclear(e, () => setEscrito(dice(valor)))}
        onBlur={() => {
          setDentro(false)
          // Se queda lo que se guardó, no lo que se tecleó: si quien guarda lo topa, aquí se ve.
          setEscrito(dice(valor))
          if (!escrito || escrito === dice(valor)) return
          const listo = Number(n.toFixed(decimales))
          if (listo > 0 && listo <= TOPE) return listo === valor ? undefined : alGuardar(listo)
          avisar({ titulo: valor === null ? 'No se guardó' : `Se queda en ${antes ?? ''}${completo(valor)}`, detalle: Number.isNaN(n) ? `No se entiende «${escrito}». Escríbelo así: 1250.50` : listo > TOPE ? 'Es demasiado: revisa las cifras' : 'Tiene que ser más que cero', tono: 'alerta' })
        }}
      />
      {despues && <span aria-hidden>{despues}</span>}
    </label>
  )
}

/**
 * Lo que se hizo aquí, para deshacerlo de uno en uno con el mismo botón. `anota` devuelve cómo deshacer justo eso desde otro
 * lado, como su aviso: por donde se toque, se deshace una sola vez.
 */
export function useDeshacer() {
  const [pila, setPila] = useState<readonly (() => void)[]>([])
  return {
    anota: (vuelve: () => void) => {
      let ya = false
      const una = () => {
        if (!ya) vuelve()
        ya = true
      }
      setPila((p) => [...p, una])
      return () => {
        una()
        setPila((p) => p.filter((x) => x !== una))
      }
    },
    hay: pila.length > 0,
    deshace: () => {
      pila.at(-1)?.()
      setPila((p) => p.slice(0, -1))
    },
  }
}
export type Deshacer = ReturnType<typeof useDeshacer>
