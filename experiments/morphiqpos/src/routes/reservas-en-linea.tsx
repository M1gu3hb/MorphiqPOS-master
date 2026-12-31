import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useState } from 'react'

import { momento } from '~/momentos'
import { caminoDe, type PasoDelCamino } from '~/reservar/config-dice'
import { ZONA_DE_MUESTRA, type Config } from '~/reservar/datos/config'
import { paredDe } from '~/reservar/datos/fechas'
import type { Ajustes } from '~/reservar/datos/tipos'
import { alVerElPortal } from '~/site/datos/al-ver-el-portal'
import { MOTOR } from '~/site/datos/encendido'
import { useNegocio } from '~/site/negocio-vivo'
import { usePrefs } from '~/site/prefs'
import { guardaAjustes, useCarga, useReservasEnLinea } from '~/site/reservas-en-linea'
import { Enlace } from '~/site/router'
import { entornoDeLaVista, usePlanoDeCasa } from '~/site/vista-de-reservas'
import { Ico } from '~/ui/base'
import { Segmentado } from '~/ui/controles'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { PanelCara } from './piezas/rl-cara'
import { PanelForma } from './piezas/rl-forma'
import { PanelHorario } from './piezas/rl-horario'
import { PanelLugares } from './piezas/rl-lugares'
import type { DePanel } from './piezas/rl-panel'
import { Publicar } from './piezas/rl-publicar'
import { Camino, Telefono, type Muestra } from './piezas/rl-telefono'

// RESERVAS EN LÍNEA. Se empieza por cómo se trabaja; lo demás ya viene puesto. El teléfono trae la página de verdad y el camino de
// junto dice qué hace quien reserva: los dos cambian con cada ajuste. Se guarda solo.

type Pestana = 'forma' | 'horario' | 'lugares' | 'cara'
const PESTANAS: readonly { value: Pestana; label: string }[] = [
  { value: 'forma', label: 'Forma' },
  { value: 'horario', label: 'Horario' },
  { value: 'lugares', label: 'Lugares' },
  { value: 'cara', label: 'Cara' },
]
const EMPIEZA: Record<Pestana, PasoDelCamino> = { forma: 'personas', horario: 'dia', lugares: 'lugar', cara: 'personas' }
const PERSONAS = 4

type Toque = { que: string; antes: Ajustes; nuevo: Ajustes; bien: boolean }

function useCambios(c: Config) {
  const [ultimo, ponToque] = useState<Toque | null>(null)
  const { guarda } = useCarga()
  // Con el motor, si el servidor dijo que no, tampoco se guardó.
  const toque = ultimo && { ...ultimo, bien: ultimo.bien && guarda !== 'no' }
  const cambia = (que: string, nuevo: Ajustes) => {
    const bien = guardaAjustes(c.ajustes, nuevo)
    ponToque((t) => ({ que, antes: t?.que === que ? t.antes : c.ajustes, nuevo, bien }))
    if (!bien) momento('error')
  }
  /** Lo que va junto al ajuste que se acaba de tocar. */
  const guardado = (que: string) => {
    if (toque?.que !== que) return null
    return (
      <span className="pq-guardado">
        {toque.bien ? <span>{guarda === 'guardando' ? 'Guardando…' : 'Guardado'}</span> : <b role="alert">No se guardó</b>}
        <button
          type="button"
          onClick={() => {
            if (!toque.bien) return ponToque({ ...toque, bien: guardaAjustes(toque.antes, toque.nuevo) })
            momento('deshacer')
            // Con el motor, sólo lo que se tocó aquí: lo que guardaron en otra computadora se queda.
            guardaAjustes(MOTOR ? toque.nuevo : c.ajustes, toque.antes)
            ponToque(null)
          }}
        >
          {toque.bien ? 'Deshacer' : 'Reintentar'}
        </button>
      </span>
    )
  }
  return { cambia, guardado, dice: toque?.bien ? (guarda === 'guardando' ? 'Guardando…' : 'Guardado') : '' }
}

export default function ReservasEnLinea() {
  const c = useReservasEnLinea()
  const n = useNegocio()
  const { version, tema } = usePrefs()
  const { ajustes: a, publicacion } = c
  const { cambia, guardado, dice } = useCambios(c)
  const { cargando } = useCarga()
  useEffect(alVerElPortal, [])
  const [pestana, ponPestana] = useState<Pestana>('forma')
  const [m, ponM] = useState<Muestra>({ paso: 'personas', personas: PERSONAS, vez: 0 })
  const plano = usePlanoDeCasa()
  const hoy = useMemo(() => paredDe(entornoDeLaVista().ahora(), ZONA_DE_MUESTRA).dia, [])
  /** Lleva el teléfono a ese paso. Si ese paso ya no toca, al que sigue. */
  const ensena = (paso: PasoDelCamino, de: Ajustes = a, personas = m.personas) => {
    const camino = caminoDe(de, { personas })
    const i = camino.findIndex((p) => p.id === paso)
    ponM((x) => ({ paso: (camino.slice(i).find((p) => p.esta) ?? camino[0]).id, personas: Math.min(personas, de.maxPersonas), vez: x.vez + 1 }))
  }
  const alPoner: DePanel['alPoner'] = (que, nuevo, paso, personas) => {
    if (que) cambia(que, nuevo)
    if (paso) ensena(paso, nuevo, personas)
  }
  const panel = { a, plano, hoy, guardado, alPoner }
  const puede = cargando ?? (!plano.mesas.length ? 'Primero acomoda tus mesas.' : a.semana.every((t) => !t.length) ? 'Falta decir qué días abres.' : a.enLinea === 0 ? 'Falta dar lugares en línea.' : null)

  return (
    <div className="rl" data-version={version} data-pestana={pestana} data-estado={publicacion.estado}>
      <Suelta i={0} className="rl-cabeza">
        <Enlace a="configuracion" className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          Configuración
        </Enlace>
        <h1>Reservas en línea</h1>
        <Publicar p={publicacion} puede={puede} />
      </Suelta>
      <figure className="rl-mesa" aria-label="Así la ve tu cliente">
        <Camino a={a} m={m} alIr={(p) => (momento('opcion'), ensena(p))} />
        <Telefono key={MOTOR ? `${cargando ? 'trayendo' : 'listo'} ${n.nombre}` : undefined} c={c} m={m} tema={tema} alPaso={(paso) => ponM((x) => ({ ...x, paso }))} />
      </figure>
      <Tarjeta i={1} className="rl-panel">
        <Segmentado
          etiqueta="Qué se cambia"
          opciones={PESTANAS}
          valor={pestana}
          alCambiar={(p) => {
            ponPestana(p)
            ensena(EMPIEZA[p])
          }}
          className="rl-ancho"
        />
        <div key={pestana} className="rl-dentro a-desliza" inert={!!cargando}>
          {pestana === 'forma' && <PanelForma {...panel} />}
          {pestana === 'horario' && <PanelHorario {...panel} />}
          {pestana === 'lugares' && <PanelLugares {...panel} />}
          {pestana === 'cara' && <PanelCara {...panel} tema={tema} conLogo={!MOTOR && !!n.logo} />}
        </div>
      </Tarjeta>
      <span role="status" className="sr-only">
        {dice}
      </span>
    </div>
  )
}
