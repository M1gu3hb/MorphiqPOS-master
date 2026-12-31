import { memo, useEffect, useId, useLayoutEffect, useMemo, useState, type ReactNode } from 'react'

import { momento } from '~/momentos'
import { cambiarDiseno, cambiarEstilo, DISENOS, estiloDe, LETRAS, ORDEN_DISENOS, type Cambios, type Estilo, type Guardado, type LetraId } from '~/portal/estilos'
import { COLOR_DE_CASA } from '~/portal/disenos'
import { LARGO_TEXTO, limpio } from '~/reservar/datos/ajustes'
import type { Config } from '~/reservar/datos/config'
import { puertaDeMuestra } from '~/reservar/datos/muestra'
import type { Ajustes, Pregunta } from '~/reservar/datos/tipos'
import { Reservar } from '~/reservar/reservar'
import { traeLetra } from '~/reservar/vestir'
import { MOTOR } from '~/site/datos/encendido'
import { comoSeVe, entornoDeLaVista, laCaraDelPortal } from '~/site/vista-de-reservas'
import type { Tema } from '~/tokens'
import { teclasRadio } from '~/ui/base'
import { CAMPO } from '~/ui/entradas'

import { Colores, Muestras, Resto } from './portal-diseno'
import { Grupo } from './portal-renglones'
import type { DePanel } from './rl-panel'

// CÓMO SE VE Y QUÉ PREGUNTA. Sale con la cara del portal; en cuanto se le cambia algo, la suya. Los mismos diseños, colores y letras.

const PREGUNTAS: readonly { id: Pregunta; nombre: string }[] = [
  { id: 'ocasion', nombre: 'Qué celebran' },
  { id: 'alergias', nombre: 'Alergias' },
  { id: 'nota', nombre: 'Una nota' },
  { id: 'correo', nombre: 'Su correo' },
]
const TEXTOS: readonly { id: keyof Ajustes['textos']; nombre: string; pista: string }[] = [
  { id: 'titulo', nombre: 'La primera pregunta', pista: '¿Cuántos vienen?' },
  { id: 'bienvenida', nombre: 'Al entrar', pista: 'Nada' },
  { id: 'gracias', nombre: 'Al terminar', pista: 'Tu mesa se guarda 15 minutos.' },
]

export function PanelCara({ a, guardado, alPoner, tema, conLogo }: DePanel & { tema: Tema; conLogo: boolean }) {
  const [portal] = useState(laCaraDelPortal)
  const g = a.cara ?? portal
  const e = estiloDe(g)
  useEffect(() => (Object.keys(LETRAS) as LetraId[]).forEach(traeLetra), [])
  const pon = (que: string, cara: Guardado | null) => alPoner(que, { ...a, cara }, 'personas')
  const cambia = <K extends Exclude<keyof Cambios, 've'>>(que: K, valor: Estilo[K]) => pon(que, cambiarEstilo(g, que, valor))
  return (
    <>
      <div className="pq-disenos" role="radiogroup" aria-label="Diseño">
        {ORDEN_DISENOS.map((d) => (
          <button key={d} type="button" role="radio" aria-checked={g.diseno === d} tabIndex={g.diseno === d ? 0 : -1} onKeyDown={teclasRadio} onClick={() => g.diseno !== d && (momento('opcion'), pon('diseno', cambiarDiseno(g, d)))}>
            <Mini a={a} g={g.diseno === d ? g : cambiarDiseno(g, d)} tema={tema} />
            <span>{DISENOS[d].nombre}</span>
          </button>
        ))}
      </div>
      <Colores e={e} suyos={SIN_COLORES} colorNegocio={COLOR_DE_CASA} tema={tema} guardado={guardado('color')} alPoner={(c) => cambia('color', c)} />
      <Grupo titulo="Letra" lleva={LETRAS[e.letra].nombre} guardado={guardado('letra')}>
        <Muestras etiqueta="Letra" ids={Object.keys(LETRAS) as LetraId[]} valor={e.letra} nombre={(l) => LETRAS[l].nombre} alElegir={(l) => cambia('letra', l)} className="pq-letras">
          {(l) => {
            const t = LETRAS[l].titulo
            return <b style={{ fontFamily: t.familia, fontWeight: t.peso, letterSpacing: t.aire, textTransform: t.mayusculas ? 'uppercase' : undefined, fontSize: `${1.5 * t.escala}rem` }}>Aa</b>
          }}
        </Muestras>
      </Grupo>
      <div className="pq-mas">
        <Resto e={e} conLogo={conLogo} alPoner={cambia} sinFotos={MOTOR} />
        {guardado('forma') || guardado('logo') || guardado('portada') || guardado('diseno') || guardado('cara')}
        {a.cara && (
          <button type="button" className="pq-volver" onClick={() => (momento('deshacer'), pon('cara', null))}>
            Como tu portal
          </button>
        )}
      </div>
      <Grupo titulo="Qué le preguntas" guardado={guardado('preguntas')}>
        <div className="pq-ve">
          {PREGUNTAS.map(({ id, nombre }) => {
            const si = a.preguntas.includes(id)
            return (
              <button key={id} type="button" aria-pressed={si} onClick={() => (momento(si ? 'apagar' : 'encender'), alPoner('preguntas', { ...a, preguntas: PREGUNTAS.map((p) => p.id).filter((p) => (p === id ? !si : a.preguntas.includes(p))) }, 'quien'))}>
                {nombre}
              </button>
            )
          })}
        </div>
      </Grupo>
      {TEXTOS.map((t) => (
        <Texto key={t.id} {...t} valor={a.textos[t.id]} guardado={guardado(t.id)} alPoner={(v) => alPoner(t.id, { ...a, textos: { ...a.textos, [t.id]: v } }, t.id === 'gracias' ? 'listo' : 'personas')} />
      ))}
    </>
  )
}
const SIN_COLORES = {}

function Texto({ id, nombre, pista, valor, guardado, alPoner }: { id: keyof Ajustes['textos']; nombre: string; pista: string; valor: string; guardado: ReactNode; alPoner: (v: string) => void }) {
  const de = useId()
  return (
    <div className="pq-grupo">
      <span className="pq-rotulo">
        <label htmlFor={de}>{nombre}</label>
        {guardado}
      </span>
      <input id={de} className={CAMPO} value={valor} placeholder={pista} maxLength={LARGO_TEXTO[id]} autoComplete="off" onChange={(e) => alPoner(limpio(e.target.value, LARGO_TEXTO[id]))} />
    </div>
  )
}

const INICIO = { vista: 'personas' } as const
/** El diseño en chiquito, con la página de verdad. No se toca: es la muestra. */
const Mini = memo(function Mini({ a, g, tema }: { a: Ajustes; g: Guardado; tema: Tema }) {
  const c = useMemo<Config>(() => ({ ajustes: { ...a, cara: g }, publicacion: { estado: 'publicada', enlace: 'ejemplo' } }), [a, g])
  const [ahora] = useState(() => entornoDeLaVista().ahora)
  const [puerta] = useState(() => puertaDeMuestra(entornoDeLaVista(), c, ahora, comoSeVe()))
  useLayoutEffect(() => puerta.viste(c), [puerta, c])
  return (
    <span className="pq-mini" inert aria-hidden>
      <span>
        <Reservar puerta={puerta} tema={tema} alIr={() => {}} ahora={ahora} inicio={INICIO} />
      </span>
    </span>
  )
})
