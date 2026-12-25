import { useId, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react'

import { TOPES_CODIGO } from './pasos'
import { comoSeDice, limpiaTelefono } from './telefono'

// LOS DOS CAMPOS, sueltos: el teléfono y las seis casillas. Miden lo mismo y van en el mismo lugar, así que uno se vuelve el
// otro sin que nada salte (publico.css). Cada página los pinta con sus `--pu-*`.

type Comun = { mal?: boolean; /** `id` del texto que explica el error. */ descrito?: string; ocupado?: boolean; etiqueta?: string; campo?: RefObject<HTMLInputElement | null> }

/** Diez cifras. Se agrupan al escribir y el cursor se queda donde estaba, también al corregir a la mitad. */
export function CampoTelefono({ valor, alCambiar, mal, descrito, ocupado, etiqueta = 'Tu teléfono', campo }: Comun & { /** Sólo cifras. */ valor: string; alCambiar: (cifras: string) => void }) {
  const id = useId()
  const propio = useRef<HTMLInputElement>(null)
  const ref = campo ?? propio
  /** Cuántas cifras quedan detrás del cursor. */
  const cursor = useRef<number | null>(null)
  useLayoutEffect(() => {
    const e = ref.current
    if (cursor.current === null || !e || document.activeElement !== e) return
    let i = 0
    for (let n = 0; n < cursor.current && i < e.value.length; i++) if (/\d/.test(e.value[i])) n++
    e.setSelectionRange(i, i)
    cursor.current = null
  })
  return (
    <div className="pu-grupo">
      <label className="pu-rotulo" htmlFor={id}>
        {etiqueta}
      </label>
      <div className="pu-campo" data-mal={mal || undefined}>
        <span aria-hidden className="pu-pais">
          +52
        </span>
        <input
          ref={ref}
          id={id}
          className="pu-entrada"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          enterKeyHint="next"
          placeholder="55 0000 0000"
          value={comoSeDice(valor)}
          readOnly={ocupado}
          aria-invalid={mal || undefined}
          aria-describedby={descrito}
          onChange={(e) => {
            const { value, selectionStart } = e.target
            cursor.current = value.slice(0, selectionStart ?? value.length).replace(/\D/g, '').length
            alCambiar(limpiaTelefono(value))
          }}
        />
      </div>
    </div>
  )
}

/** Seis casillas y UN solo campo encima: así el teléfono pone solo el código del mensaje, y se puede pegar completo. */
export function CampoCodigo({ valor, alCambiar, mal, descrito, ocupado, listo, etiqueta = 'El código que te llegó', campo }: Comun & { valor: string; alCambiar: (texto: string) => void; /** Ya se comprobó. */ listo?: boolean }) {
  const id = useId()
  return (
    <div className="pu-grupo">
      <label className="pu-rotulo" htmlFor={id}>
        {etiqueta}
      </label>
      <div className="pu-casillas" data-mal={mal || undefined} data-ocupado={ocupado || undefined} data-listo={listo || undefined}>
        {Array.from({ length: TOPES_CODIGO.cifras }, (_, i) => (
          <span key={i} aria-hidden className="pu-casilla" style={{ '--i': i } as CSSProperties} data-sigue={i === Math.min(valor.length, TOPES_CODIGO.cifras - 1) || undefined}>
            {valor[i] && <b key={valor[i]}>{valor[i]}</b>}
          </span>
        ))}
        <input
          ref={campo}
          id={id}
          className="pu-codigo"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          value={valor}
          readOnly={ocupado || listo}
          aria-invalid={mal || undefined}
          aria-describedby={descrito}
          onChange={(e) => alCambiar(e.target.value)}
        />
      </div>
    </div>
  )
}
