import { Add01Icon, Cancel01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useState, type ReactNode } from 'react'

import { momento } from '~/momentos'
import { conRegla, diceCuando, diceMonto, diceTratoCasa, FORMAS, formaPuesta, reglaNueva, sinRegla } from '~/reservar/config-dice'
import { conForma } from '~/reservar/datos/ajustes'
import { sumaDias } from '~/reservar/datos/fechas'
import { TOPES } from '~/reservar/datos/topes'
import type { Ajustes, Cuando, Dia, FormaDeTrabajar, Regla } from '~/reservar/datos/tipos'
import { seCobra, SIN_COBRO } from '~/site/reservas-en-linea'
import { Ico, teclasRadio, vars } from '~/ui/base'
import { Calendario } from '~/ui/calendario'
import { Segmentado } from '~/ui/controles'
import { Contador } from '~/ui/entradas'
import { RelojRuleta } from '~/ui/reloj-ruleta'

import { DelMonto, DelTrato, Frase, LosDias, Renglon } from './rl-frase'
import type { DePanel } from './rl-panel'

// CÓMO SE TRABAJA. Se empieza por una de cuatro formas ya armadas; abajo, lo mismo dicho en frases, y ahí se le suman reglas.

const TODO_EL_DIA = { desde: 0, hasta: 1439 }

/** Cada forma, dibujada con el mismo boleto. */
function Dibujo({ de }: { de: FormaDeTrabajar }) {
  if (de === 'eligen')
    return (
      <span className="rl-dibujo" data-de={de} aria-hidden>
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} />
        ))}
      </span>
    )
  return (
    <span className="rl-dibujo" data-de={de} aria-hidden>
      <span className="rl-boletito">
        <b>20:30</b>
        <u />
      </span>
      {de === 'llegan' && (
        <em>
          <Ico icon={Tick02Icon} size={15} stroke={2.6} />
        </em>
      )}
      {de === 'confirmo' && (
        <>
          <em>
            <Ico icon={Cancel01Icon} size={13} stroke={2.4} />
          </em>
          <em>
            <Ico icon={Tick02Icon} size={13} stroke={2.6} />
          </em>
        </>
      )}
      {de === 'anticipo' && <em>$</em>}
    </span>
  )
}

function DelCuando({ c, hoy, alPoner }: { c: Cuando; hoy: Dia; alPoner: (c: Cuando) => void }) {
  const cambia = (tipo: Cuando['tipo']) => {
    momento('opcion')
    alPoner(tipo === 'personas' ? { tipo, desde: 6 } : tipo === 'dias' ? { tipo, dias: [5, 6] } : tipo === 'hora' ? { tipo, desde: 20 * 60 } : { tipo, dia: hoy })
  }
  return (
    <>
      <Segmentado
        etiqueta="Según qué"
        talla="md"
        className="rl-ancho"
        opciones={[
          { value: 'personas', label: 'Personas' },
          { value: 'dias', label: 'Días' },
          { value: 'hora', label: 'Hora' },
          { value: 'fecha', label: 'Fecha' },
        ]}
        valor={c.tipo}
        alCambiar={cambia}
      />
      {c.tipo === 'personas' && (
        <Renglon nombre="De cuántas en adelante">
          <Contador etiqueta="Personas" min={2} max={TOPES.personas} valor={c.desde} alCambiar={(desde) => alPoner({ tipo: 'personas', desde })} />
        </Renglon>
      )}
      {c.tipo === 'dias' && <LosDias dias={c.dias} alPoner={(dias) => alPoner({ tipo: 'dias', dias })} />}
      {c.tipo === 'hora' && <RelojRuleta className="rl-reloj" etiqueta="Desde qué hora" valor={c.desde % 1440} ventana={TODO_EL_DIA} alCambiar={(desde) => alPoner({ tipo: 'hora', desde })} />}
      {c.tipo === 'fecha' && <Calendario etiqueta="Qué fecha" valor={c.dia} hoy={hoy} min={hoy} max={sumaDias(hoy, 365)} alCambiar={(dia) => alPoner({ tipo: 'fecha', dia })} />}
    </>
  )
}

