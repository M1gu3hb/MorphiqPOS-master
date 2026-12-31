import { ArrowDown01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

import { cuantasSon, type Anotado, type Piezas } from '~/data/billetes'
import { DENOMINACIONES, nombreDe, type Denominacion } from '~/data/caja'
import { altoDe } from '~/data/cierre'
import { enDinero } from '~/data/restaurante'
import { momento } from '~/momentos'
import { seMueve } from '~/site/prefs'

import { Ico, vars } from './base'
import { useEstirar } from './estirar'

// LA GAVETA: cerrada es el frente del cajón, con lo contado en una línea. Al jalarla, ese mismo frente baja y sale la charola,
// con un montón por billete y por moneda. La usan Corte, para contar, y Cobrar, para anotar qué dieron y qué se dio.

/** Los colores de los billetes del cajón de Configuración. */
const COLOR: Record<number, string> = { 1000: '#b7a3f3', 500: '#86a5f3', 200: '#7bdb93', 100: '#f98f70', 50: '#f695c8', 20: '#74e2e8', 10: '#e5b04a', 5: '#e0a63b', 2: '#dfa840', 1: '#c9c9d2', 0.5: '#d6d6dd' }
const esBillete = (d: Denominacion) => d.tipo === 'billete'
const corto = (d: Denominacion) => (d.valor < 1 ? '50¢' : d.valor)

/** `resumen`: lo contado, en una línea. Se lee igual abierta que cerrada. `aviso`: lo que no cuadra; toma el lugar del nombre, que es lo que siempre se ve. */
export function Gaveta({ abierta, alAbrir, resumen, aviso, children }: { abierta: boolean; alAbrir: (v: boolean) => void; resumen: ReactNode; aviso?: string; children: ReactNode }) {
  const id = useId()
  const caja = useRef<HTMLDivElement>(null)
  const hueco = useRef<HTMLDivElement>(null)
  const estira = useEstirar(hueco, abierta ? 'abierta' : 'cerrada')
  const antes = useRef(abierta)
  // Recién jalada, la charola se ve entera: si no cabe abajo, la pantalla la sigue.
  useEffect(() => {
    const seAbrio = abierta && !antes.current
    antes.current = abierta
    if (!seAbrio) return
    const espera = setTimeout(() => caja.current?.scrollIntoView({ block: 'nearest', behavior: seMueve() ? 'smooth' : 'auto' }), 120)
    return () => clearTimeout(espera)
  }, [abierta])
  return (
    <div ref={caja} className="ga" data-abierta={abierta ? '' : undefined}>
      <button
        type="button"
        className="ga-frente s-toca a-cristal"
        data-talla="ficha"
        aria-expanded={abierta}
        aria-controls={id}
        onClick={() => {
          momento(abierta ? 'cerrar' : 'abrir')
          alAbrir(!abierta)
        }}
      >
        <i aria-hidden className="ga-metal" />
        <span key={aviso ? 'aviso' : 'nombre'} className={aviso ? 'ga-avisa' : undefined}>
          {aviso || 'Billetes y monedas'}
        </span>
        <span className="ga-dice">{resumen}</span>
        <Ico icon={ArrowDown01Icon} size={20} className="ga-flecha" />
        <i aria-hidden className="ga-jala" />
      </button>
      <div ref={hueco} {...estira} id={id} className="ga-hueco" inert={!abierta}>
        <div className="ga-charola">{children}</div>
      </div>
    </div>
  )
}

/** Lo que se ve de un montón además de cuántas hay: qué tan alto queda y si le falta o le sobra. */
export type SeVe = { alto: number; hueco?: { falta: boolean; alto: number; desde: number } }
type DelCajon = {
  /** Lo que oye el lector de pantalla: qué se cuenta aquí. */
  etiqueta: string
  piezas: Piezas
  elegida: number | null
  alElegir: (valor: number) => void
  /** Tocar el montón suma uno; su pie quita uno. */
  alSumar: (valor: number, n: number) => void
  /** Con el montón elegido, los números del teclado escriben cuántas. */
  alTeclear?: (tecla: string) => void
  seVe?: (d: Denominacion, n: number) => SeVe
  /** La raya de lo que debe haber, si ya se compara. */
  raya?: { nivel: number; cuadra: boolean }
  /** Lo que se anotó al cobrar, para verlo junto a lo contado. */
  anotado?: Piezas
  /** De eso, cuántas entraron y cuántas salieron. Sólo con el motor. */
  movidas?: Anotado['movidas']
}

export function Cajon({ etiqueta, piezas, elegida, alElegir, alSumar, alTeclear, seVe, raya, anotado, movidas }: DelCajon) {
  /** La última que se puso o se quitó: cae encima de su montón, o se va por arriba. */
  const [va, setVa] = useState({ valor: 0, n: 0, vez: 0 })
  const mover = (valor: number, n: number) => {
    if (n < 0 && !piezas[valor]) return
    momento('cantidad')
    setVa({ valor, n, vez: va.vez + 1 })
    alSumar(valor, n)
  }
  const teclas = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const paso = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const suma = e.key === 'ArrowUp' || e.key === '+' ? 1 : e.key === 'ArrowDown' || e.key === '-' ? -1 : 0
    const cual = DENOMINACIONES.findIndex((d) => d.valor === elegida)
    if (paso) {
      const otra = DENOMINACIONES[Math.max(0, cual + paso)]
      if (otra) e.currentTarget.querySelector<HTMLElement>(`[data-monton="${otra.valor}"] .mo-suma`)?.focus()
    } else if (suma && elegida !== null) mover(elegida, suma)
    else if (alTeclear && elegida !== null && (/^\d$/.test(e.key) || e.key === 'Backspace')) {
      momento(e.key === 'Backspace' ? 'borrar' : 'tecla')
      alTeclear(e.key === 'Backspace' ? 'borrar' : e.key)
    } else return
    e.preventDefault()
  }
  const uno = (d: Denominacion) => {
    const n = piezas[d.valor] ?? 0
    const { alto, hueco } = seVe?.(d, n) ?? { alto: altoDe(n) }
    const nombre = nombreDe(d)
    const nota = anotado?.[d.valor] ?? 0
    const [entro, salio] = [movidas?.entraron[d.valor] ?? 0, movidas?.salieron[d.valor] ?? 0]
    const deLosDos = entro > 0 && salio > 0
    return (
      <div key={d.valor} className="mo" data-monton={d.valor} data-tipo={d.tipo} data-elegida={elegida === d.valor ? '' : undefined} data-hay={n > 1 ? '' : n ? 'una' : undefined} style={vars({ '--mo': COLOR[d.valor]!, '--alto': alto })}>
        <button type="button" className="mo-suma" aria-label={`Sumar uno de ${nombre}. ${n ? `Hay ${n}, ${enDinero(n * d.valor)}` : 'Sin contar'}${deLosDos ? `. Anotados: entraron ${entro}, salieron ${salio}, quedan ${nota}` : nota ? `. Anotados al cobrar: ${nota}` : ''}`} onFocus={() => alElegir(d.valor)} onClick={() => mover(d.valor, 1)}>
          <span aria-hidden className="mo-lugar">
            <i className="mo-pila">
              <b>{corto(d)}</b>
            </i>
            {va.valor === d.valor && (
              <i key={va.vez} className="mo-cae" data-sube={va.n > 0 ? '' : undefined}>
                <i />
              </i>
            )}
            {hueco && <i className="mo-hueco" data-falta={hueco.falta ? '' : undefined} style={vars({ '--tanto': hueco.alto, '--desde': hueco.desde })} />}
            <i className="mo-mas">+</i>
          </span>
        </button>
        <button type="button" className="mo-quita" disabled={!n} aria-label={`Quitar uno de ${nombre}`} onClick={() => mover(d.valor, -1)}>
          <span className="mo-cuantas">
            <i aria-hidden>−</i>
            <em>{nombre}</em>
            <strong>{n}</strong>
          </span>
          <small>{enDinero(n * d.valor)}</small>
        </button>
        {anotado && (
          <small aria-hidden className="mo-anotado">
            {deLosDos ? (
              <>
                <span>+{entro}</span> <span>−{salio}</span>
                <strong>= {nota < 0 ? `−${-nota}` : nota}</strong>
              </>
            ) : nota > 0 ? (
              `+${nota}`
            ) : nota < 0 ? (
              `−${-nota}`
            ) : (
              '\u00a0'
            )}
          </small>
        )}
      </div>
    )
  }
  return (
    <div className="mo-caja">
      <div className="mo-cajon" data-compara={raya ? (raya.cuadra ? 'cuadra' : 'no') : undefined} role="group" aria-label={etiqueta} onKeyDown={teclas}>
        {[true, false].map((billetes) => (
          <div key={String(billetes)} className="mo-charola" data-monedas={billetes ? undefined : ''}>
            {DENOMINACIONES.filter((d) => esBillete(d) === billetes).map(uno)}
            <i aria-hidden className="mo-raya" style={vars({ '--nivel': raya?.nivel ?? 0 })} />
          </div>
        ))}
      </div>
    </div>
  )
}

/** Unas cuantas piezas en chiquito, para decirlas en una línea. */
export function EnChico({ piezas }: { piezas: Piezas }) {
  if (!cuantasSon(piezas)) return null
  return (
    <span aria-hidden className="mo-chico">
      {DENOMINACIONES.filter((d) => piezas[d.valor]).map((d) => (
        <i key={d.valor} data-tipo={d.tipo} style={vars({ '--mo': COLOR[d.valor]! })}>
          {corto(d)}
          {piezas[d.valor]! > 1 && <b>×{piezas[d.valor]}</b>}
        </i>
      ))}
    </span>
  )
}
