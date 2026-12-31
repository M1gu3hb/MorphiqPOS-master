import { useLayoutEffect, useRef, useState } from 'react'

import { momento } from '~/momentos'
import { diceHoras, diceMinutos, repartoDe } from '~/reservar/config-dice'
import { alturaDelPiso, encuadra, faltaAlDedo, PUNTO } from '~/reservar/escena'
import { TOPES } from '~/reservar/datos/topes'
import type { Ajustes, ComoSeElige, Plano } from '~/reservar/datos/tipos'
import { Sillas } from '~/reservar/piezas/mapa'
import { seCobra, SIN_COBRO } from '~/site/reservas-en-linea'
import { teclasRadio, vars } from '~/ui/base'
import { Segmentado } from '~/ui/controles'
import { Contador, Interruptor } from '~/ui/entradas'

import { Frase, Renglon } from './rl-frase'
import { Pasos } from './rl-horario'
import type { DePanel } from './rl-panel'

// QUÉ LUGARES SE DAN EN LÍNEA. El mismo mapa de Mesas: se toca la que se quiere guardar para quien llega. Abajo, un tubo con todos los
// lugares: lo lleno se da en línea y lo vacío se queda en la puerta.

const COMO: readonly { value: ComoSeElige; label: string }[] = [
  { value: 'mapa', label: 'Su mesa' },
  { value: 'zona', label: 'Sólo la zona' },
  { value: 'asignan', label: 'Tú los sientas' },
]
const TOLERANCIA = [0, 5, 10, 15, 20, 30, 45, 60]
const GRATIS = [1, 2, 4, 6, 12, 24, 48, 72]

export function PanelLugares({ a, plano, guardado, alPoner }: DePanel) {
  const r = repartoDe(a, plano)
  const cancela = { ...a.cancela, cobra: a.cancela.cobra && seCobra() }
  return (
    <>
      <div className="pq-grupo">
        <span className="pq-rotulo">
          <span>Qué escogen</span>
          {guardado('elige')}
        </span>
        <Segmentado etiqueta="Qué escogen" talla="md" className="rl-ancho" opciones={COMO} valor={a.elige} alCambiar={(elige) => (momento('opcion'), alPoner('elige', { ...a, elige }, elige === 'asignan' ? 'quien' : 'lugar'))} />
      </div>
      <MapaDeCasa a={a} plano={plano} alPoner={(x) => alPoner('mesas', x, a.elige === 'asignan' ? undefined : 'lugar')} />
      <Tanque a={a} r={r} alPoner={(enLinea) => alPoner('enLinea', { ...a, enLinea })} />
      <div className="rl-otra">
        <span />
        {guardado('mesas') ?? guardado('enLinea')}
      </div>
      <div className="rl-frases">
        <div className="rl-suelto">
          <b>Hasta cuántos por reserva</b>
          {guardado('maxPersonas')}
          <Contador etiqueta="Personas por reserva" min={1} max={TOPES.personas} valor={a.maxPersonas} alCambiar={(maxPersonas) => alPoner('maxPersonas', { ...a, maxPersonas }, 'personas', maxPersonas)} />
        </div>
        <div className="rl-suelto">
          <b>Si no llegan, se guarda</b>
          {guardado('tolerancia')}
          <Pasos etiqueta="Cuánto se guarda" valor={a.tolerancia} pasos={TOLERANCIA} dice={(n) => (n ? diceMinutos(n) : 'nada')} alCambiar={(tolerancia) => alPoner('tolerancia', { ...a, tolerancia }, 'listo')} />
        </div>
        <Frase que="Cancelar" dice={cancela.cobra ? `es gratis hasta ${diceHoras(cancela.horas)} antes` : 'siempre es gratis'} guardado={guardado('cancela')}>
          <Renglon nombre="Cobrar si cancelan tarde">
            <Interruptor etiqueta="Cobrar si cancelan tarde" activo={cancela.cobra} disabled={!seCobra()} alCambiar={(cobra) => (momento(cobra ? 'encender' : 'apagar'), alPoner('cancela', { ...a, cancela: { ...cancela, cobra } }, 'quien'))} />
          </Renglon>
          {!seCobra() && <p>{SIN_COBRO}</p>}
          {cancela.cobra && (
            <>
              <Renglon nombre="Se cancela gratis hasta">
                <Pasos etiqueta="Se cancela gratis hasta" valor={cancela.horas} pasos={GRATIS} dice={(n) => `${diceHoras(n)} antes`} alCambiar={(horas) => alPoner('cancela', { ...a, cancela: { ...cancela, horas } }, 'quien')} />
              </Renglon>
              <p>Después se queda el anticipo, o se cobra la tarjeta en garantía. Tu cliente lo lee antes de confirmar.</p>
            </>
          )}
        </Frase>
      </div>
    </>
  )
}

