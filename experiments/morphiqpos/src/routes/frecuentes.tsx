import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { useMemo, useRef, useState } from 'react'

import { useArmar, type Todo } from '~/fidelidad/armar'
import { conDiseno, mismaCara } from '~/fidelidad/cara/estilos'
import { cuentaDeSiempre, ejemplo } from '~/fidelidad/ejemplo'
import { ParaInvitar } from '~/fidelidad/personal/su-qr'
import * as P from '~/fidelidad/prueba'
import { momento } from '~/momentos'
import { MOTOR } from '~/site/datos/encendido'
import { LA_CAMBIAN } from '~/site/datos/puestos'
import { tomarLugar, useLlegar } from '~/site/lugar'
import { useNegocio } from '~/site/negocio-vivo'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { Ico } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'
import { Interruptor } from '~/ui/entradas'
import { Hoja } from '~/ui/hoja'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { PanelCara } from './piezas/frecuentes-cara'
import { Escena, type Pestana } from './piezas/frecuentes-escena'
import { LUGARES } from './piezas/frecuentes-lugares'
import { PanelReglas } from './piezas/frecuentes-reglas'
import { PanelVa } from './piezas/frecuentes-va'

// CLIENTE FRECUENTE. La tarjeta viva a la izquierda, siempre la misma; a la derecha, cómo se ve, sus reglas y cómo va. Se guarda sola y
// sale apagada: mientras, nadie la ve ni suma nada.

const PESTANAS: readonly { value: Pestana; label: string }[] = [
  { value: 'cara', label: 'La tarjeta' },
  { value: 'reglas', label: 'Las reglas' },
  { value: 'va', label: 'Cómo va' },
]
type Toque = Readonly<{ que: string; antes: Todo; bien: boolean }>