export function PanelForma({ a, hoy, guardado, alPoner }: DePanel) {
  const puesta = formaPuesta(a)
  const aqui = FORMAS.findIndex((f) => f.id === puesta?.id)
  const [nueva, ponNueva] = useState<string | null>(null)
  const pon = (que: string, x: Ajustes, r?: Regla) => alPoner(que, x, r?.trato.cobro !== undefined && r.trato.cobro !== 'nada' ? 'cobro' : r?.trato.revisa ? 'contesta' : 'listo', r?.cuando.tipo === 'personas' ? r.cuando.desde : undefined)
  return (
    <>
      <div className="rl-formas" role="radiogroup" aria-label="Forma de trabajar" data-ninguna={aqui < 0 ? '' : undefined} style={vars({ '--aqui': Math.max(0, aqui) })}>
        <span className="rl-lente" aria-hidden />
        {FORMAS.map((f, i) => (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={i === aqui}
            tabIndex={i === Math.max(0, aqui) ? 0 : -1}
            onKeyDown={teclasRadio}
            disabled={f.id === 'anticipo' && i !== aqui && !seCobra()}
            onClick={() => {
              if (i === aqui) return
              momento('opcion')
              alPoner('forma', conForma(a, f.id), f.id === 'eligen' ? 'lugar' : f.id === 'confirmo' ? 'contesta' : f.id === 'anticipo' ? 'cobro' : 'listo')
            }}
          >
            <Dibujo de={f.id} />
            <b>{f.nombre}</b>
            <small>{f.id === 'anticipo' && !seCobra() ? SIN_COBRO : f.dice}</small>
          </button>
        ))}
      </div>
      <div className="rl-frases">
        <Frase que="A todos" dice={diceTratoCasa(a.siempre)} guardado={guardado('siempre')}>
          <DelTrato t={a.siempre} alPoner={(siempre) => pon('siempre', { ...a, siempre }, { id: '', cuando: { tipo: 'hora', desde: 0 }, trato: siempre })} />
        </Frase>
        {a.reglas.map((r) => (
          <Frase key={r.id} que={diceCuando(r.cuando)} dice={diceTratoCasa(r.trato)} titulo="Esta regla" guardado={guardado(r.id) ?? (nueva === r.id ? guardado('nueva') : null)}>
            <DelCuando c={r.cuando} hoy={hoy} alPoner={(cuando) => pon(r.id, conRegla(a, { ...r, cuando }), { ...r, cuando })} />
            <DelTrato t={r.trato} alPoner={(trato) => pon(r.id, conRegla(a, { ...r, trato }), { ...r, trato })} />
            <button type="button" className="rl-quita" onClick={() => (momento('quitar'), pon('quita', sinRegla(a, r.id)))}>
              Quitar esta regla
            </button>
          </Frase>
        ))}
        <Frase que="Quien ya faltó" dice={a.siFalto.pide === 'nada' ? 'igual que todos' : sePide(a) === 'reviso' ? 'tú la contestas' : `deja ${diceMonto(a.siFalto.monto)}`} guardado={guardado('siFalto')}>
          <DeQuienFalto a={a} alPoner={alPoner} />
        </Frase>
        <div className="rl-otra">
          <button
            type="button"
            disabled={a.reglas.length >= 12}
            onClick={() => {
              const suya = reglaNueva(a)
              const r: Regla = seCobra() ? suya : { ...suya, trato: { revisa: true, cobro: 'nada' } }
              momento('agregar')
              ponNueva(r.id)
              pon('nueva', conRegla(a, r), r)
            }}
          >
            <Ico icon={Add01Icon} size={18} />
            Otra regla
          </button>
          {guardado('forma') ?? guardado('quita')}
        </div>
      </div>
    </>
  )
}

/** Sin con quién cobrar, a quien le tocaría dejar anticipo lo contesta el restaurante. Así lo hace también el servidor. */
const sePide = (a: Ajustes) => (a.siFalto.pide === 'anticipo' && !seCobra() ? 'reviso' : a.siFalto.pide)

function DeQuienFalto({ a, alPoner }: Pick<DePanel, 'a' | 'alPoner'>): ReactNode {
  const f = a.siFalto
  const pon = (x: Partial<Ajustes['siFalto']>) => alPoner('siFalto', { ...a, siFalto: { ...f, ...x } })
  return (
    <>
      <Segmentado
        etiqueta="Qué se le pide"
        talla="md"
        className="rl-ancho"
        opciones={[
          { value: 'nada', label: 'Lo mismo' },
          { value: 'reviso', label: 'La contestas' },
          ...(seCobra() ? [{ value: 'anticipo', label: 'Anticipo' } as const] : []),
        ]}
        valor={sePide(a)}
        alCambiar={(pide) => (momento('opcion'), pon({ pide }))}
      />
      {!seCobra() && <p>{SIN_COBRO}</p>}
      {sePide(a) === 'anticipo' && <DelMonto m={f.monto} alPoner={(monto) => pon({ monto })} />}
      {f.pide !== 'nada' && (
        <Renglon nombre="Desde cuántas faltas">
          <Contador etiqueta="Faltas" min={1} max={9} valor={f.desde} alCambiar={(desde) => pon({ desde })} />
        </Renglon>
      )}
    </>
  )
}