function MapaDeCasa({ a, plano, alPoner }: { a: Ajustes; plano: Plano; alPoner: (a: Ajustes) => void }) {
  const caja = useRef<HTMLDivElement>(null)
  const [w, ponW] = useState(360)
  useLayoutEffect(() => {
    const e = caja.current
    if (!e) return
    const o = new ResizeObserver(() => ponW(e.clientWidth))
    o.observe(e)
    return () => o.disconnect()
  }, [])
  const [zona, ponZona] = useState(plano.zonas[0]?.id ?? '')
  const z = plano.zonas.find((x) => x.id === zona) ?? plano.zonas[0]
  if (!z) return null
  const H = 372
  // Si la zona no cabe entera, la caja se desplaza como cualquier lista.
  const cabe = { x: 6, y: 10, w: w - 12, h: H - 20 }
  const { corre } = encuadra(plano, z.id, cabe, false)
  const c = encuadra(plano, z.id, { ...cabe, w: cabe.w + corre.x * 2, h: cabe.h + corre.y * 2 }, false)
  const cerrada = a.zonasFuera.includes(z.id)
  const cambiaZona = () => {
    momento(cerrada ? 'encender' : 'apagar')
    alPoner({ ...a, zonasFuera: cerrada ? a.zonasFuera.filter((x) => x !== z.id) : [...a.zonasFuera, z.id] })
  }
  return (
    <div className="rl-mapa">
      <div className="rl-mapa-cabeza">
        <div className="rl-zonas" role="radiogroup" aria-label="Zona">
          {plano.zonas.map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={x.id === z.id} tabIndex={x.id === z.id ? 0 : -1} data-fuera={a.zonasFuera.includes(x.id) ? '' : undefined} onKeyDown={teclasRadio} onClick={() => (momento('opcion'), ponZona(x.id))}>
              {x.nombre}
            </button>
          ))}
        </div>
        <Interruptor etiqueta={`${z.nombre} en línea`} activo={!cerrada} alCambiar={cambiaZona} />
      </div>
      <div className="rl-plano" ref={caja} style={{ height: H }} data-fuera={cerrada ? '' : undefined}>
        <div className="rl-plano-mide" style={{ width: w + corre.x * 2, height: H + corre.y * 2 }}>
          <div className="r-plano" style={{ transform: `translate(${c.x}px, ${c.y}px) scale(${c.k})` }}>
            {plano.zonas.map((x) => (
              <span key={x.id} aria-hidden className="r-zona" data-aqui={x.id === z.id ? '' : undefined} style={{ left: x.x0 * PUNTO, top: (alturaDelPiso(plano, x.piso) + x.y0) * PUNTO, width: (x.x1 - x.x0) * PUNTO, height: (x.y1 - x.y0) * PUNTO }} />
            ))}
            {plano.mesas.map((m) => {
              const de = plano.zonas.find((x) => x.id === m.zona)!
              const si = !a.mesasFuera.includes(m.id) && !a.zonasFuera.includes(m.zona)
              return (
                <button
                  key={m.id}
                  type="button"
                  className="r-m"
                  data-forma={m.forma}
                  data-esta={si ? 'libre' : 'ocupada'}
                  aria-pressed={si}
                  aria-label={`${/^\d/.test(m.nombre) ? `Mesa ${m.nombre}` : m.nombre} en línea`}
                  disabled={cerrada && m.zona === z.id}
                  inert={m.zona !== z.id}
                  style={{ left: (m.x - m.w / 2) * PUNTO, top: (alturaDelPiso(plano, de.piso) + m.y - m.h / 2) * PUNTO, width: m.w * PUNTO, height: m.h * PUNTO, ...vars({ '--letras': m.nombre.length, '--dedo': `${-faltaAlDedo(m, c)}px` }) }}
                  onClick={() => {
                    momento(si ? 'apagar' : 'encender')
                    alPoner({ ...a, mesasFuera: si ? [...a.mesasFuera, m.id] : a.mesasFuera.filter((x) => x !== m.id) })
                  }}
                >
                  <Sillas m={m} />
                  <span className="r-m-tabla">
                    <b>{m.nombre}</b>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

/** Todos los lugares en un tubo: se jala la orilla del líquido. */
function Tanque({ a, r, alPoner }: { a: Ajustes; r: ReturnType<typeof repartoDe>; alPoner: (n: number) => void }) {
  const tope = Math.max(1, r.todos)
  return (
    <div className="rl-tanque" style={vars({ '--lleno': r.enLinea / tope, '--tope': r.caben / tope })}>
      <span className="rl-tanque-dice">
        <b>{r.enLinea}</b> lugares en línea
        <span>
          <b>{r.guardados}</b> en la puerta
        </span>
      </span>
      <span className="rl-tanque-tubo">
        <i aria-hidden />
        <u aria-hidden />
        <input type="range" min={0} max={tope} value={r.enLinea} aria-label="Lugares que se dan en línea" aria-valuetext={`${r.enLinea} en línea y ${r.guardados} en la puerta`} onChange={(e) => (momento('paso'), alPoner(Math.min(r.caben, Number(e.target.value))))} />
      </span>
      {a.enLinea === 0 && <p>Sin lugares en línea nadie puede reservar.</p>}
    </div>
  )
}