export default function Frecuentes() {
  const n = useNegocio()
  const { version } = usePrefs()
  const [pedido] = useState(() => tomarLugar(LUGARES))
  const [pestana, setPestana] = useState<Pestana>(() => LUGARES[pedido ?? 'frecuente-cara'].pestana)
  const armar = useArmar(pestana === 'va')
  const { a, espera, soloVe, comoVa, registro, movimientos, pregunta } = armar
  const { programa, cara } = a
  // Hasta que lo suyo esté en la pantalla no hay a dónde llegar.
  useLlegar(pedido && (LUGARES[pedido].pestana === 'va' ? comoVa !== null : !espera) ? LUGARES[pedido].foco : undefined)
  const [toque, setToque] = useState<Toque | null>(null)
  /** Cómo estaba antes de empezar a tocar ese ajuste: lo que se escribe seguido se deshace junto. */
  const desde = useRef<Omit<Toque, 'bien'> | null>(null)

  const guarda = async (que: string, nuevo: Todo, antes: Todo | null) => {
    if (!antes) desde.current = null
    else if (desde.current?.que !== que) desde.current = { que, antes }
    const de = desde.current
    const queda = await armar.guarda(nuevo)
    if (queda === 'otra') return
    if (queda === 'no') momento('error')
    setToque(queda === 'como-estaba' ? null : de && { ...de, bien: queda === 'si' })
  }
  const cambia = (que: string, c: Partial<Todo>) => void guarda(que, { ...a, ...c }, a)
  /** Lo que va junto al ajuste que se acaba de tocar. */
  const guardado = (que: string) =>
    toque?.que === que ? (
      <span className="pq-guardado">
        {toque.bien ? <span>Guardado</span> : <b role="alert">No se guardó</b>}
        <button
          type="button"
          onClick={() => {
            if (!toque.bien) return void guarda(que, { ...a }, toque.antes)
            momento('deshacer')
            void guarda(que, { ...toque.antes, programa: { ...toque.antes.programa, encendido: programa.encendido } }, null)
          }}
        >
          {toque.bien ? 'Deshacer' : 'Reintentar'}
        </button>
      </span>
    ) : null

  // Al cerrarse, la pregunta se va con lo que decía.
  const dicho = useRef('')
  if (pregunta) dicho.current = pregunta.frase
  const [invitar, setInvitar] = useState(false)
  const invita = () => (momento('abrir'), setInvitar(true))
  const encendida = programa.encendido
  const enciende = (encendido: boolean) => {
    momento(encendido ? 'encender' : 'apagar')
    void guarda('encendida', { ...a, programa: { ...programa, encendido } }, null)
  }
  const cuenta = useMemo(() => cuentaDeSiempre(movimientos), [movimientos])
  const muestra = useMemo(() => P.avance(P.nueva(programa, 3), programa), [programa])
  return (
    <div className="pq fe" data-version={version} data-pestana={pestana}>
      <Suelta i={0} className="pq-cabeza">
        <Enlace a="configuracion" className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          Configuración
        </Enlace>
        <h1>Cliente frecuente</h1>
        <div className="fe-prende">
          <label className="pq-encendido">
            <Interruptor activo={encendida} alCambiar={enciende} etiqueta="Tarjeta de cliente frecuente encendida" disabled={espera || soloVe} />
            <span>{encendida ? 'Encendida' : 'Apagada'}</span>
          </label>
          {/* Encendida ya se puede pedir: aquí está con qué. Con el motor se la da quien atiende: hacérsela uno mismo pide mandar mensajes. */}
          {!MOTOR && (
            <button type="button" className="fe-codigo" data-ve={encendida || undefined} inert={!encendida} onClick={invita}>
              Ver su código
            </button>
          )}
        </div>
        {armar.porque && (
          <p className="pq-porque" role="status">
            {armar.porque}
          </p>
        )}
      </Suelta>
      <Escena cara={cara} programa={programa} negocio={n.nombre} pestana={pestana} ejemplo={ejemplo(programa, cuenta)} comoVa={comoVa} />
      <div className="pq-lado">
        <Tarjeta i={1} className="pq-panel">
          <Segmentado etiqueta="Qué se cambia" opciones={PESTANAS} valor={pestana} alCambiar={setPestana} className="pq-temas" />
          <div key={pestana} className="pq-dentro fe-dentro">
            {espera && (
              <div className="pq-huesos" aria-busy="true">
                {[172, 46, 52, 46].map((alto, i) => (
                  <span key={i} className="a-hueso" style={{ height: alto }} />
                ))}
              </div>
            )}
            {soloVe && !espera && pestana !== 'va' && <p className="fe-nota">Las reglas y el diseño los cambia {LA_CAMBIAN}.</p>}
            {!espera && pestana === 'cara' && (
              <div className="fe-suyo" inert={soloVe}>
                <PanelCara
                  g={cara}
                  negocio={n.nombre}
                  avance={muestra}
                  logoDeCasa={n.logo}
                  apartado={!mismaCara(cara, conDiseno(cara, cara.diseno))}
                  guardado={guardado}
                  alPoner={(que, nuevo) => cambia(que, { cara: nuevo })}
                />
              </div>
            )}
            {!espera && pestana === 'reglas' && (
              <div className="fe-suyo" inert={soloVe}>
                <PanelReglas p={programa} secciones={armar.secciones} guardado={guardado} alPoner={(que, nuevo) => cambia(que, { programa: nuevo })} />
              </div>
            )}
            {pestana === 'va' && comoVa && <PanelVa comoVa={comoVa} registro={registro} deQuien={armar.deQuien} quien={armar.quien} mas={armar.mas} alInvitar={MOTOR ? null : invita} />}
          </div>
        </Tarjeta>
      </div>
      <Hoja abierta={invitar} alCerrar={() => setInvitar(false)} titulo="Que hagan su tarjeta" nota="Para la mesa, la puerta o tus redes.">
        <ParaInvitar />
      </Hoja>
      <Hoja
        abierta={pregunta !== null}
        alCerrar={() => pregunta?.di(false)}
        titulo="Cambia lo que ya juntaron"
        pie={
          <>
            <Boton tono="fantasma" onClick={() => (momento('deshacer'), pregunta?.di(false))}>
              Dejarlo como estaba
            </Boton>
            <Boton onClick={() => (momento('opcion'), pregunta?.di(true))}>Guardar de todos modos</Boton>
          </>
        }
      >
        <p>{dicho.current} Los premios que ya ganaron siguen siendo suyos.</p>
      </Hoja>
      <span role="status" className="sr-only">
        {toque?.bien ? 'Guardado' : ''}
      </span>
    </div>
  )
}
