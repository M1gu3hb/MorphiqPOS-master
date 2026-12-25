import { useRef, useState } from 'react'

import { momento } from '~/momentos'
import { abreDia, DIAS, diceAntes, diceMinutos, igualATodos, ponTramo, SEMANA } from '~/reservar/config-dice'
import { enHora, nombreDelMes, numeroDelDia, sumaDias } from '~/reservar/datos/fechas'
import { TOPES } from '~/reservar/datos/topes'
import type { Ajustes, Dia } from '~/reservar/datos/tipos'
import { teclasRadio, vars } from '~/ui/base'
import { Calendario } from '~/ui/calendario'
import { Segmentado } from '~/ui/controles'
import { Contador, Interruptor } from '~/ui/entradas'
import { alMantener } from '~/ui/mantener'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableTitulo } from '~/ui/menus'
import { RelojRuleta } from '~/ui/reloj-ruleta'

import { Frase, Renglon } from './rl-frase'
import type { DePanel } from './rl-panel'

// A QUÉ HORAS SE RESERVA. Siete tubos, uno por día, llenos de la hora en que se abre a la hora en que se cierra.

/** Lo que mide un tubo: de las 6 de la mañana a las 4 de la mañana siguiente. */
const [ABAJO, ARRIBA] = [6 * 60, 28 * 60]
const alto = (min: number) => Math.min(1, Math.max(0, (min - ABAJO) / (ARRIBA - ABAJO)))
const MARCAS = [12, 18, 24]
const TODO = { desde: 0, hasta: 1439 }
const cuarto = (n: number) => Math.round(n / 15) * 15

