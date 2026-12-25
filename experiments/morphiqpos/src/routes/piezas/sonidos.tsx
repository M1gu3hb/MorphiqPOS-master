import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useState, type KeyboardEvent } from 'react'

import type { MomentoId } from '~/momentos'
import { useEnLinea } from '~/site/idavuelta'
import { usePrefs } from '~/site/prefs'
import { Ico } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { LaNota } from './avisos-abajo'
import type { Estado } from './avisos-estado'
import { Enlazado } from './cajas-cifra'
import { Caja } from './sonidos-caja'
import { esAngosta, useSonidos, type Sonidos } from './sonidos-estado'
import { Lista } from './sonidos-lista'
import { Copiar, dicho, Pegar } from './sonidos-texto'
import { Mandos, Visor } from './sonidos-visor'

// CADA SONIDO (P11): a la izquierda todos los momentos; a la derecha la caja con toda la biblioteca. Se elige un momento, se
// tocan las teclas hasta que suene bien y se pone. En el teléfono, primero uno y luego la otra.

function Cuenta({ e, s }: { e: Estado; s: Sonidos }) {
  const enLinea = useEnLinea()
  if (e.nota?.tipo === 'no' || !e.vivos.guardado || !enLinea) return <LaNota e={e} />
  return (
    <p className="sn-cuenta">
      <span>{dicho(s)}</span>
      {Object.keys(s.aMano).length > 0 && <Enlazado alTocar={s.al.todosComoEstaban}>Regresarlos todos</Enlazado>}
    </p>
  )
}
const foco = (cual: string) => document.querySelector<HTMLElement>(cual)?.focus({ preventScroll: true })

export function CadaSonido({ e }: { e: Estado }) {
  const s = useSonidos(e)
  const { version } = usePrefs()
  const sale = () => e.al.ir('sonido')
  // Si viene de Sonido, las piezas ya viajan a su sitio (pasar): la entrada de siempre no se encima.
  const [viaja] = useState(() => document.documentElement.hasAttribute('data-sonidos-paso'))
  useEffect(() => foco('.sn-fila[aria-pressed=true]'), [])

  const alAbrir = (id: MomentoId, conTeclas: boolean) => {
    s.al.ir(id)
    if (esAngosta()) s.al.ver('sonidos')
    else if (conTeclas) foco('.sn-tecla[tabindex="0"]')
  }
  const alTeclear = (ev: KeyboardEvent<HTMLElement>) => {
    const en = ev.target as Element
    if (en.closest('dialog')) return
    if (ev.key === 'z' && (ev.ctrlKey || ev.metaKey) && en.tagName !== 'INPUT') {
      ev.preventDefault()
      if (e.vivos.puedeDeshacer) s.al.deshacer()
    }
    if (ev.key !== 'Escape') return
    ev.preventDefault()
    if (s.vista === 'sonidos') s.al.ver('momentos')
    else if (en.closest('.sn-caja')) foco('.sn-fila[aria-pressed=true]')
    else sale()
  }
  return (
    <div className="sn cj" data-vista={s.vista} data-viaja={viaja ? '' : undefined} data-ligera={version === 'ligera' ? '' : undefined} onKeyDown={alTeclear}>
      <Suelta i={0} className="cj-cabeza sn-cabeza">
        <button type="button" className="a-etiqueta cf-regreso" onClick={sale}>
          <Ico icon={ArrowLeft01Icon} size={17} />
          Sonido
        </button>
        <h1 tabIndex={-1}>Cada sonido</h1>
        <Cuenta e={e} s={s} />
        <div className="sn-pies">
          <Copiar s={s} />
          <Pegar s={s} />
          <Boton tono="fantasma" talla="chico" disabled={!e.vivos.puedeDeshacer} data-sonido="ninguno" onClick={s.al.deshacer}>
            Deshacer
          </Boton>
        </div>
      </Suelta>
      <Tarjeta i={1} hueco="sn-momentos" className="sn-lista a-desliza">
        <Lista s={s} alAbrir={alAbrir} />
      </Tarjeta>
      <Tarjeta i={2} hueco="sn-caja" className="sn-caja-dentro">
        <div className="sn-fija">
          <button type="button" className="a-etiqueta cf-regreso sn-regreso" onClick={() => s.al.ver('momentos')}>
            <Ico icon={ArrowLeft01Icon} size={17} />
            Cada sonido
          </button>
          <Visor s={s} />
          <Mandos s={s} />
        </div>
        <Caja s={s} />
      </Tarjeta>
    </div>
  )
}
