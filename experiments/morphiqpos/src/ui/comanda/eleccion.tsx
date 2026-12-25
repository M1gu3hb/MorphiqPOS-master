import { useId, useState, type ComponentProps } from 'react'

import { alternada, cuantasSeEligen, diceQueFalta, faltaElegir, GRUPOS, gruposCon, limitesDe, opcionesConRetiradas, opcionesDe, pesoEnTexto, precioDe, type Como, type GrupoId, type Opciones, type Platillo } from '~/data/menu'
import { enDinero, mxn } from '~/data/restaurante'
import { seMueve } from '~/site/prefs'

import { cx, teclasRadio } from '../base'
import { Boton } from '../controles'
import { FilaInterruptor } from '../entradas'

// Cómo va un platillo: su medida o su peso, sus opciones por grupo (término, extras, sin…), cuántos, la nota para cocina y si es para llevar. Lo usan
// «Personalizar» en la carta (antes de agregar) y la hoja de una línea de la comanda (antes de enviarla).

/** Lo que se elige: medida o peso, opciones por grupo, cantidad y nota. `falta`: lo obligatorio que no se ha dicho. Empieza en lo de fábrica del platillo o en lo que se le pase. */
export function useEleccion(p: Platillo, inicial?: { opciones: Opciones; nota?: string } & Como) {
  const [opciones, setOpciones] = useState<Opciones>(() => inicial?.opciones ?? opcionesDe(p))
  const [cantidad, setCantidad] = useState(1)
  const [nota, setNota] = useState(inicial?.nota ?? '')
  const [como, setComo] = useState<Como>(() => ({ medida: inicial?.medida, peso: inicial?.peso, llevar: inicial?.llevar }))
  const alternar = (g: GrupoId, id: string) => setOpciones((o) => alternada(g, o, id))
  const cambiarComo = (cambio: Como) => setComo((c) => ({ ...c, ...cambio }))
  return { opciones, alternar, como, cambiarComo, cantidad, setCantidad, nota, setNota, falta: faltaElegir(p, opciones, como), importe: precioDe(p, opciones, como) * cantidad }
}
export type Eleccion = ReturnType<typeof useEleccion>

const titulo = 'text-[0.9375rem] font-medium'
const RENGLON = 'flex w-full items-baseline justify-between gap-3'

/** La medida (cada una con su precio) o lo que pesa: antes que lo demás, porque es lo que cuesta. */
function MedidaOPeso({ p, e }: { p: Platillo; e: Eleccion }) {
  // Lo que se teclea se queda como se teclea: «5000» pasa por 500, que también es un botón.
  const [escrito, setEscrito] = useState<string | null>(null)
  const radio = (puesta: boolean, primera: boolean) => ({ type: 'button' as const, role: 'radio', 'aria-checked': puesta, tabIndex: puesta || primera ? 0 : -1, onKeyDown: teclasRadio, className: cx('a-pestana', !puesta && 'a-hundido') })
  if (p.peso) {
    const { unidad, minimo, sugeridas } = p.peso
    const { peso } = e.como
    const otra = peso !== undefined && !sugeridas.includes(peso)
    return (
      <fieldset data-elige="peso" className="scroll-my-6">
        <legend className={RENGLON}>
          <span className={titulo}>Peso</span>
          <span className="a-etiqueta tabular-nums">{`${enDinero(p.precio)} el ${unidad === 'g' ? 'kilo' : 'litro'}`}</span>
        </legend>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <div role="radiogroup" aria-label="Peso" className="contents">
            {sugeridas.map((g, j) => (
              <button key={g} {...radio(peso === g, j === 0 && (peso === undefined || otra))} onClick={() => (setEscrito(null), e.cambiarComo({ peso: g }))}>
                {pesoEnTexto(g, unidad)}
              </button>
            ))}
          </div>
          <label className={cx('a-hundido flex h-11 items-center gap-1.5 rounded-full px-4 text-[0.9375rem]', otra && 'font-medium')}>
            <span className="sr-only">Lo que pesó, en {unidad === 'g' ? 'gramos' : 'mililitros'}</span>
            <input
              type="text"
              name="peso"
              inputMode="numeric"
              autoComplete="off"
              maxLength={5}
              placeholder="Otro"
              value={escrito ?? (otra ? String(peso) : '')}
              onChange={(ev) => {
                const texto = ev.target.value.replace(/[^\d.,]/g, '')
                const n = Math.round(Number(texto.replace(',', '.')))
                setEscrito(texto)
                e.cambiarComo({ peso: n > 0 ? n : undefined })
              }}
              className="w-12 bg-transparent text-right tabular-nums outline-none placeholder:text-suave"
            />
            <span aria-hidden className="text-suave">
              {unidad}
            </span>
          </label>
        </div>
        {/* Siempre está: así la hoja no brinca al elegir. */}
        <p className="a-etiqueta mt-2 tabular-nums" role="status">
          {peso === undefined ? 'Elige uno o escribe lo que pesó' : peso < minimo ? `Se vende desde ${pesoEnTexto(minimo, unidad)}` : `${pesoEnTexto(peso, unidad)} · ${mxn(precioDe(p, {}, e.como))}`}
        </p>
      </fieldset>
    )
  }
  if (!p.medidas) return null
  const puesta = p.medidas.find((m) => m.id === e.como.medida) ?? p.medidas[0]
  return (
    <fieldset>
      <legend className={RENGLON}>
        <span className={titulo}>Medida</span>
        <span className="a-etiqueta">Elige una</span>
      </legend>
      <div role="radiogroup" aria-label="Medida" className="mt-2.5 flex flex-wrap gap-2">
        {p.medidas.map((m) => (
          <button key={m.id} {...radio(m === puesta, false)} onClick={() => e.cambiarComo({ medida: m === p.medidas![0] ? undefined : m.id })}>
            {m.nombre}
            <span className={cx('font-normal tabular-nums', m === puesta ? 'opacity-80' : 'text-suave')}>{enDinero(m.precio ?? p.precio)}</span>
          </button>
        ))}
      </div>
    </fieldset>
  )
}

