import { useEffect, useRef, useState, type ReactNode } from 'react'

import { enPunto, esDeLoMismo, horaDe, type Suceso } from '~/data/registros'
import { mxn } from '~/data/restaurante'

const conSigno = (n: number) => `${n < 0 ? '−\u2060' : ''}${mxn(Math.abs(n))}`

function Hecho({ x, prendido, nuevo, alElegir }: { x: Suceso; prendido?: boolean; nuevo: boolean; alElegir: (x: Suceso) => void }) {
  return (
    <li data-suyo={prendido === undefined ? undefined : prendido ? 'si' : 'no'} data-nuevo={nuevo ? '' : undefined}>
      <button type="button" className="re-hecho s-toca a-cristal" data-talla="ficha" aria-pressed={prendido ?? false} onClick={() => alElegir(x)}>
        <time dateTime={horaDe(x.minuto)}>:{horaDe(x.minuto).slice(3)}</time>
        <span>
          <span>
            {x.quien && <strong>{x.quien} </strong>}
            {x.dice}
          </span>
          {x.detalle && <small>{x.detalle}</small>}
          {x.ojo && <em>{x.ojo}</em>}
        </span>
        {x.pesos !== undefined && <span className="re-pesos">{conSigno(x.pesos)}</span>}
      </button>
    </li>
  )
}

/** Lo del día por horas, lo más nuevo arriba. Lo que pasa mientras se mira entra solo. */
export function ListaDelDia({ sucesos, caben, alPedirMas, elegido, alElegir, children }: { sucesos: readonly Suceso[]; caben: number; alPedirMas: () => void; elegido: Suceso | null; alElegir: (x: Suceso) => void; children: ReactNode }) {
  const fin = useRef<HTMLDivElement>(null)
  const [vistos] = useState(() => new Set(sucesos.map((x) => x.id)))
  const empezo = useRef(false)
  useEffect(() => void (empezo.current = true), [])
  useEffect(() => {
    if (!fin.current) return
    const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && alPedirMas(), { rootMargin: '500px' })
    o.observe(fin.current)
    return () => o.disconnect()
  }, [caben, sucesos.length])
  if (!sucesos.length) return <div className="re-lista ve-nada">{children}</div>
  const horas = new Map<number, Suceso[]>()
  for (const x of sucesos.slice(0, caben)) {
    const hora = Math.floor(x.minuto / 60)
    horas.set(hora, [...(horas.get(hora) ?? []), x])
  }
  return (
    <div className="re-lista">
      {[...horas].map(([hora, suyos]) => (
        <section key={hora} data-hora={hora}>
          <h2 aria-label={`A las ${enPunto(hora * 60)}`}>{enPunto(hora * 60)}</h2>
          <ol>
            {suyos.map((x) => (
              <Hecho key={x.id} x={x} prendido={elegido ? esDeLoMismo(x, elegido) : undefined} nuevo={empezo.current && !vistos.has(x.id) && x.minuto === sucesos[0]!.minuto} alElegir={alElegir} />
            ))}
          </ol>
        </section>
      ))}
      {sucesos.length > caben && <div ref={fin} aria-hidden className="ve-fin" />}
    </div>
  )
}