export function PanelHorario({ a, hoy, guardado, alPoner }: DePanel) {
  const [dia, ponDia] = useState(5)
  const tramos = a.semana[dia]
  const abierto = tramos.length > 0
  const iguales = a.semana.every((t) => !t.length || JSON.stringify(t) === JSON.stringify(tramos))
  const pon = (x: Ajustes) => alPoner('semana', x, 'hora')
  return (
    <>
      <div className="rl-semana" role="radiogroup" aria-label="Día">
        <span className="rl-marcas" aria-hidden>
          {MARCAS.map((h) => (
            <i key={h} style={vars({ '--h': alto(h * 60) })}>
              {h}
            </i>
          ))}
        </span>
        {SEMANA.map((d) => {
          const t = a.semana[d]
          return (
            <button key={d} type="button" role="radio" aria-checked={d === dia} tabIndex={d === dia ? 0 : -1} aria-label={`${DIAS[d]}, ${t.length ? t.map((x) => `de ${enHora(x.desde)} a ${enHora(x.hasta)}`).join(' y ') : 'cerrado'}`} onKeyDown={teclasRadio} onClick={() => d !== dia && (momento('opcion'), ponDia(d))}>
              <Tubo a={a} dia={d} alPoner={(x) => (ponDia(d), pon(x))} />
              <span>{DIAS[d].charAt(0).toUpperCase()}</span>
            </button>
          )
        })}
      </div>
      <div className="rl-dia">
        <label htmlFor="rl-abre" className="rl-dia-nombre">
          <Interruptor id="rl-abre" activo={abierto} alCambiar={(si) => (momento(si ? 'encender' : 'apagar'), pon(abreDia(a, dia, si)))} />
          <b>{DIAS[dia]}</b>
        </label>
        {abierto ? (
          <span className="rl-de-a">
            <Hora etiqueta="Abre" valor={tramos[0].desde} alCambiar={(desde) => pon(ponTramo(a, dia, { desde }))} />
            <i>a</i>
            <Hora etiqueta="Cierra" valor={tramos[tramos.length - 1].hasta} alCambiar={(hasta) => pon(ponTramo(a, dia, { hasta }))} />
          </span>
        ) : (
          <span className="rl-cerrado">no abre</span>
        )}
      </div>
      <div className="rl-otra">
        {abierto && !iguales ? (
          <button type="button" onClick={() => (momento('opcion'), pon(igualATodos(a, dia)))}>
            Igual todos los días
          </button>
        ) : (
          <span />
        )}
        {guardado('semana')}
      </div>
      <div className="rl-frases">
        <Frase que="No abres" dice={diceCerrados(a.cerrados, hoy)} titulo="Días que no abres" guardado={guardado('cerrados')} alAbrir={() => alPoner('', a, 'dia')}>
          <Cerrados a={a} hoy={hoy} alPoner={alPoner} />
        </Frase>
        <Frase que="Cada mesa se guarda" dice={a.dura.chica === a.dura.grande ? diceMinutos(a.dura.chica) : `${diceMinutos(a.dura.chica)}, y ${diceMinutos(a.dura.grande)} de ${a.dura.grandeDesde} en adelante`} guardado={guardado('dura')}>
          <Renglon nombre="Mesas chicas">
            <Pasos etiqueta="Mesas chicas" valor={a.dura.chica} pasos={DURA} dice={diceMinutos} alCambiar={(chica) => alPoner('dura', { ...a, dura: { ...a.dura, chica, grande: Math.max(chica, a.dura.grande) } })} />
          </Renglon>
          <Renglon nombre="Grandes">
            <Pasos etiqueta="Mesas grandes" valor={a.dura.grande} pasos={DURA} dice={diceMinutos} alCambiar={(grande) => alPoner('dura', { ...a, dura: { ...a.dura, grande } })} />
          </Renglon>
          <Renglon nombre="Es grande desde">
            <Contador etiqueta="Personas" min={2} max={TOPES.personas} valor={a.dura.grandeDesde} alCambiar={(grandeDesde) => alPoner('dura', { ...a, dura: { ...a.dura, grandeDesde } })} />
          </Renglon>
        </Frase>
        <Frase que="Se reserva" dice={`desde ${diceAntes(a.antes.minimo)}${a.antes.minimo ? ' antes' : ''} hasta ${a.antes.maximoDias} días`} titulo="Con cuánto tiempo" guardado={guardado('antes')} alAbrir={() => alPoner('', a, 'dia')}>
          <Renglon nombre="Lo más tarde">
            <Pasos etiqueta="Lo más tarde" valor={a.antes.minimo} pasos={MINIMO} dice={(n) => (n ? `${diceAntes(n)} antes` : 'al momento')} alCambiar={(minimo) => alPoner('antes', { ...a, antes: { ...a.antes, minimo } }, 'hora')} />
          </Renglon>
          <Renglon nombre="Lo más pronto">
            <Pasos etiqueta="Lo más pronto" valor={a.antes.maximoDias} pasos={MAXIMO} dice={(n) => `${n} días antes`} alCambiar={(maximoDias) => alPoner('antes', { ...a, antes: { ...a.antes, maximoDias } }, 'dia')} />
          </Renglon>
        </Frase>
        <div className="rl-suelto">
          <b>Una hora cada</b>
          {guardado('cada')}
          <Segmentado
            etiqueta="Una hora cada"
            talla="md"
            opciones={[
              { value: '15', label: '15' },
              { value: '30', label: '30' },
              { value: '60', label: '60 min' },
            ]}
            valor={String(a.cada)}
            alCambiar={(v) => alPoner('cada', { ...a, cada: Number(v) as Ajustes['cada'] }, 'hora')}
          />
        </div>
      </div>
    </>
  )
}

const DURA = [30, 45, 60, 75, 90, 105, 120, 150, 180, 240]
const MINIMO = [0, 30, 60, 120, 180, 360, 720, 1440, 2880]
const MAXIMO = [3, 7, 14, 21, 30, 45, 60, 90, 180]
/** De un valor razonable al siguiente: nadie tiene que escribir minutos. */
export function Pasos({ etiqueta, valor, pasos, dice, alCambiar }: { etiqueta: string; valor: number; pasos: readonly number[]; dice: (n: number) => string; alCambiar: (n: number) => void }) {
  const antes = pasos.filter((p) => p < valor).at(-1)
  const sigue = pasos.find((p) => p > valor)
  const va = (n: number | undefined) => n !== undefined && (momento('cantidad'), alCambiar(n))
  return (
    <div className="a-contador rl-pasos" role="group" aria-label={etiqueta}>
      <button type="button" className="a-contador-tecla" aria-label="Menos" aria-disabled={antes === undefined || undefined} onClick={() => va(antes)}>
        −
      </button>
      <output aria-live="polite">{dice(valor)}</output>
      <button type="button" className="a-contador-tecla" aria-label="Más" aria-disabled={sigue === undefined || undefined} onClick={() => va(sigue)}>
        +
      </button>
    </div>
  )
}