/** La medida o el peso, los grupos de opciones, la nota para cocina y si es para llevar. */
export function Grupos({ p, e }: { p: Platillo; e: Eleccion }) {
  const idNota = useId()
  // Lo que ya estaba pedido y se quitó de la carta se sigue viendo aquí: si no, no habría cómo quitárselo a la línea.
  const [pedidas] = useState(e.opciones)
  return (
    <div className="grid gap-5">
      <MedidaOPeso p={p} e={e} />
      {gruposCon(p, pedidas).map((g) => {
        const grupo = GRUPOS[g]
        // Ya van las que se pueden: las demás esperan a que se quite una.
        const lleno = grupo.modo === 'varias' && !grupo.opcional && (e.opciones[g]?.length ?? 0) >= limitesDe(g).maximo
        return (
          <fieldset key={g} data-elige={g} className="scroll-my-6">
            <legend className="flex w-full items-baseline justify-between gap-3">
              <span className="text-[0.9375rem] font-medium">{grupo.nombre}</span>
              <span className="a-etiqueta">{cuantasSeEligen(g)}</span>
            </legend>
            {/* «Elige uno» es un grupo de radios (flechas para cambiar); «Los que quieras», botones que se alternan. */}
            <div role={grupo.modo === 'una' ? 'radiogroup' : undefined} aria-label={grupo.modo === 'una' ? grupo.nombre : undefined} className="mt-2.5 flex flex-wrap gap-2">
              {opcionesConRetiradas(g, pedidas[g] ?? []).map((o, j) => {
                const puesta = e.opciones[g]?.includes(o.id) ?? false
                const una = grupo.modo === 'una'
                const alguna = (e.opciones[g]?.length ?? 0) > 0
                const marca = una ? { role: 'radio', 'aria-checked': puesta, tabIndex: puesta || (!alguna && j === 0) ? 0 : -1, onKeyDown: teclasRadio } : { 'aria-pressed': puesta, 'aria-disabled': (lleno && !puesta) || undefined }
                return (
                  <button key={o.id} type="button" {...marca} onClick={() => e.alternar(g, o.id)} className={cx('a-pestana', !puesta && 'a-hundido')}>
                    {o.nombre}
                    {o.precio && <span className={cx('font-normal tabular-nums', puesta ? 'opacity-80' : 'text-suave')}>{o.precio > 0 ? '+' : ''}{enDinero(o.precio)}</span>}
                  </button>
                )
              })}
            </div>
          </fieldset>
        )
      })}
      <div>
        <label htmlFor={idNota} className="text-[0.9375rem] font-medium">
          Nota para cocina
        </label>
        <input
          id={idNota}
          type="text"
          name="nota"
          value={e.nota}
          maxLength={60}
          autoComplete="off"
          onChange={(ev) => e.setNota(ev.target.value)}
          placeholder="Por ejemplo: alergia a la nuez…"
          className="a-hundido mt-2.5 block h-11 w-full rounded-control px-4 text-[0.9375rem] outline-offset-2 placeholder:text-suave"
        />
      </div>
      <div className="-my-2 border-t border-raya">
        <FilaInterruptor activo={!!e.como.llevar} alCambiar={(v) => e.cambiarComo({ llevar: v || undefined })} titulo="Para llevar" nota="Cocina lo empaca aparte." />
      </div>
    </div>
  )
}

/** El botón que agrega o guarda. Mientras falte algo obligatorio, lo dice; y tocarlo lleva ahí. */
export function BotonElegido({ e, onClick, children, className, ...resto }: { e: Eleccion; onClick: () => void } & Omit<ComponentProps<typeof Boton>, 'onClick'>) {
  const falta = e.falta[0]
  const irAhi = () => {
    const grupo = document.querySelector<HTMLElement>(`[data-elige="${falta}"]`)
    grupo?.querySelector<HTMLElement>('button[tabindex="0"], button:not([tabindex])')?.focus({ preventScroll: true })
    grupo?.scrollIntoView({ block: 'nearest', behavior: seMueve() ? 'smooth' : 'auto' })
  }
  return (
    <Boton {...resto} className={cx('a-elegido', falta && 'shrink!', className)} data-falta={falta ? '' : undefined} aria-disabled={falta ? true : undefined} onClick={falta ? irAhi : onClick}>
      <span key={falta ?? 'listo'} className={cx('a-cambia', falta && 'leading-tight whitespace-normal')}>
        {falta ? diceQueFalta(falta) : children}
      </span>
    </Boton>
  )
}
