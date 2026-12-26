import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { useMemo, useState } from 'react'

import { conDiseno, mismaCara, type Guardado } from '~/fidelidad/cara/estilos'
import type { Programa } from '~/fidelidad/datos/tipos'
import { cuentaDeSiempre, ejemplo } from '~/fidelidad/ejemplo'
import { ParaInvitar } from '~/fidelidad/personal/su-qr'
import * as P from '~/fidelidad/prueba'
import { useFrecuentes, usePuertaDelNegocio } from '~/fidelidad/usa'
import { momento } from '~/momentos'
import { tomarLugar, useLlegar } from '~/site/lugar'
import { useNegocio } from '~/site/negocio-vivo'
import { usePrefs } from '~/site/prefs'
import { Enlace } from '~/site/router'
import { Ico } from '~/ui/base'
import { Segmentado } from '~/ui/controles'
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
type Todo = Readonly<{ programa: Programa; cara: Guardado }>
type Toque = Readonly<{ que: string; antes: Todo; bien: boolean }>

export default function Frecuentes() {
  const { estado, cara: guardada } = useFrecuentes()
  const puerta = usePuertaDelNegocio()
  const n = useNegocio()
  const { version } = usePrefs()
  const [pedido] = useState(() => tomarLugar(LUGARES))
  const [pestana, setPestana] = useState<Pestana>(() => LUGARES[pedido ?? 'frecuente-cara'].pestana)
  useLlegar(pedido ? LUGARES[pedido].foco : undefined)
  // Lo que se está poniendo se ve al instante; guardarlo va detrás.
  const [ahora, setAhora] = useState<Todo | null>(null)
  const [toque, setToque] = useState<Toque | null>(null)
  const a: Todo = ahora ?? { programa: estado.programa, cara: guardada }
  const { programa, cara } = a

  const guarda = async (que: string, nuevo: Todo, antes: Todo | null) => {
    setAhora(nuevo)
    const rs = await Promise.all([nuevo.cara === a.cara ? null : puerta.guardarCara(nuevo.cara), nuevo.programa === a.programa ? null : puerta.guardar(nuevo.programa)])
    const bien = rs.every((r) => !r || r.ok)
    if (!bien) momento('error')
    setToque(antes && ((t) => ({ que, antes: t?.que === que ? t.antes : antes, bien })))
    if (bien) setAhora((x) => (x === nuevo ? null : x))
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

  const [invitar, setInvitar] = useState(false)
  const invita = () => (momento('abrir'), setInvitar(true))
  const encendida = programa.encendido
  const enciende = (encendido: boolean) => {
    momento(encendido ? 'encender' : 'apagar')
    void guarda('encendida', { ...a, programa: { ...programa, encendido } }, null)
  }
  const comoVa = useMemo(() => puerta.comoVa(), [estado, puerta])
  const registro = useMemo(() => puerta.registro(), [estado, puerta])
  const cuenta = useMemo(() => cuentaDeSiempre(estado.movimientos), [estado])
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
            <Interruptor activo={encendida} alCambiar={enciende} etiqueta="Tarjeta de cliente frecuente encendida" />
            <span>{encendida ? 'Encendida' : 'Apagada'}</span>
          </label>
          {/* Encendida ya se puede pedir: aquí está con qué. */}
          <button type="button" className="fe-codigo" data-ve={encendida || undefined} inert={!encendida} onClick={invita}>
            Ver su código
          </button>
        </div>
      </Suelta>
      <Escena cara={cara} programa={programa} negocio={n.nombre} pestana={pestana} ejemplo={ejemplo(programa, cuenta)} comoVa={comoVa} />
      <div className="pq-lado">
        <Tarjeta i={1} className="pq-panel">
          <Segmentado etiqueta="Qué se cambia" opciones={PESTANAS} valor={pestana} alCambiar={setPestana} className="pq-temas" />
          <div key={pestana} className="pq-dentro fe-dentro">
            {pestana === 'cara' && (
              <PanelCara
                g={cara}
                negocio={n.nombre}
                avance={muestra}
                logoDeCasa={n.logo}
                apartado={!mismaCara(cara, conDiseno(cara, cara.diseno))}
                guardado={guardado}
                alPoner={(que, nuevo) => cambia(que, { cara: nuevo })}
              />
            )}
            {pestana === 'reglas' && <PanelReglas p={programa} guardado={guardado} alPoner={(que, nuevo) => cambia(que, { programa: nuevo })} />}
            {pestana === 'va' && comoVa && <PanelVa estado={estado} comoVa={comoVa} registro={registro} alInvitar={invita} />}
          </div>
        </Tarjeta>
      </div>
      <Hoja abierta={invitar} alCerrar={() => setInvitar(false)} titulo="Que hagan su tarjeta" nota="Para la mesa, la puerta o tus redes.">
        <ParaInvitar />
      </Hoja>
      <span role="status" className="sr-only">
        {toque?.bien ? 'Guardado' : ''}
      </span>
    </div>
  )
}