function Hora({ etiqueta, valor, alCambiar }: { etiqueta: string; valor: number; alCambiar: (min: number) => void }) {
  return (
    <Desplegable>
      <DesplegableBoton talla="chico" aria-label={`${etiqueta} a las ${enHora(valor)}`}>
        {enHora(valor)}
      </DesplegableBoton>
      <DesplegableCaja className="rl-caja rl-caja-reloj" side="top">
        <DesplegableTitulo>{etiqueta}</DesplegableTitulo>
        <RelojRuleta className="rl-reloj" etiqueta={etiqueta} valor={valor % 1440} ventana={TODO} alCambiar={(m) => alCambiar(cuarto(m) % 1440)} />
      </DesplegableCaja>
    </Desplegable>
  )
}

/** El tubo de un día. Se jala de arriba o de abajo (con el dedo, manteniéndolo un momento: si va de paso, se desplaza la página). */
function Tubo({ a, dia, alPoner }: { a: Ajustes; dia: number; alPoner: (x: Ajustes) => void }) {
  const caja = useRef<HTMLSpanElement>(null)
  const jala = useRef<'desde' | 'hasta' | null>(null)
  const t = a.semana[dia]
  return (
    <span
      ref={caja}
      className="rl-tubo"
      data-cerrado={t.length ? undefined : ''}
      onPointerDown={(e) => {
        if (!t.length || e.button !== 0) return
        const r = caja.current!.getBoundingClientRect()
        const y = (e.clientY - r.top) / r.height
        const [d, h] = [alto(t[0].desde), alto(t[t.length - 1].hasta)]
        // Sólo cerca de una orilla del líquido: en medio, tocar escoge el día.
        const cerca = Math.abs(y - d) < Math.abs(y - h) ? 'desde' : 'hasta'
        if (Math.abs(y - (cerca === 'desde' ? d : h)) > 0.13) return
        alMantener(e.currentTarget, e, () => (jala.current = cerca))
      }}
      onPointerMove={(e) => {
        if (!jala.current) return
        const r = caja.current!.getBoundingClientRect()
        const min = Math.round((ABAJO + ((e.clientY - r.top) / r.height) * (ARRIBA - ABAJO)) / 30) * 30
        const [d, h] = [t[0].desde, t[t.length - 1].hasta]
        const queda = jala.current === 'desde' ? Math.min(Math.max(ABAJO, min), h - 120) : Math.max(Math.min(ARRIBA, min), d + 120)
        if (queda === (jala.current === 'desde' ? d : h)) return
        momento('paso')
        alPoner(ponTramo(a, dia, { [jala.current]: queda }))
      }}
      onPointerUp={() => (jala.current = null)}
      onPointerCancel={() => (jala.current = null)}
    >
      {t.map((x, i) => (
        <i key={i} style={vars({ '--d': alto(x.desde), '--h': alto(x.hasta) })} />
      ))}
    </span>
  )
}

const corta = (d: Dia) => `${numeroDelDia(d)} ${nombreDelMes(d).slice(0, 3)}`
function diceCerrados(c: readonly Dia[], hoy: Dia) {
  const vienen = c.filter((d) => d >= hoy)
  return !vienen.length ? 'ningún día' : vienen.length > 3 ? `${vienen.slice(0, 2).map(corta).join(', ')} y ${vienen.length - 2} más` : vienen.map(corta).join(', ')
}
function Cerrados({ a, hoy, alPoner }: Pick<DePanel, 'a' | 'hoy' | 'alPoner'>) {
  const [visto, ponVisto] = useState(hoy)
  const vienen = a.cerrados.filter((d) => d >= hoy)
  const cambia = (d: Dia) => {
    ponVisto(d)
    const estaba = a.cerrados.includes(d)
    momento(estaba ? 'quitar' : 'agregar')
    alPoner('cerrados', { ...a, cerrados: estaba ? a.cerrados.filter((x) => x !== d) : [...vienen, d].sort() }, 'dia')
  }
  return (
    <>
      <Calendario etiqueta="Día que no abres" valor={visto} hoy={hoy} min={hoy} max={sumaDias(hoy, 365)} alCambiar={cambia} />
      {vienen.length > 0 && (
        <div className="rl-cerrados">
          {vienen.map((d) => (
            <button key={d} type="button" aria-label={`Sí abrir el ${corta(d)}`} onClick={() => cambia(d)}>
              {corta(d)}
            </button>
          ))}
        </div>
      )}
    </>
  )
}
